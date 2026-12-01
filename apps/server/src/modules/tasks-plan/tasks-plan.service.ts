import { randomUUID } from 'node:crypto';
import {
  FRAME_SECTIONS,
  PDCA_PHASES,
  PHASE_NAMES,
  PLAN_IMPORT_MAX_CHARS,
  PLAN_IMPORT_TOO_LARGE,
  formatDayMonth,
  planLines,
  planMarkdown,
  planProgress,
  shortText,
  slugify,
  toIsoDate,
  TEMPLATE_NAMES,
  type GroupKind,
  type PdcaItem,
  type PdcaPhase,
  type PlanTemplate,
  type ProposalDraft,
  type ProposalRow,
  type Task,
  type TaskGroup,
  type TaskStatus,
  type TasksBoard,
  type TasksCreated,
} from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { EventBus } from '../../realtime/event-bus.js';
import type { LogsService } from '../logs/logs.service.js';
import { AWAITING_END, AgentDisabledError, type AgentRunner } from '../own-agents/agent-runner.js';
import type { OwnRunsService } from '../own-agents/own-runs.service.js';
import type { SettingsService } from '../settings/settings.service.js';
import {
  PLANNER_SYSTEM,
  PROPOSE_TASK,
  buildPlannerPrompt,
  createdLabel,
  doneRowText,
  frameOf,
  plannerProposalSchema,
  type PlannerInput,
  type PlannerProposal,
} from './planner.js';
import {
  IMPORT_EMPTY,
  IMPORT_SAME,
  importLimitError,
  importedFields,
  importedPdca,
  parsePlanMarkdown,
  sameContent,
} from './plan-import.js';
import type {
  PlanSnapshot,
  StoredLog,
  StoredPlan,
  StoredProposal,
  StoredTask,
  StoredVersion,
  TasksPlanStore,
} from './tasks-plan.store.js';

export class TaskError extends Error {
  constructor(
    message: string,
    readonly statusCode: 400 | 404,
  ) {
    super(message);
  }
}

/** One line of `list_tasks`: a task with the headline figures of its plan. */
export interface TaskSummary {
  id: string;
  title: string;
  groupId: string;
  groupName: string;
  status: TaskStatus;
  due: string | null;
  plan: {
    template: PlanTemplate;
    cycle: number;
    phase: PdcaPhase;
    version: number;
    progress: number;
  } | null;
}

/** A task's plan for `get_plan`: the data and its markdown form. */
export interface PlanDocument {
  group: { id: string; name: string };
  task: Task;
  /** File of the plan in the `plan` logs folder. */
  fileName: string;
  markdown: string;
}

/** Totals shown next to "Việc cá nhân". */
export interface TaskCounts {
  groups: number;
  tasks: number;
  /** Tasks that have a plan. */
  plans: number;
  /** "Việc đơn": tasks without a plan. */
  plain: number;
}

/** One line of the personal to-do list: a "việc đơn", one of its checklist items, or a PDCA item in progress. */
export interface TodoItem {
  kind: 'task' | 'check' | 'pdca';
  text: string;
  done: boolean;
  taskId: string;
  taskTitle: string;
  groupName: string;
  due: string | null;
  /** Phase of a PDCA item; null for the other kinds. */
  phase: PdcaPhase | null;
  /** Checklist progress of the task a checklist item belongs to; null for the other kinds. */
  checks: { done: number; total: number } | null;
}

export interface TasksPlanDeps {
  store: TasksPlanStore;
  bus: EventBus;
  clock: Clock;
  settings: SettingsService;
  logs: LogsService;
  agents: AgentRunner;
  ownRuns: OwnRunsService;
}

const YOU = 'Bạn';
const APPROVED = 'Planner · bạn duyệt';
const PLANNER = 'Planner';
/** END text of a Planner run whose proposal was replaced by a newer one. */
const REPLACED_END = 'Đề xuất đã được thay';
/** Colours given to new groups in turn, as in the prototype. */
const GROUP_COLORS = ['#F2B33D', '#FF8F8F', '#7FB2FF', '#B3A6FF', '#5FD49C'];
const NEXT_STATUS: Record<TaskStatus, TaskStatus> = { todo: 'active', active: 'done', done: 'todo' };
const STATUS_LABEL: Record<TaskStatus, string> = { todo: 'chưa làm', active: 'đang làm', done: 'xong' };
const STEM_MAX = 60;
/** Bounds on what is taken from one Planner answer, so a runaway answer cannot flood the screen. */
const MAX_PROPOSAL_ROWS = 40;
const MAX_ITEM_CHARS = 500;
const MAX_FRAME_CHARS = 2000;

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function byTask<T extends { taskId: string }>(rows: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const list = map.get(row.taskId);
    if (list) list.push(row);
    else map.set(row.taskId, [row]);
  }
  return map;
}

