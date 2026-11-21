import type {
  GroupKind,
  Pdca,
  PdcaPhase,
  PlanFields,
  PlanTemplate,
  ProposalRow,
  TaskCheck,
  TaskStatus,
} from '@dev-cockpit/shared';
import type { DbHandle, Migration } from '../../db/database.js';

export const tasksPlanMigrations: Migration[] = [
  {
    id: '0010_tasks_plan',
    sql: `CREATE TABLE task_groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      color TEXT NOT NULL,
      position INTEGER NOT NULL
    );
    CREATE TABLE tasks (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES task_groups (id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      due TEXT,
      status TEXT NOT NULL,
      note TEXT NOT NULL,
      checks TEXT NOT NULL,
      position INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX tasks_group ON tasks (group_id, position);
    CREATE TABLE task_plans (
      task_id TEXT PRIMARY KEY REFERENCES tasks (id) ON DELETE CASCADE,
      template TEXT NOT NULL,
      cycle INTEGER NOT NULL,
      phase TEXT NOT NULL,
      version INTEGER NOT NULL,
      stem TEXT NOT NULL,
      file TEXT NOT NULL,
      fields TEXT NOT NULL,
      pdca TEXT NOT NULL
    );
    CREATE TABLE task_plan_versions (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      at TEXT NOT NULL,
      who TEXT NOT NULL,
      label TEXT NOT NULL,
      snapshot TEXT
    );
    CREATE INDEX task_plan_versions_task ON task_plan_versions (task_id, seq DESC);
    CREATE TABLE task_logs (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      task_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      text TEXT NOT NULL,
      by_label TEXT,
      changes TEXT NOT NULL
    );
    CREATE INDEX task_logs_task ON task_logs (task_id, seq DESC);
    CREATE TABLE task_proposals (
      task_id TEXT PRIMARY KEY REFERENCES tasks (id) ON DELETE CASCADE,
      id TEXT NOT NULL,
      log_id TEXT,
      base_version INTEGER NOT NULL,
      log_text TEXT NOT NULL,
      rows TEXT NOT NULL,
      phase_to TEXT,
      include_phase INTEGER NOT NULL,
      new_cycle INTEGER NOT NULL,
      session TEXT NOT NULL,
      run_id TEXT
    )`,
  },
];

export interface StoredGroup {
  id: string;
  name: string;
  kind: GroupKind;
  color: string;
}

export interface StoredTask {
  id: string;
  groupId: string;
  title: string;
  due: string | null;
  status: TaskStatus;
  note: string;
  checks: TaskCheck[];
  updatedAt: string;
}

/** The part of a plan that "Hoàn tác" restores. */
export interface PlanSnapshot {
  pdca: Pdca;
  phase: PdcaPhase;
  cycle: number;
  fields: PlanFields;
}

export interface StoredPlan extends PlanSnapshot {
  taskId: string;
  template: PlanTemplate;
  version: number;
  /** Middle part of the plan's log file name, e.g. `lobby-load`. */
  stem: string;
  /** Name of the plan's file in the `plan` logs folder. */
  file: string;
}

export interface StoredVersion {
  seq: number;
  taskId: string;
  version: number;
  at: string;
  who: string;
  label: string;
  /** The plan before this version; null when the version cannot be undone. */
  snapshot: PlanSnapshot | null;
}

export interface StoredLog {
  id: string;
  taskId: string;
  date: string;
  text: string;
  by: string | null;
  changes: string[];
}

export interface StoredProposal {
  taskId: string;
  id: string;
  /** The daily log the proposal was made from; null for a new-cycle proposal. */
  logId: string | null;
  base: number;
  logText: string;
  rows: ProposalRow[];
  phaseTo: PdcaPhase | null;
  includePhase: boolean;
  newCycle: boolean;
  session: string;
  /** The Planner run that produced the proposal. */
  runId: string | null;
}

interface GroupRow {
  id: string;
  name: string;
  kind: GroupKind;
  color: string;
}
interface TaskRow {
  id: string;
  group_id: string;
  title: string;
  due: string | null;
  status: TaskStatus;
  note: string;
  checks: string;
  updated_at: string;
}
interface PlanRow {
  task_id: string;
  template: PlanTemplate;
  cycle: number;
  phase: PdcaPhase;
  version: number;
  stem: string;
  file: string;
  fields: string;
  pdca: string;
}
interface VersionRow {
  seq: number;
  task_id: string;
  version: number;
  at: string;
  who: string;
  label: string;
  snapshot: string | null;
}
interface LogRow {
  id: string;
  task_id: string;
  date: string;
  text: string;
  by_label: string | null;
  changes: string;
}
interface ProposalRecord {
  task_id: string;
  id: string;
  log_id: string | null;
  base_version: number;
  log_text: string;
  rows: string;
  phase_to: PdcaPhase | null;
  include_phase: number;
  new_cycle: number;
  session: string;
  run_id: string | null;
}

