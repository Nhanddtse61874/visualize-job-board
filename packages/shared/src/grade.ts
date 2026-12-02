import { z } from 'zod';
import type { Period } from './period.js';

/** The two tabs of "Grade roles". Their names and content are the criteria the user edits in the Grade roles settings. */
export const GRADE_TAB_IDS = ['org', 'prod'] as const;
export type GradeTabId = (typeof GRADE_TAB_IDS)[number];

const shortText = z.string().trim().min(1).max(200);
/** A level name ends up in requirement keys (`<topic>|<level>|<index>`), so it cannot hold `|`. */
const levelName = shortText.regex(/^[^|]+$/, 'Tên bậc không được chứa dấu |');
const idText = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);

const gradeTopicSchema = z.strictObject({
  id: idText,
  name: shortText,
  desc: z.string().max(600),
  /** Requirements per role level; a level that is missing has no requirement for the topic. */
  req: z.record(levelName, z.array(z.string().trim().min(1).max(600)).max(12)),
});

const gradeTabSchema = z.strictObject({
  name: shortText,
  /** Role levels this tab has criteria for, in order. */
  levels: z.array(levelName).min(1).max(12),
  /** "Nguyên tắc chung"; line breaks are kept. */
  principle: z.string().max(4000),
  topics: z.array(gradeTopicSchema).min(1).max(40),
});

/** The criteria: everything about the roles that the user may replace (kept in the database). */
export const gradeCriteriaSchema = z
  .strictObject({
    /** Role levels from lowest to highest. */
    levels: z.array(levelName).min(1).max(12),
    tracks: z.array(shortText).min(1).max(12),
    tabs: z.strictObject({ org: gradeTabSchema, prod: gradeTabSchema }),
  })
  .refine(
    (criteria) => {
      const ids = GRADE_TAB_IDS.flatMap((tab) => criteria.tabs[tab].topics.map((topic) => topic.id));
      return new Set(ids).size === ids.length;
    },
    { message: 'Topic ids must be unique' },
  )
  .refine(
    (criteria) =>
      new Set(criteria.levels).size === criteria.levels.length &&
      GRADE_TAB_IDS.every((tab) =>
        criteria.tabs[tab].levels.every((level) => criteria.levels.includes(level)),
      ),
    { message: 'Tab levels must be role levels' },
  );

export type GradeCriteria = z.infer<typeof gradeCriteriaSchema>;
export type GradeCriteriaTab = GradeCriteria['tabs'][GradeTabId];
export type GradeTopic = GradeCriteriaTab['topics'][number];

/** Requirement keys with a result, a discussion or a note, and topic ids with a score, a general note, a proposal or a step linked to them. */
export interface GradeCriteriaUsage {
  reqKeys: string[];
  topicIds: string[];
}

export interface GradeScore {
  cur: number | null;
  target: number | null;
}

export type GradeReviewState = 'done' | 'active' | 'todo';

/** One saved 1on1 session of a member. */
export interface GradeOneOnOne {
  id: string;
  /** ISO `yyyy-mm-dd`. */
  date: string;
  /** Log file the entry was extracted from. */
  file: string;
  review: { text: string; state: GradeReviewState }[];
  next: string[];
  notes: string[];
}

export type GradeExtractKind = 'Review' | 'Next' | 'Lưu ý';

export interface GradeExtractItem {
  kind: GradeExtractKind;
  text: string;
  /** Only for `Review` lines. */
  state: GradeReviewState | null;
}

/** Lines the Assistant proposes from a 1on1 log; the user picks which ones to save. */
export interface GradeExtract {
  /** True while the Assistant is still reading the log. */
  running: boolean;
  file: string;
  /** ISO `yyyy-mm-dd`. */
  date: string;
  items: GradeExtractItem[];
}

export interface GradeMember {
  id: string;
  name: string;
  track: string;
  level: string;
  /** True for the user ("Tôi"): full evaluation. Other members get the light view. */
  full: boolean;
  color: string;
  /** Levels to evaluate; null means the default (previous, current and next level). */
  window: string[] | null;
  scores: Record<string, GradeScore>;
  oneOnOnes: GradeOneOnOne[];
  extract: GradeExtract | null;
}

export type GradeReqStatus = 'met' | 'weak' | 'unmet';