function findItem(plan: StoredPlan, itemId: string): { phase: PdcaPhase; item: PdcaItem } | null {
  for (const phase of PDCA_PHASES) {
    const item = plan.pdca[phase].find((candidate) => candidate.id === itemId);
    if (item) return { phase, item };
  }
  return null;
}

/**
 * Groups, tasks, "việc đơn", plans (frame + PDCA), their version history, daily logs and the
 * Planner's proposals. Every change to a plan is a new version; the newest one can be undone.
 */
export class TasksPlanService {
  private readonly store: TasksPlanStore;
  /** Task id → id of the daily log the Planner is reading right now. Not persisted: a restart ends the run. */
  private readonly running = new Map<string, string>();
  private readonly jobs = new Set<Promise<void>>();
  /** System time rather than the Clock: it only has to keep growing, also across restarts and in demo mode. */
  private rev = Date.now();

  /**
   * Proposals that were already open when runs began to wait for the user: their runs wait too, with the
   * END of a run that awaits the user, so applying or dropping the proposal settles them. Runs that wait,
   * and runs without a proposal, are not touched.
   */
  restoreWaitingRuns(): void {
    for (const proposal of this.store.proposals())
      if (proposal.runId) this.deps.ownRuns.holdForUser(proposal.runId, AWAITING_END);
  }

  constructor(private readonly deps: TasksPlanDeps) {
    this.store = deps.store;
  }

  // ---- Reading ---------------------------------------------------------------------------------

  board(): TasksBoard {
    const plans = new Map(this.store.plans().map((plan) => [plan.taskId, plan]));
    const versions = byTask(this.store.versions());
    const logs = byTask(this.store.logs());
    const proposals = new Map(this.store.proposals().map((proposal) => [proposal.taskId, proposal]));
    const tasks = this.store.tasks();
    const groups: TaskGroup[] = this.store.groups().map((group) => ({
      ...group,
      tasks: tasks
        .filter((task) => task.groupId === group.id)
        .map((task) =>
          this.assemble(
            task,
            plans.get(task.id) ?? null,
            versions.get(task.id) ?? [],
            logs.get(task.id) ?? [],
            proposals.get(task.id) ?? null,
          ),
        ),
    }));
    return { rev: this.rev, groups };
  }

  /** Every task with the headline figures of its plan. */
  listTasks(): TaskSummary[] {
    return this.board().groups.flatMap((group) =>
      group.tasks.map((task) => ({
        id: task.id,
        title: task.title,
        groupId: group.id,
        groupName: group.name,
        status: task.st,
        due: task.due,
        plan: task.plan
          ? {
              template: task.plan.template,
              cycle: task.plan.cycle,
              phase: task.plan.phase,
              version: task.plan.version,
              progress: planProgress(task.plan.pdca),
            }
          : null,
      })),
    );
  }

  /** The plan of a task and its markdown form. */
  getPlan(taskId: string): PlanDocument {
    const { group, task } = this.find(taskId);
    if (!task.plan) throw new TaskError('Task chưa có plan', 404);
    return {
      group: { id: group.id, name: group.name },
      task,
      fileName: task.plan.file,
      markdown: planMarkdown(group.name, task),
    };
  }

  counts(): TaskCounts {
    const tasks = this.store.tasks();
    const plans = this.store.plans().length;
    return {
      groups: this.store.groups().length,
      tasks: tasks.length,
      plans,
      plain: tasks.length - plans,
    };
  }

  /** What is on the user's plate: "việc đơn", their checklist items, and PDCA items in progress. */
  todoList(): TodoItem[] {
    const items: TodoItem[] = [];
    for (const group of this.board().groups) {
      for (const task of group.tasks) {
        const base = { taskId: task.id, taskTitle: task.title, groupName: group.name, due: task.due };
        if (task.plan) {
          for (const item of task.plan.pdca[task.plan.phase]) {
            if (item.st !== 'active') continue;
            items.push({
              ...base,
              kind: 'pdca',
              text: item.text,
              done: false,
              phase: task.plan.phase,
              checks: null,
            });
          }
          continue;
        }
        if (!task.checks.length) {
          items.push({
            ...base,
            kind: 'task',
            text: task.title,
            done: task.st === 'done',
            phase: null,
            checks: null,
          });
          continue;
        }
        const checks = { done: task.checks.filter((check) => check.done).length, total: task.checks.length };
        for (const check of task.checks) {
          items.push({ ...base, kind: 'check', text: check.text, done: check.done, phase: null, checks });
        }
      }
    }
    return items;
  }

