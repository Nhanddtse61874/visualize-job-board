import { randomUUID } from 'node:crypto';
import path from 'node:path';
import {
  CriteriaEditError,
  criteriaLoss,
  GRADE_CRITERIA_CHANGED,
  GRADE_CRITERIA_CHANGED_MESSAGE,
  GRADE_CRITERIA_LOSS_CHANGED,
  GRADE_TAB_IDS,
  criteriaEditProblems,
  gradeReqKey,
  planCriteriaChange,
  parsePeriod,
  periodOf,
  previousPeriod,
  slugify,
  toIsoDate,
  type GradeCriteria,
  type GradeCriteriaEdit,
  type GradeEvidence,
  type GradeExtractItem,
  type GradeMember,
  type GradeProposal,
  type GradeReqResult,
  type GradeScore,
  type GradeSource,
  type GradeSourceType,
  type GradeSources,
  type GradeState,
  type GradeTabId,
  type GradeTopic,
  type Period,
} from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { EventBus } from '../../realtime/event-bus.js';
import type { LogsService } from '../logs/logs.service.js';
import { AgentDisabledError, type AgentRunner } from '../own-agents/agent-runner.js';
import type { OwnRunsService } from '../own-agents/own-runs.service.js';
import { parseStoredCriteria, readCriteriaFile, type LoadedCriteria } from './grade.criteria.js';
import {
  CLASSIFY_INBOX_SYSTEM,
  DISCUSS_SYSTEM,
  EVALUATE_SYSTEM,
  EXTRACT_ONEONONE_SYSTEM,
  EXTRACT_STEPS_SYSTEM,
  MAX_INBOX_FILES,
  classifyInboxPrompt,
  classifyInboxSchema,
  discussPrompt,
  discussSchema,
  evaluatePrompt,
  evaluateSchema,
  extractOneOnOnePrompt,
  extractOneOnOneSchema,
  extractStepsPrompt,
  extractStepsSchema,
  requirementKeys,
  type EvaluateOutput,
} from './grade.jobs.js';
import type { GradeRepo, MemberRow, StepInput } from './grade.repo.js';
import { STATUS_LABELS, renderGradeReport } from './grade.report.js';
import { GradeSourceReader, describeFile, isTextFile, parsePlan } from './grade.sources.js';

/** Id of the user's own member ("Tôi"), the only one with the full evaluation. */
export const ME_ID = 'me';
const ME_COLOR = '#5B9BFF';
const MEMBER_COLORS = ['#5FD49C', '#FF8F8F', '#7FB2FF', '#C9B8FF'];
const INBOX_TEXT_EXTENSIONS = new Set(['.md', '.txt', '.vtt', '.csv', '.json']);
const THREAD_NOTE_STEM = 'trao-doi-voi-agent';
const NO_DESCRIPTION_REPLY =
  'Bạn chưa mô tả hoạt động nào, mình chưa map được. Hãy trả lời trước rồi yêu cầu lại.';
const CRITERIA_KEY = 'criteria';
const REPORT_TEMPLATE_KEY = 'report_template';

export class GradeError extends Error {
  constructor(
    message: string,
    readonly statusCode: 400 | 404 | 409,
    /** Code in the error body, for the refusals a client acts on; otherwise the usual one of the status. */
    readonly apiCode?: string,
  ) {
    super(message);
  }
}

/** A source offered by "+ Thêm từ nguồn" in demo mode, where the logs folder holds no real files. */
export interface DemoSource extends GradeSource {
  type: GradeSourceType;
  /** Steps of a source that needs no agent (stands in for parsing the plan file). */
  parsed?: StepInput[];
}

export interface GradeOptions {
  /** Saves a report into the exports folder and returns the path to show. */
  exports: { save(name: string, content: string): string };
  /** Folder the agents may read; undefined gives them no file tools (demo mode). */
  logsDir: () => string | undefined;
  /** How long "Chạy đánh giá" stays in its running state before the agent answers (demo mode). */
  evaluateDelayMs?: number;
}