const toTask = (row: TaskRow): StoredTask => ({
  id: row.id,
  groupId: row.group_id,
  title: row.title,
  due: row.due,
  status: row.status,
  note: row.note,
  checks: JSON.parse(row.checks) as TaskCheck[],
  updatedAt: row.updated_at,
});

const toPlan = (row: PlanRow): StoredPlan => ({
  taskId: row.task_id,
  template: row.template,
  cycle: row.cycle,
  phase: row.phase,
  version: row.version,
  stem: row.stem,
  file: row.file,
  fields: JSON.parse(row.fields) as PlanFields,
  pdca: JSON.parse(row.pdca) as Pdca,
});

const toVersion = (row: VersionRow): StoredVersion => ({
  seq: row.seq,
  taskId: row.task_id,
  version: row.version,
  at: row.at,
  who: row.who,
  label: row.label,
  snapshot: row.snapshot ? (JSON.parse(row.snapshot) as PlanSnapshot) : null,
});

const toLog = (row: LogRow): StoredLog => ({
  id: row.id,
  taskId: row.task_id,
  date: row.date,
  text: row.text,
  by: row.by_label,
  changes: JSON.parse(row.changes) as string[],
});

const toProposal = (row: ProposalRecord): StoredProposal => ({
  taskId: row.task_id,
  id: row.id,
  logId: row.log_id,
  base: row.base_version,
  logText: row.log_text,
  rows: JSON.parse(row.rows) as ProposalRow[],
  phaseTo: row.phase_to,
  includePhase: row.include_phase === 1,
  newCycle: row.new_cycle === 1,
  session: row.session,
  runId: row.run_id,
});

/** SQL of the tasks-plan module. Lists come back in display order: versions and logs newest first. */
export class TasksPlanStore {
  constructor(private readonly db: DbHandle) {}

  transaction<T>(work: () => T): T {
    return this.db.get().transaction(work)();
  }

  groups(): StoredGroup[] {
    return this.db
      .get()
      .prepare('SELECT id, name, kind, color FROM task_groups ORDER BY position')
      .all() as GroupRow[];
  }

  group(id: string): StoredGroup | null {
    const row = this.db
      .get()
      .prepare('SELECT id, name, kind, color FROM task_groups WHERE id = ?')
      .get(id) as GroupRow | undefined;
    return row ?? null;
  }

  insertGroup(group: StoredGroup): void {
    const position = (this.db.get().prepare('SELECT COUNT(*) AS n FROM task_groups').get() as { n: number })
      .n;
    this.db
      .get()
      .prepare('INSERT INTO task_groups (id, name, kind, color, position) VALUES (?, ?, ?, ?, ?)')
      .run(group.id, group.name, group.kind, group.color, position);
  }

  tasks(): StoredTask[] {
    const rows = this.db.get().prepare('SELECT * FROM tasks ORDER BY group_id, position').all() as TaskRow[];
    return rows.map(toTask);
  }

  task(id: string): StoredTask | null {
    const row = this.db.get().prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
    return row ? toTask(row) : null;
  }

  insertTask(task: StoredTask): void {
    const position = (
      this.db.get().prepare('SELECT COUNT(*) AS n FROM tasks WHERE group_id = ?').get(task.groupId) as {
        n: number;
      }
    ).n;
    this.db
      .get()
      .prepare(
        `INSERT INTO tasks (id, group_id, title, due, status, note, checks, position, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        task.id,
        task.groupId,
        task.title,
        task.due,
        task.status,
        task.note,
        JSON.stringify(task.checks),
        position,
        task.updatedAt,
      );
  }

  saveTask(task: StoredTask): void {
    this.db
      .get()
      .prepare('UPDATE tasks SET due = ?, status = ?, note = ?, checks = ?, updated_at = ? WHERE id = ?')
      .run(task.due, task.status, task.note, JSON.stringify(task.checks), task.updatedAt, task.id);
  }

  plans(): StoredPlan[] {
    return (this.db.get().prepare('SELECT * FROM task_plans').all() as PlanRow[]).map(toPlan);
  }

  plan(taskId: string): StoredPlan | null {
    const row = this.db.get().prepare('SELECT * FROM task_plans WHERE task_id = ?').get(taskId) as
      PlanRow | undefined;
    return row ? toPlan(row) : null;
  }

  insertPlan(plan: StoredPlan): void {
    this.db
      .get()
      .prepare(
        `INSERT INTO task_plans (task_id, template, cycle, phase, version, stem, file, fields, pdca)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        plan.taskId,
        plan.template,
        plan.cycle,
        plan.phase,
        plan.version,
        plan.stem,
        plan.file,
        JSON.stringify(plan.fields),
        JSON.stringify(plan.pdca),
      );
  }