  /** Resolves once no Planner run is in flight; tests wait on it. */
  async idle(): Promise<void> {
    while (this.jobs.size) await Promise.all([...this.jobs]);
  }

  // ---- Groups, tasks, "việc đơn" ----------------------------------------------------------------

  createGroup(name: string, kind: GroupKind): TasksCreated {
    const id = randomUUID();
    const color = GROUP_COLORS[this.store.groups().length % GROUP_COLORS.length] ?? '#7FB2FF';
    this.store.insertGroup({ id, name: name.trim(), kind, color });
    return { id, board: this.changed() };
  }

  addTask(groupId: string, title: string): TasksCreated {
    if (!this.store.group(groupId)) throw new TaskError('Không tìm thấy group', 404);
    const id = randomUUID();
    this.store.insertTask({
      id,
      groupId,
      title: title.trim(),
      due: null,
      status: 'todo',
      note: '',
      checks: [],
      updatedAt: this.now(),
    });
    return { id, board: this.changed() };
  }

  updateTask(
    taskId: string,
    change: { status?: TaskStatus; note?: string; due?: string | null },
  ): TasksBoard {
    const task = this.taskOf(taskId);
    this.store.saveTask({
      ...task,
      status: change.status ?? task.status,
      note: change.note ?? task.note,
      due: change.due === undefined ? task.due : change.due,
      updatedAt: this.now(),
    });
    return this.changed();
  }

  addCheck(taskId: string, text: string): TasksBoard {
    const task = this.taskOf(taskId);
    const checks = [...task.checks, { id: randomUUID(), text: text.trim(), done: false }];
    this.store.saveTask({ ...task, checks, updatedAt: this.now() });
    return this.changed();
  }

  setCheck(taskId: string, checkId: string, done: boolean): TasksBoard {
    const task = this.taskOf(taskId);
    if (!task.checks.some((check) => check.id === checkId)) {
      throw new TaskError('Không tìm thấy mục checklist', 404);
    }
    const checks = task.checks.map((check) => (check.id === checkId ? { ...check, done } : check));
    this.store.saveTask({ ...task, checks, updatedAt: this.now() });
    return this.changed();
  }

  // ---- Plan --------------------------------------------------------------------------------------

  /** Turns a "việc đơn" into a task with a plan. The template cannot be changed afterwards. */
  createPlan(taskId: string, template: PlanTemplate): TasksBoard {
    const task = this.taskOf(taskId);
    if (this.store.plan(taskId)) throw new TaskError('Task đã có plan', 400);
    const first =
      template === 'purpose' ? 'Viết rõ mục đích và kết quả mong muốn' : 'Mô tả vấn đề bằng số liệu hiện tại';
    this.insertNewPlan(
      task,
      template,
      {
        cycle: 1,
        phase: 'P',
        fields: {},
        pdca: {
          P: [
            { id: randomUUID(), text: first, st: 'active', isNew: true },
            { id: randomUUID(), text: 'Liệt kê việc cần làm trong tuần này', st: 'todo', isNew: true },
          ],
          D: [],
          C: [],
          A: [],
        },
      },
      { who: APPROVED, label: createdLabel(template) },
    );
    return this.changed();
  }

  /** Stores a new plan as version 1 (not undoable) and files it; the task becomes "đang làm". */
  private insertNewPlan(
    task: StoredTask,
    template: PlanTemplate,
    content: PlanSnapshot,
    first: { who: string; label: string },
  ): void {
    const at = this.now();
    const stem = this.uniqueStem(task.title);
    this.store.transaction(() => {
      this.store.saveTask({ ...task, status: 'active', updatedAt: at });
      this.store.insertPlan({
        taskId: task.id,
        template,
        version: 1,
        stem,
        file: this.deps.logs.fileName('plan', stem, this.today()),
        ...content,
      });
      this.store.insertVersion({
        taskId: task.id,
        version: 1,
        at,
        who: first.who,
        label: first.label,
        snapshot: null,
      });
    });
    this.writePlanFile(task.id);
  }