interface TopicInfo {
  tab: GradeTabId;
  topic: GradeTopic;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const noteLines = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
const ddmm = (isoDate: string): string => `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;

/** `dd/mm` from the date in a log file name; empty when the name has none. */
export function evidenceDate(fileName: string): string {
  const match = fileName.match(/_(\d{4})(\d{2})(\d{2})(?:_summary)?\.[^.]+$/);
  return match ? `${match[3]}/${match[2]}` : '';
}

function isRealDate(isoDate: string): boolean {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === isoDate;
}

/**
 * "Grade roles": members and their scores, the Supervisor's evaluation of the user with its
 * evidence and proposals, the discussion per requirement, 1on1 notes of the other members, and the
 * links between topics. Agent jobs run in the background and announce their result with `grade.changed`.
 */
export class GradeService {
  private readonly sources: GradeSourceReader;
  private readonly jobs = new Set<Promise<void>>();
  /** Members whose 1on1 log is being read right now, with the file name. */
  private readonly extracting = new Map<string, { file: string; date: string }>();
  private classifying = false;
  /** Revision of the state; time-based so it keeps growing across restarts. */
  private rev = Date.now();
  private demoSources: DemoSource[] | null = null;

  constructor(
    private readonly repo: GradeRepo,
    private readonly agents: AgentRunner,
    private readonly ownRuns: OwnRunsService,
    private readonly logs: LogsService,
    private readonly bus: EventBus,
    private readonly clock: Clock,
    private readonly options: GradeOptions,
  ) {
    this.sources = new GradeSourceReader(logs);
  }

  /** The criteria the user saved, or the sample until there are some. */
  private loaded(): LoadedCriteria {
    return parseStoredCriteria(this.repo.config(CRITERIA_KEY));
  }

  /**
   * Older versions kept the criteria in `<home>/grade-criteria.json`. Takes them into the database once,
   * when it holds none; the file stays where it is and is never read again.
   */
  importCriteriaFile(home: string): void {
    if (this.repo.config(CRITERIA_KEY) !== null) return;
    const criteria = readCriteriaFile(home);
    if (criteria) this.repo.importCriteria(criteria, this.clock.now().toISOString());
  }

  /** The first start creates the user's own member. */
  ensureDefaults(): void {
    if (this.repo.members().length > 0) return;
    const { criteria } = this.loaded();
    this.repo.insertMember({
      id: ME_ID,
      name: 'Tôi',
      track: criteria.tracks[0] ?? 'Dev',
      level: criteria.levels[Math.min(1, criteria.levels.length - 1)] ?? '',
      full: true,
      color: ME_COLOR,
    });
  }

  /**
   * Score proposals that were already open when runs began to wait for the user: the run that holds them
   * (the newest finished evaluation) waits too, so accepting or dropping the last one settles it.
   */
  restoreWaitingRun(): void {
    if (Object.keys(this.repo.proposals(ME_ID)).length === 0) return;
    const runId = this.repo.latestOwnRunId(ME_ID);
    if (runId) this.ownRuns.holdForUser(runId);
  }

  /** Work that was in progress when the server stopped can never finish. */
  failInterrupted(): void {
    this.repo.failInterrupted(this.clock.now().toISOString());
  }

  /** Replaces the list of "+ Thêm từ nguồn" with the sources drawn in the design. */
  useDemoSources(sources: DemoSource[]): void {
    this.demoSources = sources;
  }

  /** Resolves when every background job started so far has ended. */
  async idle(): Promise<void> {
    while (this.jobs.size > 0) await Promise.all([...this.jobs]);
  }

  // ---- reading -----------------------------------------------------------------------------

  private periods(): { period: Period; previous: Period } {
    const period = periodOf(this.clock.now());
    return { period, previous: previousPeriod(period) };
  }

  state(): GradeState {
    const { period, previous } = this.periods();
    const { criteria, isSample } = this.loaded();
    const scores = this.repo.scores();
    const oneOnOnes = this.repo.oneOnOnes();
    const extracts = this.repo.extracts();
    const members = this.repo.members().map((member): GradeMember => {
      const running = this.extracting.get(member.id);
      const stored = extracts[member.id];
      return {
        ...member,
        scores: scores[member.id] ?? {},
        oneOnOnes: oneOnOnes[member.id] ?? [],
        extract: running
          ? { running: true, file: running.file, date: running.date, items: [] }
          : stored
            ? { running: false, ...stored }
            : null,
      };
    });
    const runs = this.repo.runs(ME_ID, period.id);
    const lastDone = runs.filter((run) => run.status === 'done').at(-1);
    return {
      rev: this.rev,
      period,
      previousPeriod: previous,
      criteria,
      criteriaIsSample: isSample,
      criteriaRev: this.repo.criteriaRev(),
      criteriaUsage: this.repo.criteriaUsage(criteria),
      members,
      evaluation: {
        running: runs.some((run) => run.status === 'running'),
        runNo: lastDone?.number ?? 0,
        ranAt: lastDone?.finishedAt ?? null,
        results: this.repo.results(ME_ID, period.id),
        proposals: this.repo.proposals(ME_ID),
        threads: this.repo.threads(ME_ID, period.id),
        notes: this.repo.notes(ME_ID),
        reqNotes: this.repo.reqNotes(ME_ID),
      },
      report: { template: this.repo.config(REPORT_TEMPLATE_KEY) },
      classifying: this.classifying,
      links: { [period.id]: this.repo.actions(period.id), [previous.id]: this.repo.actions(previous.id) },
    };
  }

  private changed(): GradeState {
    this.rev = Math.max(this.rev + 1, Date.now());
    const state = this.state();
    this.bus.publish('grade.changed', state);
    return state;
  }

  /**
   * The scores the agent proposes: its answer is checked against the criteria, and the current scores are
   * read again because the user may have changed them while the agent worked.
   */
  private proposalsOf(
    output: EvaluateOutput,
    criteria: GradeCriteria,
    window: string[],
  ): Record<string, GradeProposal> {
    const allowed = requirementKeys(criteria, window);
    const topics = this.topics(criteria);
    const current = this.repo.scores()[ME_ID] ?? {};
    const proposals: Record<string, GradeProposal> = {};
    for (const entry of output.topics) {
      if (!allowed.has(entry.topicId) || !topics.has(entry.topicId)) continue;
      if (entry.score !== null && entry.score !== (current[entry.topicId]?.cur ?? null)) {
        proposals[entry.topicId] = {
          score: entry.score,
          conf: `${entry.confidence}%`,
          reason: entry.reason,
        };
      }
    }
    return proposals;
  }

  /** Once no proposal is left, no run waits for the user any more. */
  private settleAnsweredRuns(): void {
    if (Object.keys(this.repo.proposals(ME_ID)).length === 0) this.settleGradeRuns();
  }

  /** The runs whose score proposals still wait for the user; `except` is the run that holds the current ones. */
  private settleGradeRuns(except?: string): void {
    const waiting = this.ownRuns.waiting('grade').filter((run) => run.id !== except);
    for (const run of waiting) this.ownRuns.settle(run.id);
    if (except && Object.keys(this.repo.proposals(ME_ID)).length === 0) this.ownRuns.settle(except);
  }

  private topics(criteria: GradeCriteria = this.loaded().criteria): Map<string, TopicInfo> {
    const out = new Map<string, TopicInfo>();
    for (const tab of GRADE_TAB_IDS)
      for (const topic of criteria.tabs[tab].topics) out.set(topic.id, { tab, topic });
    return out;
  }

  private memberOrThrow(id: string): MemberRow {
    const member = this.repo.member(id);
    if (!member) throw new GradeError('Không tìm thấy member', 404);
    return member;
  }

  private topicOrThrow(topicId: string): TopicInfo {
    const info = this.topics().get(topicId);
    if (!info) throw new GradeError('Không tìm thấy topic', 404);
    return info;
  }

  /** Levels a member is evaluated on: the stored window, or the previous, current and next level. */
  private windowOf(member: MemberRow, criteria: GradeCriteria): string[] {
    if (member.window) return member.window.filter((level) => criteria.levels.includes(level));
    const index = criteria.levels.indexOf(member.level);
    return criteria.levels.slice(Math.max(0, index - 1), index + 2);
  }

  // ---- members, scores, notes --------------------------------------------------------------

  addMember(input: { name: string; track: string; level: string }): GradeState {
    const { criteria } = this.loaded();
    if (!criteria.tracks.includes(input.track)) throw new GradeError('Track không hợp lệ', 400);
    if (!criteria.levels.includes(input.level)) throw new GradeError('Level không hợp lệ', 400);
    const members = this.repo.members();
    let n = members.length;
    while (members.some((member) => member.id === `m${n}`)) n++;
    this.repo.insertMember({
      id: `m${n}`,
      name: input.name,
      track: input.track,
      level: input.level,
      full: false,
      color: MEMBER_COLORS[members.length % MEMBER_COLORS.length] ?? ME_COLOR,
    });
    return this.changed();
  }

  /** Changes the track or level of a member. The design has no control for it; the API does. */
  updateMember(id: string, change: { track?: string; level?: string }): GradeState {
    this.memberOrThrow(id);
    const { criteria } = this.loaded();
    if (change.track !== undefined && !criteria.tracks.includes(change.track))
      throw new GradeError('Track không hợp lệ', 400);
    if (change.level !== undefined && !criteria.levels.includes(change.level))
      throw new GradeError('Level không hợp lệ', 400);
    this.repo.updateMember(id, change);
    return this.changed();
  }

  setWindow(id: string, levels: string[]): GradeState {
    this.memberOrThrow(id);
    const { criteria } = this.loaded();
    if (levels.some((level) => !criteria.levels.includes(level)))
      throw new GradeError('Level không hợp lệ', 400);
    this.repo.setWindow(
      id,
      criteria.levels.filter((level) => levels.includes(level)),
    );
    return this.changed();
  }

  setScore(memberId: string, topicId: string, change: Partial<GradeScore>): GradeState {
    this.memberOrThrow(memberId);
    this.topicOrThrow(topicId);
    this.repo.setScore(memberId, topicId, change);
    return this.changed();
  }

  setNote(topicId: string, text: string): GradeState {
    this.topicOrThrow(topicId);
    this.repo.setNote(ME_ID, topicId, text);
    return this.changed();
  }

  /** The user's note on one requirement; an empty text removes it. */
  setReqNote(key: string, text: string): GradeState {
    this.requirement(key);
    if (text.trim() === '') this.repo.deleteReqNote(ME_ID, key);
    else this.repo.setReqNote(ME_ID, key, text, 'me', this.clock.now().toISOString());
    return this.changed();
  }

  // ---- criteria and report -----------------------------------------------------------------

  /**
   * Saves the criteria of the editor. Scores, notes, results and discussions follow the requirements,
   * topics, levels and tracks that stay (see `planCriteriaChange`) and go with those that are removed.
   * Refused while an agent works with the old keys.
   */
  saveCriteria(input: GradeCriteriaEdit): GradeState {
    if (input.revision !== this.repo.criteriaRev())
      throw new GradeError(GRADE_CRITERIA_CHANGED_MESSAGE, 409, GRADE_CRITERIA_CHANGED);
    if (this.repo.hasRunningRun())
      throw new GradeError('Đang chạy đánh giá. Lưu bộ tiêu chí sau khi lần đánh giá xong.', 400);
    if (this.repo.hasPendingThread())
      throw new GradeError(
        'Agent đang trả lời một trao đổi. Lưu bộ tiêu chí sau khi agent trả lời xong.',
        400,
      );
    const saved = this.loaded().criteria;
    const problems = criteriaEditProblems(input, this.repo.members(), saved);
    if (problems[0] !== undefined) throw new GradeError(problems[0], 400);
    let change;
    try {
      change = planCriteriaChange(saved, input);
    } catch (error) {
      if (error instanceof CriteriaEditError) throw new GradeError(error.message, 400);
      throw error;
    }
    // Whatever holds data and would go must be what the user was shown: the data may have changed since.
    const loss = criteriaLoss(change, this.repo.criteriaUsage(saved));
    const accepted = {
      requirements: new Set(input.accepted.requirements),
      topics: new Set(input.accepted.topics),
    };
    const unseen =
      loss.requirements.filter((key) => !accepted.requirements.has(key)).length +
      loss.topics.filter((id) => !accepted.topics.has(id)).length;
    if (unseen > 0)
      throw new GradeError(
        `Dữ liệu sẽ bị bỏ khác với cảnh báo bạn đã xem (${loss.requirements.length} yêu cầu và ${loss.topics.length} topic có dữ liệu). Xem lại cảnh báo rồi lưu tiếp`,
        409,
        GRADE_CRITERIA_LOSS_CHANGED,
      );
    this.repo.applyCriteriaChange(saved, change, this.clock.now().toISOString());
    // A proposal for a topic that is gone leaves nothing for its run to wait for.
    this.settleAnsweredRuns();
    return this.changed();
  }

  /** The template of "Xuất báo cáo"; an empty text removes it. */
  setReportTemplate(text: string): GradeState {
    this.repo.setConfig(
      REPORT_TEMPLATE_KEY,
      text.trim() === '' ? null : text,
      this.clock.now().toISOString(),
    );
    return this.changed();
  }

  /** "Xuất báo cáo": fills the template with the user's data of the current period and saves it as an `.md` file. */
  exportReport(): { path: string } {
    const template = this.repo.config(REPORT_TEMPLATE_KEY);
    if (template === null)
      throw new GradeError('Chưa có template báo cáo. Thêm template ở Module & cài đặt › Grade roles.', 400);
    const { period } = this.periods();
    const me = this.memberOrThrow(ME_ID);
    const { criteria } = this.loaded();
    const lastDone = this.repo
      .runs(ME_ID, period.id)
      .filter((run) => run.status === 'done')
      .at(-1);
    const now = this.clock.now();
    const content = renderGradeReport(template, {
      period,
      today: toIsoDate(now),
      member: { name: me.name, track: me.track, level: me.level },
      window: this.windowOf(me, criteria),
      criteria,
      scores: this.repo.scores()[ME_ID] ?? {},
      results: this.repo.results(ME_ID, period.id),
      topicNotes: this.repo.notes(ME_ID),
      reqNotes: this.repo.reqNotes(ME_ID),
      lastRun: lastDone?.finishedAt ? { number: lastDone.number, finishedAt: lastDone.finishedAt } : null,
    });
    const stamp = toIsoDate(now).replaceAll('-', '');
    const name = `grade_report_${period.id}_${slugify(me.name) || 'toi'}_${stamp}.md`;
    return { path: this.options.exports.save(name, content) };
  }

  // ---- evaluation --------------------------------------------------------------------------

  /** "Chạy đánh giá": starts the Supervisor in the background. Does nothing while a run is in progress. */
  evaluate(): GradeState {
    const { period } = this.periods();
    const runs = this.repo.runs(ME_ID, period.id);
    if (runs.some((run) => run.status === 'running')) return this.state();
    if (!this.agents.isEnabled('supervisor')) throw new AgentDisabledError('supervisor');
    const me = this.memberOrThrow(ME_ID);
    const number = (runs.filter((run) => run.status === 'done').at(-1)?.number ?? 0) + 1;
    const id = randomUUID();
    this.repo.insertRun({
      id,
      memberId: ME_ID,
      period: period.id,
      number,
      status: 'running',
      startedAt: this.clock.now().toISOString(),
    });
    this.start(async () => {
      try {
        await this.runEvaluation(id, me, period, number);
      } catch (error) {
        this.repo.finishRun(id, {
          status: 'failed',
          finishedAt: this.clock.now().toISOString(),
          error: error instanceof Error ? error.message : String(error),
        });
      }
      this.changed();
    });
    return this.changed();
  }

  private async runEvaluation(id: string, me: MemberRow, period: Period, number: number): Promise<void> {
    const { criteria } = this.loaded();
    const window = this.windowOf(me, criteria);
    const scores = this.repo.scores()[ME_ID] ?? {};
    // Only what the user wrote: the agent's own mapped notes are not fed back as the user's words.
    const reqNoteTexts = Object.fromEntries(
      Object.entries(this.repo.reqNotes(ME_ID))
        .filter(([, note]) => note.by === 'me')
        .map(([key, note]) => [key, note.text]),
    );
    if (this.options.evaluateDelayMs) await sleep(this.options.evaluateDelayMs);
    const { output, run } = await this.agents.run({
      agent: 'supervisor',
      kind: 'grade',
      task: 'supervisor.evaluate',
      title: `Đánh giá grade roles ${period.id} · lần #${number}`,
      system: EVALUATE_SYSTEM,
      prompt: evaluatePrompt({
        period,
        today: toIsoDate(this.clock.now()),
        member: me,
        window,
        criteria,
        scores,
        notes: { topics: this.repo.notes(ME_ID), requirements: reqNoteTexts },
      }),
      schema: evaluateSchema,
      readFrom: this.options.logsDir(),
      // Score proposals wait for the user's "Chấp nhận"; the run waits with them.
      awaitsUser: (answer) => Object.keys(this.proposalsOf(answer, criteria, window)).length > 0,
    });

    const known = this.sources.known();
    const allowed = requirementKeys(criteria, window);
    const topics = this.topics(criteria);
    const results: Record<string, GradeReqResult> = {};
    const mapped: Record<string, string[]> = {};
    const proposals = this.proposalsOf(output, criteria, window);
    for (const entry of output.topics) {
      const keys = allowed.get(entry.topicId);
      if (!keys || !topics.has(entry.topicId)) continue;
      for (const requirement of entry.requirements) {
        if (!keys.includes(requirement.key) || results[requirement.key]) continue;
        results[requirement.key] = this.checkedResult(requirement, known);
        if (requirement.note !== undefined) mapped[requirement.key] = requirement.note;
      }
    }
    for (const [key, result] of Object.entries(results)) this.repo.setResult(ME_ID, period.id, key, result);
    this.mapRequirementNotes(mapped, this.clock.now().toISOString());
    this.repo.replaceProposals(ME_ID, proposals);
    // The new proposals replace the old ones: an earlier run no longer waits for anything.
    this.settleGradeRuns(run.id);

    const now = this.clock.now();
    const file = this.logs.write({
      category: 'grade',
      stem: `eval_${period.id}_${slugify(me.name)}`,
      date: toIsoDate(now),
      content: this.evaluationLog(period, number, criteria, results, proposals),
    });
    this.ownRuns.describe(run.id, [file.name], 'Kết quả đánh giá');
    this.repo.finishRun(id, {
      status: 'done',
      finishedAt: now.toISOString(),
      ownRunId: run.id,
      file: file.name,
    });
  }

  /**
   * The Supervisor's refined points of the notes, per requirement. The notes are read again because the user
   * may have typed while the agent worked; a note the user wrote is never replaced. No `note` in the answer
   * leaves the agent's earlier note as it is; an empty list removes it.
   */
  private mapRequirementNotes(mapped: Record<string, string[]>, at: string): void {
    const current = this.repo.reqNotes(ME_ID);
    for (const [key, points] of Object.entries(mapped)) {
      if (current[key]?.by === 'me') continue;
      const lines = points
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 6);
      if (lines.length > 0) this.repo.setReqNote(ME_ID, key, lines.join('\n'), 'agent', at);
      else if (current[key]) this.repo.deleteReqNote(ME_ID, key);
    }
  }

  /** Keeps only evidence that names an existing log file; a claim left without evidence is not kept. */
  private checkedResult(
    requirement: EvaluateOutput['topics'][number]['requirements'][number],
    known: Set<string>,
  ): GradeReqResult {
    const evidence = this.checkedEvidence(requirement.evidence, known);
    if (requirement.status === 'unmet' || evidence.length === 0)
      return { status: 'unmet', evidence: [], summary: [] };
    return {
      status: requirement.status,
      evidence,
      summary: requirement.summary.map((line) => line.trim()).filter(Boolean),
    };
  }

  private checkedEvidence(evidence: { file: string; quote: string }[], known: Set<string>): GradeEvidence[] {
    const out: GradeEvidence[] = [];
    for (const item of evidence) {
      const file = path.basename(item.file.replaceAll('\\', '/'));
      if (!known.has(file) || out.some((kept) => kept.file === file)) continue;
      out.push({ file, date: evidenceDate(file), quote: item.quote.trim() });
    }
    return out;
  }

  private evaluationLog(
    period: Period,
    number: number,
    criteria: GradeCriteria,
    results: Record<string, GradeReqResult>,
    proposals: Record<string, GradeProposal>,
  ): string {
    const scores = this.repo.scores()[ME_ID] ?? {};
    const topicNotes = this.repo.notes(ME_ID);
    const reqNotes = this.repo.reqNotes(ME_ID);
    const lines = [`# Đánh giá grade roles ${period.id} · lần #${number}`, ''];
    for (const tab of GRADE_TAB_IDS) {
      lines.push(`## ${criteria.tabs[tab].name}`, '');
      criteria.tabs[tab].topics.forEach((topic, index) => {
        const score = scores[topic.id];
        const proposal = proposals[topic.id];
        lines.push(`### #${index + 1} ${topic.name}`);
        lines.push(`- Điểm hiện tại: ${score?.cur ?? '—'} · mục tiêu: ${score?.target ?? '—'}`);
        if (proposal)
          lines.push(
            `- Agent đề xuất: ${proposal.score}/5 · độ tin cậy ${proposal.conf} · ${proposal.reason}`,
          );
        const topicNote = topicNotes[topic.id];
        if (topicNote) lines.push(`- Note chung: ${noteLines(topicNote).join(' / ')}`);
        for (const level of criteria.tabs[tab].levels) {
          (topic.req[level] ?? []).forEach((text, i) => {
            const key = gradeReqKey(topic.id, level, i);
            const result = results[key];
            if (!result) return;
            lines.push(`- [${level}] ${text}: ${STATUS_LABELS[result.status]}`);
            for (const line of result.summary) lines.push(`  - ${line}`);
            for (const item of result.evidence) lines.push(`  - Evidence: ${item.file} · “${item.quote}”`);
            for (const line of noteLines(reqNotes[key]?.text ?? '')) lines.push(`  - Note: ${line}`);
          });
        }
        lines.push('');
      });
    }
    return lines.join('\n');
  }

  acceptProposal(topicId: string): GradeState {
    const proposal = this.repo.proposals(ME_ID)[topicId];
    if (!proposal) throw new GradeError('Không còn đề xuất này', 404);
    this.repo.setScore(ME_ID, topicId, { cur: proposal.score });
    this.repo.removeProposal(ME_ID, topicId);
    this.settleAnsweredRuns();
    return this.changed();
  }

  dismissProposal(topicId: string): GradeState {
    this.repo.removeProposal(ME_ID, topicId);
    this.settleAnsweredRuns();
    return this.changed();
  }

  acceptAllProposals(): GradeState {
    for (const [topicId, proposal] of Object.entries(this.repo.proposals(ME_ID)))
      this.repo.setScore(ME_ID, topicId, { cur: proposal.score });
    this.repo.replaceProposals(ME_ID, {});
    this.settleAnsweredRuns();
    return this.changed();
  }

  // ---- discussion per requirement ----------------------------------------------------------

  private requirement(key: string): { info: TopicInfo; level: string; text: string } {
    const [topicId, level, index] = key.split('|');
    const info = topicId ? this.topics().get(topicId) : undefined;
    const text = info && level ? info.topic.req[level]?.[Number(index)] : undefined;
    if (!info || !level || text === undefined || gradeReqKey(info.topic.id, level, Number(index)) !== key)
      throw new GradeError('Không tìm thấy yêu cầu', 404);
    return { info, level, text };
  }

  /** "Gửi": stores the user's message and lets the Supervisor answer in the background. */
  sendThreadMessage(key: string, text: string): GradeState {
    this.requirement(key);
    if (!this.agents.isEnabled('supervisor')) throw new AgentDisabledError('supervisor');
    const { period } = this.periods();
    this.repo.addThreadMessage(ME_ID, period.id, key, {
      who: 'me',
      text,
      at: this.clock.now().toISOString(),
    });
    this.discuss(key, 'reply', period);
    return this.changed();
  }

  /** "Yêu cầu agent map evidence này": needs something the user described first. */
  requestMap(key: string): GradeState {
    this.requirement(key);
    const { period } = this.periods();
    const thread = this.repo.threads(ME_ID, period.id)[key] ?? [];
    if (!thread.some((message) => message.who === 'me')) {
      this.repo.addThreadMessage(ME_ID, period.id, key, {
        who: 'agent',
        text: NO_DESCRIPTION_REPLY,
        at: this.clock.now().toISOString(),
      });
      return this.changed();
    }
    if (!this.agents.isEnabled('supervisor')) throw new AgentDisabledError('supervisor');
    this.discuss(key, 'map', period);
    return this.changed();
  }

  private discuss(key: string, mode: 'reply' | 'map', period: Period): void {
    const { info, level, text } = this.requirement(key);
    const thread = (this.repo.threads(ME_ID, period.id)[key] ?? []).filter((message) => !message.pending);
    const answerId = this.repo.addThreadMessage(ME_ID, period.id, key, {
      who: 'agent',
      text: '',
      pending: true,
      at: this.clock.now().toISOString(),
    });
    const date = toIsoDate(this.clock.now());
    const evidenceFile = this.logs.fileName('note', THREAD_NOTE_STEM, date);
    const status = this.repo.results(ME_ID, period.id)[key]?.status ?? 'unmet';
    this.start(async () => {
      let reply: string;
      try {
        const { output } = await this.agents.run({
          agent: 'supervisor',
          kind: 'grade',
          task: 'supervisor.discuss',
          title: `Trao đổi · ${info.topic.name} · ${level}`,
          system: DISCUSS_SYSTEM,
          prompt: discussPrompt({
            mode,
            period,
            topic: info.topic,
            level,
            requirement: text,
            status: STATUS_LABELS[status],
            thread,
            evidenceFile,
          }),
          schema: discussSchema,
          readFrom: this.options.logsDir(),
        });
        reply = output.reply;
        const described = thread.filter((message) => message.who === 'me').at(-1)?.text;
        if (mode === 'map' && output.map && described) {
          this.saveThreadNote(date, `${info.topic.name} · ${level} · ${text}`, [
            ...thread,
            { who: 'agent', text: reply },
          ]);
          const summary = output.map.summary.map((line) => line.trim()).filter(Boolean);
          this.repo.setResult(ME_ID, period.id, key, {
            status: 'met',
            evidence: [
              { file: evidenceFile, date: ddmm(date), quote: described },
              ...this.checkedEvidence(output.map.evidence, this.sources.known()).filter(
                (item) => item.file !== evidenceFile,
              ),
            ],
            summary: summary.length ? summary : [`Theo trao đổi với agent: ${described}`],
          });
        }
      } catch (error) {
        reply = error instanceof Error ? error.message : 'Agent không trả lời được.';
      }
      this.repo.fillThreadMessage(answerId, reply);
      this.changed();
    });
  }

  /** Appends the conversation to the day's `note_trao-doi-voi-agent_<date>.md`. */
  private saveThreadNote(date: string, title: string, thread: { who: 'me' | 'agent'; text: string }[]): void {
    const name = this.logs.fileName('note', THREAD_NOTE_STEM, date);
    const exists = this.logs.list('note').some((file) => file.name === name);
    const before = exists ? `${this.logs.read('note', name).trimEnd()}\n\n` : '# Trao đổi với agent\n\n';
    const lines = thread.map((message) => `- **${message.who === 'me' ? 'Bạn' : 'Agent'}:** ${message.text}`);
    this.logs.write({
      category: 'note',
      stem: THREAD_NOTE_STEM,
      date,
      content: `${before}## ${title}\n\n${lines.join('\n')}\n`,
    });
  }

  // ---- 1on1 --------------------------------------------------------------------------------

  /** The newest 1on1 log of a member that has not been saved as an entry yet. */
  private nextOneOnOneLog(member: MemberRow): { name: string; date: string } | null {
    const prefix = `1on1_${slugify(member.name)}`;
    const saved = new Set((this.repo.oneOnOnes()[member.id] ?? []).map((entry) => entry.file));
    const file = this.logs
      .list('oneonone')
      .find(
        (log) =>
          !log.summary &&
          isTextFile(log.name) &&
          (log.name.startsWith(`${prefix}_`) || log.name.startsWith(`${prefix}-`)) &&
          !saved.has(log.name),
      );
    return file ? { name: file.name, date: file.date ?? toIsoDate(this.clock.now()) } : null;
  }

  /** "Trích từ log 1on1": the Assistant proposes lines from the member's newest 1on1 log. */
  extractOneOnOne(memberId: string): GradeState {
    const member = this.memberOrThrow(memberId);
    if (this.extracting.has(memberId)) return this.state();
    const log = this.nextOneOnOneLog(member);
    if (!log) throw new GradeError('Chưa có log 1on1 mới của member này trong folder logs', 404);
    if (!this.agents.isEnabled('assistant')) throw new AgentDisabledError('assistant');
    const previousNext = this.repo.oneOnOnes()[memberId]?.[0]?.next ?? [];
    this.extracting.set(memberId, { file: log.name, date: log.date });
    this.start(async () => {
      try {
        const { output } = await this.agents.run({
          agent: 'assistant',
          kind: 'assist',
          task: 'assistant.extract-1on1',
          title: `Trích 1on1 · ${member.name}`,
          system: EXTRACT_ONEONONE_SYSTEM,
          prompt: extractOneOnOnePrompt({
            member: member.name,
            file: log.name,
            content: this.logs.read('oneonone', log.name),
            previousNext,
          }),
          schema: extractOneOnOneSchema,
        });
        const items: GradeExtractItem[] = [
          ...output.review.map((line) => ({ kind: 'Review' as const, text: line.text, state: line.state })),
          ...output.next.map((text) => ({ kind: 'Next' as const, text, state: null })),
          ...output.notes.map((text) => ({ kind: 'Lưu ý' as const, text, state: null })),
        ];
        this.repo.setExtract(memberId, { file: log.name, date: log.date, items });
      } catch {
        // The failed run is listed on "Agent & phase"; here the proposal simply does not appear.
      }
      this.extracting.delete(memberId);
      this.changed();
    });
    return this.changed();
  }

  /** "Lưu vào 1on1": saves the picked lines (by index) as a new entry. */
  saveExtract(memberId: string, picked: number[]): GradeState {
    this.memberOrThrow(memberId);
    const extract = this.repo.extracts()[memberId];
    if (!extract) throw new GradeError('Không còn đề xuất 1on1 này', 404);
    const items = extract.items.filter((_, index) => picked.includes(index));
    this.repo.insertOneOnOne(
      memberId,
      {
        id: randomUUID(),
        date: extract.date,
        file: extract.file,
        review: items
          .filter((item) => item.kind === 'Review')
          .map((item) => ({ text: item.text, state: item.state ?? 'todo' })),
        next: items.filter((item) => item.kind === 'Next').map((item) => item.text),
        notes: items.filter((item) => item.kind === 'Lưu ý').map((item) => item.text),
      },
      this.clock.now().toISOString(),
    );
    this.repo.setExtract(memberId, null);
    return this.changed();
  }

  dismissExtract(memberId: string): GradeState {
    this.repo.setExtract(memberId, null);
    return this.changed();
  }

  // ---- inbox -------------------------------------------------------------------------------

  /** "Phân loại": the Assistant proposes where each inbox file belongs, then the files are moved. */
  classifyInbox(): GradeState {
    const inbox = this.logs.overview().inbox.slice(0, MAX_INBOX_FILES);
    if (this.classifying || inbox.length === 0) return this.state();
    if (!this.agents.isEnabled('assistant')) throw new AgentDisabledError('assistant');
    this.classifying = true;
    const today = toIsoDate(this.clock.now());
    this.start(async () => {
      try {
        const files = inbox.map((name) => ({
          name,
          text: INBOX_TEXT_EXTENSIONS.has(path.extname(name).toLowerCase())
            ? this.logs.readInbox(name).toString('utf8')
            : null,
        }));
        const { output } = await this.agents.run({
          agent: 'assistant',
          kind: 'assist',
          task: 'assistant.classify-inbox',
          title: `Phân loại inbox · ${inbox.length} file`,
          system: CLASSIFY_INBOX_SYSTEM,
          prompt: classifyInboxPrompt({ today, files }),
          schema: classifyInboxSchema,
        });
        const remaining = new Set(inbox);
        for (const file of output.files) {
          // Only files that were offered are moved, each once, under a name built here.
          if (!remaining.delete(file.name)) continue;
          const stem =
            slugify(file.description) || slugify(path.basename(file.name, path.extname(file.name)));
          this.logs.classify(
            file.name,
            file.category,
            stem || 'khong-ro',
            isRealDate(file.date) ? file.date : today,
          );
        }
      } catch {
        // Files that could not be classified stay in the inbox.
      }
      this.classifying = false;
      this.changed();
    });
    return this.changed();
  }

  // ---- links between topics ----------------------------------------------------------------

  private periodOrThrow(id: string): Period {
    const { period, previous } = this.periods();
    const found = [period, previous].find((candidate) => candidate.id === id) ?? parsePeriod(id);
    if (!found) throw new GradeError('Kỳ không hợp lệ', 400);
    return found;
  }

  /** Files that can still become an action of the period, by type. */
  listSources(periodId: string): GradeSources {
    const period = this.periodOrThrow(periodId);
    const used = new Set(this.repo.actions(period.id).map((action) => action.src));
    const out: GradeSources = this.demoSources ? { plan: [], log: [], note: [] } : this.sources.list(period);
    for (const source of this.demoSources ?? [])
      out[source.type].push({ src: source.src, name: source.name, steps: source.steps });
    for (const type of Object.keys(out) as GradeSourceType[])
      out[type] = out[type].filter((source) => !used.has(source.src));
    return out;
  }

  /** "Thêm": turns a source into an action. Its steps come from the source, never from the user. */
  addAction(input: { period: string; type: GradeSourceType; src: string }): GradeState {
    const period = this.periodOrThrow(input.period);
    const offered = this.listSources(period.id)[input.type].find((source) => source.src === input.src);
    if (!offered) throw new GradeError('Nguồn này không còn trong danh sách', 404);
    const id = `x${randomUUID().slice(0, 8)}`;
    const demo = this.demoSources?.find((source) => source.src === input.src && source.type === input.type);

    if (demo?.parsed) {
      this.repo.insertAction({
        id,
        period: period.id,
        name: offered.name,
        srcType: input.type,
        src: input.src,
        extracting: false,
      });
      this.repo.setSteps(id, null, demo.parsed);
      return this.changed();
    }
    const category = this.sources.locate(input.src);
    if (!category) throw new GradeError('Không tìm thấy file nguồn trong folder logs', 404);
    if (input.type === 'plan') {
      const plan = parsePlan(input.src, this.logs.read(category, input.src));
      this.repo.insertAction({
        id,
        period: period.id,
        name: offered.name,
        srcType: input.type,
        src: input.src,
        extracting: false,
      });
      this.repo.setSteps(id, null, plan.steps);
      return this.changed();
    }

    if (!this.agents.isEnabled('assistant')) throw new AgentDisabledError('assistant');
    this.repo.insertAction({
      id,
      period: period.id,
      name: offered.name,
      srcType: input.type,
      src: input.src,
      extracting: true,
    });
    const summaryFile = `${path.basename(input.src, path.extname(input.src))}_summary${path.extname(input.src)}`;
    const hasSummary = this.logs.list(category).some((file) => file.name === summaryFile);
    this.start(async () => {
      try {
        const { output } = await this.agents.run({
          agent: 'assistant',
          kind: 'assist',
          task: 'assistant.extract-steps',
          title: `Trích bước · ${describeFile(input.src)}`,
          system: EXTRACT_STEPS_SYSTEM,
          prompt: extractStepsPrompt({
            file: input.src,
            content: this.logs.read(category, input.src),
            summaryFile: hasSummary ? summaryFile : null,
            summary: hasSummary ? this.logs.read(category, summaryFile) : null,
          }),
          schema: extractStepsSchema,
        });
        // The user may have removed the action while the agent worked.
        if (this.repo.action(id)) {
          this.repo.setSteps(
            id,
            output.name.trim() || null,
            output.steps.map((step) => ({
              phase: '•',
              text: step.text.trim(),
              cite: `${step.fromSummary && hasSummary ? summaryFile : input.src} › ${step.where.trim()}`,
            })),
          );
        }
      } catch {
        // Without steps there is no action; the source is offered again.
        this.repo.removeAction(id);
      }
      this.changed();
    });
    return this.changed();
  }

  removeAction(id: string): GradeState {
    if (!this.repo.removeAction(id)) throw new GradeError('Không tìm thấy action', 404);
    return this.changed();
  }

  setStepTopic(stepId: string, topicId: string | null): GradeState {
    if (topicId !== null) this.topicOrThrow(topicId);
    if (!this.repo.setStepTopic(stepId, topicId)) throw new GradeError('Không tìm thấy bước', 404);
    return this.changed();
  }

  private start(work: () => Promise<void>): void {
    const job: Promise<void> = work()
      .catch(() => undefined)
      .finally(() => this.jobs.delete(job));
    this.jobs.add(job);
  }
}