export interface GradeEvidence {
  /** Name of a file in the logs folder. */
  file: string;
  /** `dd/mm` taken from the file name; empty when the name has no date. */
  date: string;
  quote: string;
}

/** What the Supervisor found for one requirement (`<topic>|<level>|<index>`). */
export interface GradeReqResult {
  status: GradeReqStatus;
  evidence: GradeEvidence[];
  summary: string[];
}

export interface GradeProposal {
  score: number;
  /** e.g. `72%` */
  conf: string;
  reason: string;
}

export interface GradeThreadMessage {
  who: 'me' | 'agent';
  text: string;
  /** True while the agent is still answering. */
  pending: boolean;
}

/** The evaluation of the user in the current period. */
export type GradeNoteAuthor = 'me' | 'agent';

/** A note on one requirement: written by the user, or mapped from the topic note by the Supervisor. */
export interface GradeReqNote {
  text: string;
  by: GradeNoteAuthor;
}

export interface GradeEvaluation {
  running: boolean;
  /** Number of the last finished run in the period; 0 when there is none. */
  runNo: number;
  /** ISO timestamp of the last finished run. */
  ranAt: string | null;
  results: Record<string, GradeReqResult>;
  /** Proposed scores waiting for the user, by topic id. */
  proposals: Record<string, GradeProposal>;
  /** Discussion per requirement key. */
  threads: Record<string, GradeThreadMessage[]>;
  /** The user's note per topic id. */
  notes: Record<string, string>;
  /** The note per requirement key; several lines, one idea each. */
  reqNotes: Record<string, GradeReqNote>;
}

export const GRADE_SOURCE_TYPES = ['plan', 'log', 'note'] as const;
export type GradeSourceType = (typeof GRADE_SOURCE_TYPES)[number];
export const GRADE_PHASES = ['P', 'D', 'C', 'A', '•'] as const;
export type GradePhase = (typeof GRADE_PHASES)[number];

export interface GradeStep {
  id: string;
  phase: GradePhase;
  text: string;
  /** Where the step comes from, e.g. `plan_x_20261119.md › Do › mục 2`. */
  cite: string;
  topic: string | null;
}

/** A real piece of work (a plan, a log, a note) whose consecutive steps link topics. */
export interface GradeAction {
  id: string;
  name: string;
  srcType: GradeSourceType;
  src: string;
  steps: GradeStep[];
  /** True while the Assistant is still taking the steps from the source. */
  extracting: boolean;
}

/** A file of the logs folder that can become an action. */
export interface GradeSource {
  src: string;
  name: string;
  /** Number of steps, when it is known before the source is added. */
  steps: number | null;
}

export type GradeSources = Record<GradeSourceType, GradeSource[]>;

/** Error codes of a refused save of the criteria (409), so the editor does not read the message text. */
export const GRADE_CRITERIA_CHANGED = 'criteria_changed';
export const GRADE_CRITERIA_LOSS_CHANGED = 'criteria_loss_changed';
export const GRADE_CRITERIA_CHANGED_MESSAGE = 'Bộ tiêu chí vừa được sửa ở nơi khác — tải lại rồi sửa tiếp';

/** Everything "Grade roles" shows. */
export interface GradeState {
  /** Grows with every change, so a client can drop an answer older than what it already shows. */
  rev: number;
  period: Period;
  previousPeriod: Period;
  criteria: GradeCriteria;
  /** True while the criteria are the sample content of the design. */
  criteriaIsSample: boolean;
  /** Grows with every save of the criteria; a save made on top of an older one is refused. */
  criteriaRev: number;
  /** What holds data, in any period: the loss a save of the criteria can cause. */
  criteriaUsage: GradeCriteriaUsage;
  members: GradeMember[];
  evaluation: GradeEvaluation;
  /** The report template of "Xuất báo cáo"; null until the user writes one. */
  report: { template: string | null };
  /** True while the Assistant is classifying the inbox. */
  classifying: boolean;
  /** Actions by period id (the current and the previous period). */
  links: Record<string, GradeAction[]>;
}

/** Key of one requirement: `<topic id>|<level>|<index>`. */
export function gradeReqKey(topicId: string, level: string, index: number): string {
  return `${topicId}|${level}|${index}`;
}