  /**
   * "Nhập .md": a task without plan gets a plan from the file (version 1). A plan is replaced by what the
   * file says (the frame sections it names, the whole PDCA when it has one, phase and cycle from its
   * header) as one new version that "Hoàn tác" can undo. A proposal waiting for the old plan is replaced
   * too: it was made for content that is gone, so it is dropped and its Planner run is settled.
   */
  importPlan(taskId: string, fileName: string, markdown: string): TasksBoard {
    const task = this.taskOf(taskId);
    // Its proposal would be made from the plan the file is about to replace.
    if (this.running.has(taskId)) {
      throw new TaskError('Planner đang đọc nhật ký của task này. Chờ Planner xong rồi nhập file.', 400);
    }
    if (markdown.length > PLAN_IMPORT_MAX_CHARS) throw new TaskError(PLAN_IMPORT_TOO_LARGE, 400);
    const imported = parsePlanMarkdown(markdown);
    if (!imported.sections.length && !imported.pdca) throw new TaskError(IMPORT_EMPTY, 400);
    const tooBig = importLimitError(imported);
    if (tooBig) throw new TaskError(tooBig, 400);
    const label = `Nhập plan từ ${shortText(fileName.trim(), 60)}`;
    const current = this.store.plan(taskId);
    if (!current) {
      const template = imported.template ?? 'purpose';
      this.insertNewPlan(
        task,
        template,
        {
          cycle: imported.cycle ?? 1,
          phase: imported.phase ?? 'P',
          fields: importedFields(imported, template, {}),
          pdca: imported.pdca ? importedPdca(imported.pdca, null) : { P: [], D: [], C: [], A: [] },
        },
        { who: YOU, label },
      );
      return this.changed();
    }
    if (imported.template && imported.template !== current.template) {
      throw new TaskError(
        `File là plan ${TEMPLATE_NAMES[imported.template]}, plan của task này là ${TEMPLATE_NAMES[current.template]}. Template không đổi sau khi tạo.`,
        400,
      );
    }
    const next: PlanSnapshot = {
      fields: importedFields(imported, current.template, current.fields),
      pdca: imported.pdca ? importedPdca(imported.pdca, current.pdca) : current.pdca,
      phase: imported.phase ?? current.phase,
      cycle: imported.cycle ?? current.cycle,
    };
    if (sameContent(current.template, next, current)) throw new TaskError(IMPORT_SAME, 400);
    const runId = this.store.proposal(taskId)?.runId;
    this.mutate(
      taskId,
      label,
      YOU,
      (plan) => {
        plan.fields = next.fields;
        plan.pdca = next.pdca;
        plan.phase = next.phase;
        plan.cycle = next.cycle;
      },
      () => this.store.deleteProposal(taskId),
    );
    if (runId) this.deps.ownRuns.settle(runId, REPLACED_END);
    return this.changed();
  }

  addItem(taskId: string, phase: PdcaPhase, text: string): TasksBoard {
    const content = text.trim();
    this.mutate(taskId, `Thêm mục ${PHASE_NAMES[phase].name}: ${shortText(content, 50)}`, YOU, (plan) => {
      plan.pdca[phase].push({
        id: randomUUID(),
        text: content,
        st: phase === 'C' ? 'done' : 'todo',
        isNew: false,
      });
    });
    return this.changed();
  }

  editItem(taskId: string, itemId: string, text: string): TasksBoard {
    const content = text.trim();
    this.itemOf(taskId, itemId);
    this.mutate(taskId, `Sửa mục: ${shortText(content, 50)}`, YOU, (plan) => {
      const found = findItem(plan, itemId);
      if (found) found.item.text = content;
    });
    return this.changed();
  }

  /** Moves an item to its next state: chưa làm → đang làm → xong → chưa làm. */
  cycleItem(taskId: string, itemId: string): TasksBoard {
    const { phase, item } = this.itemOf(taskId, itemId);
    const next = NEXT_STATUS[item.st];
    const label = `Đổi trạng thái (${PHASE_NAMES[phase].name}): ${shortText(item.text, 40)} → ${STATUS_LABEL[next]}`;
    this.mutate(taskId, label, YOU, (plan) => {
      const found = findItem(plan, itemId);
      if (found) found.item.st = next;
    });
    return this.changed();
  }

  removeItem(taskId: string, itemId: string): TasksBoard {
    const { phase, item } = this.itemOf(taskId, itemId);
    this.mutate(taskId, `Xóa mục ${PHASE_NAMES[phase].name}: ${shortText(item.text, 40)}`, YOU, (plan) => {
      plan.pdca[phase] = plan.pdca[phase].filter((candidate) => candidate.id !== itemId);
    });
    return this.changed();
  }