  savePlan(plan: StoredPlan): void {
    this.db
      .get()
      .prepare(
        'UPDATE task_plans SET cycle = ?, phase = ?, version = ?, file = ?, fields = ?, pdca = ? WHERE task_id = ?',
      )
      .run(
        plan.cycle,
        plan.phase,
        plan.version,
        plan.file,
        JSON.stringify(plan.fields),
        JSON.stringify(plan.pdca),
        plan.taskId,
      );
  }

  /** Newest first; of one task, or of every task when no id is given. */
  versions(taskId?: string): StoredVersion[] {
    const rows = taskId
      ? this.db
          .get()
          .prepare('SELECT * FROM task_plan_versions WHERE task_id = ? ORDER BY seq DESC')
          .all(taskId)
      : this.db.get().prepare('SELECT * FROM task_plan_versions ORDER BY seq DESC').all();
    return (rows as VersionRow[]).map(toVersion);
  }

  latestVersion(taskId: string): StoredVersion | null {
    const row = this.db
      .get()
      .prepare('SELECT * FROM task_plan_versions WHERE task_id = ? ORDER BY seq DESC LIMIT 1')
      .get(taskId) as VersionRow | undefined;
    return row ? toVersion(row) : null;
  }

  insertVersion(version: Omit<StoredVersion, 'seq'>): void {
    this.db
      .get()
      .prepare(
        'INSERT INTO task_plan_versions (task_id, version, at, who, label, snapshot) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(
        version.taskId,
        version.version,
        version.at,
        version.who,
        version.label,
        version.snapshot ? JSON.stringify(version.snapshot) : null,
      );
  }

  /** Marks a version as undone: new label, and no snapshot so it cannot be undone twice. */
  closeVersion(seq: number, label: string): void {
    this.db
      .get()
      .prepare('UPDATE task_plan_versions SET label = ?, snapshot = NULL WHERE seq = ?')
      .run(label, seq);
  }

  /** Newest first; of one task, or of every task when no id is given. */
  logs(taskId?: string): StoredLog[] {
    const rows = taskId
      ? this.db.get().prepare('SELECT * FROM task_logs WHERE task_id = ? ORDER BY seq DESC').all(taskId)
      : this.db.get().prepare('SELECT * FROM task_logs ORDER BY seq DESC').all();
    return (rows as LogRow[]).map(toLog);
  }

  log(id: string): StoredLog | null {
    const row = this.db.get().prepare('SELECT * FROM task_logs WHERE id = ?').get(id) as LogRow | undefined;
    return row ? toLog(row) : null;
  }

  insertLog(log: StoredLog): void {
    this.db
      .get()
      .prepare('INSERT INTO task_logs (id, task_id, date, text, by_label, changes) VALUES (?, ?, ?, ?, ?, ?)')
      .run(log.id, log.taskId, log.date, log.text, log.by, JSON.stringify(log.changes));
  }

  /** Records which plan changes were applied from a log. */
  settleLog(id: string, by: string, changes: string[]): void {
    this.db
      .get()
      .prepare('UPDATE task_logs SET by_label = ?, changes = ? WHERE id = ?')
      .run(by, JSON.stringify(changes), id);
  }

  proposals(): StoredProposal[] {
    return (this.db.get().prepare('SELECT * FROM task_proposals').all() as ProposalRecord[]).map(toProposal);
  }

  proposal(taskId: string): StoredProposal | null {
    const row = this.db.get().prepare('SELECT * FROM task_proposals WHERE task_id = ?').get(taskId) as
      ProposalRecord | undefined;
    return row ? toProposal(row) : null;
  }

  /** A task has at most one proposal; a new one replaces it. */
  putProposal(proposal: StoredProposal): void {
    this.db
      .get()
      .prepare(
        `INSERT OR REPLACE INTO task_proposals (task_id, id, log_id, base_version, log_text, rows, phase_to,
           include_phase, new_cycle, session, run_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        proposal.taskId,
        proposal.id,
        proposal.logId,
        proposal.base,
        proposal.logText,
        JSON.stringify(proposal.rows),
        proposal.phaseTo,
        proposal.includePhase ? 1 : 0,
        proposal.newCycle ? 1 : 0,
        proposal.session,
        proposal.runId,
      );
  }

  deleteProposal(taskId: string): void {
    this.db.get().prepare('DELETE FROM task_proposals WHERE task_id = ?').run(taskId);
  }
}