  /**
   * "Hoàn tác": puts the plan back to what it was before the newest version. The undone version stays
   * in the history, marked "(đã hoàn tác)", and the undo itself is a new version that cannot be undone.
   */
  undo(taskId: string): TasksBoard {
    const { task, plan } = this.planOf(taskId);
    const top = this.store.latestVersion(taskId);
    if (!top?.snapshot) return this.board();
    const snapshot = top.snapshot;
    const at = this.now();
    this.store.transaction(() => {
      this.store.closeVersion(top.seq, `${top.label} (đã hoàn tác)`);
      this.store.savePlan({ ...plan, ...snapshot, version: plan.version + 1 });
      this.store.insertVersion({
        taskId,
        version: plan.version + 1,
        at,
        who: YOU,
        label: `Hoàn tác v${top.version}`,
        snapshot: null,
      });
      this.store.saveTask({ ...task, updatedAt: at });
    });
    this.writePlanFile(taskId);
    return this.changed();
  }

  // ---- Daily log and proposals --------------------------------------------------------------------

  /**
   * Saves a daily log and asks the Planner for a plan update in the background. The log is kept
   * whether or not the Planner is switched on or succeeds.
   */
  submitLog(taskId: string, text: string): TasksBoard {
    const { task } = this.planOf(taskId);
    if (this.running.has(taskId)) throw new TaskError('Planner đang đọc nhật ký trước đó', 400);
    const log: StoredLog = {
      id: randomUUID(),
      taskId,
      date: this.today(),
      text: text.trim(),
      by: null,
      changes: [],
    };
    this.releaseProposalRun(taskId, REPLACED_END);
    this.store.transaction(() => {
      this.store.insertLog(log);
      this.store.deleteProposal(taskId);
      this.store.saveTask({ ...task, updatedAt: this.now() });
    });
    if (this.deps.agents.isEnabled('planner')) this.startProposal(taskId, log);
    return this.changed();
  }

  /** "Mở chu kỳ mới": proposes the open Act items as the Plan of the next cycle. No agent is involved. */
  proposeCycle(taskId: string): TasksBoard {
    const { plan } = this.planOf(taskId);
    const rows: ProposalRow[] = plan.pdca.A.filter((item) => item.st !== 'done').map((item) =>
      this.addRow('P', item.text.replace(/^Chu kỳ \d+:\s*/, '')),
    );
    if (!rows.length) rows.push(this.addRow('P', ''));
    this.releaseProposalRun(taskId, REPLACED_END);
    this.store.putProposal({
      taskId,
      id: randomUUID(),
      logId: null,
      base: plan.version,
      logText: '',
      rows,
      phaseTo: 'P',
      includePhase: true,
      newCycle: true,
      session: PLANNER,
      runId: null,
    });
    return this.changed();
  }

  /** Stores the user's edits to the rows of a proposal. */
  updateProposal(taskId: string, draft: ProposalDraft, proposalId?: string): TasksBoard {
    const proposal = this.proposalOf(taskId, proposalId);
    this.store.putProposal({ ...proposal, rows: draft.rows, includePhase: draft.includePhase });
    return this.changed();
  }

  /** "Làm mới đề xuất": the Planner reads the same log against the newest plan. */
  refreshProposal(taskId: string): TasksBoard {
    const proposal = this.proposalOf(taskId);
    const { plan } = this.planOf(taskId);
    if (proposal.newCycle) {
      this.store.putProposal({ ...proposal, base: plan.version });
      return this.changed();
    }
    const log = proposal.logId ? this.store.log(proposal.logId) : null;
    if (!log) throw new TaskError('Không tìm thấy nhật ký của đề xuất', 404);
    if (this.running.has(taskId)) throw new TaskError('Planner đang đọc nhật ký trước đó', 400);
    if (!this.deps.agents.isEnabled('planner')) throw new AgentDisabledError('planner');
    this.releaseProposalRun(taskId, REPLACED_END);
    this.store.deleteProposal(taskId);
    this.startProposal(taskId, log);
    return this.changed();
  }

  /** "Bỏ đề xuất": the proposal goes away, the daily log stays. */
  dismissProposal(taskId: string): TasksBoard {
    this.proposalOf(taskId);
    this.releaseProposalRun(taskId, 'Bạn đã bỏ đề xuất');
    this.store.deleteProposal(taskId);
    return this.changed();
  }

  /** Applies the ticked rows of a proposal as one new plan version. */
  applyProposal(taskId: string, draft?: ProposalDraft, proposalId?: string): TasksBoard {
    const proposal = this.proposalOf(taskId, proposalId);
    const { plan } = this.planOf(taskId);
    const includePhase = draft?.includePhase ?? proposal.includePhase;
    const rows = (draft?.rows ?? proposal.rows).filter((row) => row.include && row.text.trim());
    const phaseTo = includePhase ? proposal.phaseTo : null;
    const log = proposal.logId ? this.store.log(proposal.logId) : null;
    const changes: string[] = [];
    const label = proposal.newCycle
      ? `Mở chu kỳ ${plan.cycle + 1} (${rows.length} mục Plan)`
      : `Áp dụng ${rows.length + (phaseTo ? 1 : 0)} thay đổi từ nhật ký ${formatDayMonth(log?.date ?? this.today())}`;

    const result = this.mutate(
      taskId,
      label,
      APPROVED,
      (next) => {
        for (const phase of PDCA_PHASES) for (const item of next.pdca[phase]) item.isNew = false;
        if (proposal.newCycle) {
          next.cycle += 1;
          next.phase = 'P';
          next.pdca = {
            P: rows.map((row) => ({ id: randomUUID(), text: row.text.trim(), st: 'todo', isNew: true })),
            D: [],
            C: [],
            A: [],
          };
          return;
        }
        for (const row of rows) this.applyRow(next, row, changes);
        if (phaseTo) {
          next.phase = phaseTo;
          changes.push(`→ Chuyển pha sang ${PHASE_NAMES[phaseTo].name}`);
        }
      },
      () => {
        if (log && !proposal.newCycle) {
          this.store.settleLog(log.id, `${proposal.session.toUpperCase()} · BẠN ĐÃ DUYỆT`, changes);
        }
        this.store.deleteProposal(taskId);
      },
    );

    if (proposal.runId && this.deps.ownRuns.get(proposal.runId)) {
      this.deps.ownRuns.describe(
        proposal.runId,
        result.file ? [`${result.file} (v${result.version})`] : [],
        `Bạn đã duyệt · plan v${result.version}`,
      );
      this.deps.ownRuns.settle(proposal.runId, `Bạn đã duyệt · plan v${result.version}`);
    }
    return this.changed();
  }

  // ---- Internals -----------------------------------------------------------------------------------

  /** The proposal of a task goes away: the Planner run behind it no longer waits for the user. */
  private releaseProposalRun(taskId: string, end: string): void {
    const runId = this.store.proposal(taskId)?.runId;
    if (runId) this.deps.ownRuns.settle(runId, end);
  }

  private applyRow(plan: StoredPlan, row: ProposalRow, changes: string[]): void {
    const text = row.text.trim();
    if (row.kind === 'done') {
      const found = row.refId ? findItem(plan, row.refId) : null;
      if (found) {
        found.item.st = 'done';
        found.item.isNew = true;
      }
      changes.push(`✓ ${text}`);
      return;
    }
    if (row.kind === 'frame') {
      const section = FRAME_SECTIONS[plan.template].find((candidate) => candidate.key === row.refId);
      const ideas = planLines(row.value ?? '');
      if (!section || !ideas.length) return;
      plan.fields[section.key] = section.list ? ideas : ideas.join('\n');
      changes.push(`~ ${shortText(text, 60)}`);
      return;
    }
    plan.pdca[row.phase].push({
      id: randomUUID(),
      text,
      st: row.phase === 'A' || row.phase === 'P' ? 'todo' : 'done',
      isNew: true,
    });
    changes.push(`+ ${PHASE_NAMES[row.phase].name}: ${shortText(text, 48)}`);
  }

  private addRow(phase: PdcaPhase, text: string): ProposalRow {
    return { rid: randomUUID(), kind: 'add', phase, text, include: true, refId: null, value: null };
  }

  /**
   * Changes a plan as one new version: remembers the plan as it was (for "Hoàn tác"), applies the
   * change, records the version and rewrites the plan's file. `settle` runs in the same transaction.
   */
  private mutate(
    taskId: string,
    label: string,
    who: string,
    change: (plan: StoredPlan) => void,
    settle?: () => void,
  ): { version: number; file: string | null } {
    const { task, plan } = this.planOf(taskId);
    const snapshot: PlanSnapshot = clone({
      pdca: plan.pdca,
      phase: plan.phase,
      cycle: plan.cycle,
      fields: plan.fields,
    });
    const at = this.now();
    this.store.transaction(() => {
      change(plan);
      plan.version += 1;
      this.store.savePlan(plan);
      this.store.insertVersion({ taskId, version: plan.version, at, who, label, snapshot });
      this.store.saveTask({ ...task, updatedAt: at });
      settle?.();
    });
    return { version: plan.version, file: this.writePlanFile(taskId) };
  }

  /** Writes the plan into the `plan` logs folder when that category is set to save automatically. */
  private writePlanFile(taskId: string): string | null {
    if (!this.deps.settings.getAll().logs.plan.auto) return null;
    const plan = this.store.plan(taskId);
    if (!plan) return null;
    const { group, task } = this.find(taskId);
    try {
      const file = this.deps.logs.write({
        category: 'plan',
        stem: plan.stem,
        date: this.today(),
        content: planMarkdown(group.name, task),
      });
      if (file.name !== plan.file) this.store.savePlan({ ...plan, file: file.name });
      return file.name;
    } catch {
      // The plan itself is saved in the database; a logs folder that cannot be written must not undo that.
      return null;
    }
  }

  private startProposal(taskId: string, log: StoredLog): void {
    this.running.set(taskId, log.id);
    const job: Promise<void> = this.propose(taskId, log)
      // A failed run is recorded by the agent runner; the daily log stays saved without a proposal.
      .catch(() => undefined)
      .finally(() => {
        if (this.running.get(taskId) === log.id) this.running.delete(taskId);
        this.jobs.delete(job);
        try {
          this.changed();
        } catch {
          // The server was closed while the agent was still running.
        }
      });
    this.jobs.add(job);
  }

  private async propose(taskId: string, log: StoredLog): Promise<void> {
    const input = this.plannerInput(taskId, log);
    const { output, run } = await this.deps.agents.run({
      agent: 'planner',
      kind: 'plan',
      task: PROPOSE_TASK,
      job: input.task,
      title: `${input.task} · đề xuất từ nhật ký ${formatDayMonth(log.date)}`,
      system: PLANNER_SYSTEM,
      prompt: buildPlannerPrompt(input),
      schema: plannerProposalSchema,
      // The Planner of a task keeps its session, so it remembers its earlier proposals for that task.
      session: { key: `planner:${taskId}` },
      // Its proposal waits for the user's approval ("Chờ bạn duyệt") until they apply or drop it.
      awaitsUser: () => true,
    });
    if (this.running.get(taskId) !== log.id) {
      this.deps.ownRuns.settle(run.id, REPLACED_END);
      return;
    }
    try {
      this.store.putProposal({
        taskId,
        id: randomUUID(),
        logId: log.id,
        base: input.version,
        logText: log.text,
        rows: this.rowsOf(input, output),
        phaseTo: output.phaseTo && output.phaseTo !== input.phase ? output.phaseTo : null,
        includePhase: true,
        newCycle: false,
        session: PLANNER,
        runId: run.id,
      });
    } catch (error) {
      this.deps.ownRuns.fail(run.id, 'Không lưu được đề xuất', run.durationMs ?? 0);
      throw error;
    }
  }

  private plannerInput(taskId: string, log: StoredLog): PlannerInput {
    const { group, task } = this.find(taskId);
    const plan = task.plan;
    if (!plan) throw new TaskError('Task chưa có plan', 400);
    return {
      task: task.title,
      group: group.name,
      due: task.due,
      template: plan.template,
      cycle: plan.cycle,
      phase: plan.phase,
      version: plan.version,
      frame: frameOf(plan.template, plan.fields),
      pdca: {
        P: plan.pdca.P.map(({ id, text, st }) => ({ id, text, status: st })),
        D: plan.pdca.D.map(({ id, text, st }) => ({ id, text, status: st })),
        C: plan.pdca.C.map(({ id, text, st }) => ({ id, text, status: st })),
        A: plan.pdca.A.map(({ id, text, st }) => ({ id, text, status: st })),
      },
      recentLogs: plan.logs.slice(0, 5).map(({ date, text, changes }) => ({ date, text, changes })),
      log: { date: log.date, text: log.text },
    };
  }

  /** Turns the Planner's answer into proposal rows, dropping anything that does not fit the plan. */
  private rowsOf(input: PlannerInput, output: PlannerProposal): ProposalRow[] {
    const rows: ProposalRow[] = [];
    const seen = new Set<string>();
    for (const id of output.done) {
      if (seen.has(id)) continue;
      seen.add(id);
      for (const phase of PDCA_PHASES) {
        const item = input.pdca[phase].find((candidate) => candidate.id === id);
        if (!item || item.status === 'done') continue;
        rows.push({
          rid: randomUUID(),
          kind: 'done',
          phase,
          text: doneRowText(phase, item.text),
          include: true,
          refId: id,
          value: null,
        });
      }
    }
    for (const entry of output.frame) {
      const section = input.frame.find((candidate) => candidate.field === entry.field);
      const ideas = planLines(entry.text.slice(0, MAX_FRAME_CHARS));
      const value = ideas.join('\n');
      if (!section || section.content !== null || !value || seen.has(`frame:${entry.field}`)) continue;
      seen.add(`frame:${entry.field}`);
      rows.push({
        rid: randomUUID(),
        kind: 'frame',
        phase: 'P',
        text: `${section.label}: ${ideas.join('; ')}`,
        include: true,
        refId: section.field,
        value,
      });
    }
    for (const entry of output.add) {
      const text = entry.text
        .replace(/\s*\n\s*/g, '; ')
        .trim()
        .slice(0, MAX_ITEM_CHARS);
      if (text) rows.push(this.addRow(entry.phase, text));
    }
    return rows.slice(0, MAX_PROPOSAL_ROWS);
  }

  private assemble(
    task: StoredTask,
    plan: StoredPlan | null,
    versions: StoredVersion[],
    logs: StoredLog[],
    proposal: StoredProposal | null,
  ): Task {
    const reading = this.running.get(task.id);
    return {
      id: task.id,
      title: task.title,
      due: task.due,
      st: task.status,
      note: task.note,
      checks: task.checks,
      updatedAt: task.updatedAt,
      plan: plan
        ? {
            template: plan.template,
            cycle: plan.cycle,
            phase: plan.phase,
            version: plan.version,
            session: `${task.title} · ${PLANNER}`,
            file: plan.file,
            fields: plan.fields,
            pdca: plan.pdca,
            // A log the Planner is reading, or whose proposal still waits for approval, is not listed yet.
            logs: logs
              .filter((log) => log.id !== reading && log.id !== proposal?.logId)
              .map(({ id, date, text, by, changes }) => ({ id, date, text, by, changes })),
            history: versions.map((entry, index) => ({
              version: entry.version,
              at: entry.at,
              who: entry.who,
              label: entry.label,
              canUndo: index === 0 && entry.snapshot !== null,
            })),
            proposal: proposal
              ? {
                  id: proposal.id,
                  base: proposal.base,
                  logText: proposal.logText,
                  rows: proposal.rows,
                  phaseTo: proposal.phaseTo,
                  includePhase: proposal.includePhase,
                  newCycle: proposal.newCycle,
                  session: proposal.session,
                }
              : null,
            updating: reading !== undefined,
          }
        : null,
    };
  }

  private find(taskId: string): { group: TaskGroup; task: Task } {
    const stored = this.taskOf(taskId);
    const group = this.store.group(stored.groupId);
    if (!group) throw new TaskError('Không tìm thấy group', 404);
    const task = this.assemble(
      stored,
      this.store.plan(taskId),
      this.store.versions(taskId),
      this.store.logs(taskId),
      this.store.proposal(taskId),
    );
    return { group: { ...group, tasks: [task] }, task };
  }

  private taskOf(taskId: string): StoredTask {
    const task = this.store.task(taskId);
    if (!task) throw new TaskError('Không tìm thấy task', 404);
    return task;
  }

  private planOf(taskId: string): { task: StoredTask; plan: StoredPlan } {
    const task = this.taskOf(taskId);
    const plan = this.store.plan(taskId);
    if (!plan) throw new TaskError('Task chưa có plan', 400);
    return { task, plan };
  }

  private itemOf(taskId: string, itemId: string): { phase: PdcaPhase; item: PdcaItem } {
    const found = findItem(this.planOf(taskId).plan, itemId);
    if (!found) throw new TaskError('Không tìm thấy mục PDCA', 404);
    return found;
  }

  /** `proposalId` guards against edits that were made to a proposal which has been replaced since. */
  private proposalOf(taskId: string, proposalId?: string): StoredProposal {
    this.taskOf(taskId);
    const proposal = this.store.proposal(taskId);
    if (!proposal) throw new TaskError('Không có đề xuất nào đang chờ', 404);
    if (proposalId !== undefined && proposal.id !== proposalId) {
      throw new TaskError('Đề xuất đã được thay bằng bản mới', 400);
    }
    return proposal;
  }

  /** `giam-thoi-gian-vao-lobby`, made unique among the plans so two tasks never share a file. */
  private uniqueStem(title: string): string {
    const base = slugify(title).slice(0, STEM_MAX).replace(/-+$/, '') || 'task';
    const taken = new Set(this.store.plans().map((plan) => plan.stem));
    let stem = base;
    for (let suffix = 2; taken.has(stem); suffix++) stem = `${base}-${suffix}`;
    return stem;
  }

  private now(): string {
    return this.deps.clock.now().toISOString();
  }

  private today(): string {
    return toIsoDate(this.deps.clock.now());
  }

  /** Publishes the new board. `rev` only grows, so clients can drop an answer that arrives after a newer event. */
  private changed(): TasksBoard {
    this.rev = Math.max(this.rev + 1, Date.now());
    const board = this.board();
    this.deps.bus.publish('tasks.changed', board);
    return board;
  }
}
