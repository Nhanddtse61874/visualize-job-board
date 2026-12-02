import {
  GRADE_TAB_IDS,
  gradeReportVarPattern,
  gradeReqKey,
  type GradeCriteria,
  type GradeReqNote,
  type GradeReqResult,
  type GradeScore,
  type Period,
} from '@dev-cockpit/shared';

export const STATUS_LABELS = { met: 'Đạt', weak: 'Chưa đủ evidence', unmet: 'Chưa đạt' } as const;

export interface ReportInput {
  period: Period;
  /** ISO `yyyy-mm-dd`. */
  today: string;
  member: { name: string; track: string; level: string };
  /** Levels that are evaluated. */
  window: string[];
  criteria: GradeCriteria;
  scores: Record<string, GradeScore>;
  results: Record<string, GradeReqResult>;
  topicNotes: Record<string, string>;
  reqNotes: Record<string, GradeReqNote>;
  lastRun: { number: number; finishedAt: string } | null;
}

const NONE = '—';
const pad = (n: number): string => String(n).padStart(2, '0');
const cell = (text: string): string => text.replaceAll('|', '\\|').replace(/\s*\r?\n\s*/g, ' ');
const lines = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

function lastRunText(run: ReportInput['lastRun']): string {
  if (!run) return 'chưa có';
  const at = new Date(run.finishedAt);
  return `#${run.number} · ${pad(at.getDate())}/${pad(at.getMonth() + 1)} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

/** The levels of a tab that are evaluated, with the requirements of a topic at each. */
function windowLevels(input: ReportInput, tab: (typeof GRADE_TAB_IDS)[number]): string[] {
  return input.criteria.tabs[tab].levels.filter((level) => input.window.includes(level));
}

function scoreTable(input: ReportInput): string {
  const out: string[] = [];
  for (const tab of GRADE_TAB_IDS) {
    const data = input.criteria.tabs[tab];
    const levels = windowLevels(input, tab);
    out.push(
      `### ${data.name}`,
      '',
      '| # | Topic | Hiện tại | Mục tiêu | Yêu cầu đạt |',
      '|---|---|---|---|---|',
    );
    data.topics.forEach((topic, index) => {
      const score = input.scores[topic.id];
      let total = 0;
      let met = 0;
      for (const level of levels)
        (topic.req[level] ?? []).forEach((_, i) => {
          total++;
          if (input.results[gradeReqKey(topic.id, level, i)]?.status === 'met') met++;
        });
      out.push(
        `| ${index + 1} | ${cell(topic.name)} | ${score?.cur ?? NONE} | ${score?.target ?? NONE} | ${total === 0 ? NONE : `${met}/${total}`} |`,
      );
    });
    out.push('');
  }
  return out.join('\n').trimEnd();
}

function details(input: ReportInput): string {
  const out: string[] = [];
  for (const tab of GRADE_TAB_IDS) {
    const data = input.criteria.tabs[tab];
    const levels = windowLevels(input, tab);
    out.push(`### ${data.name}`, '');
    data.topics.forEach((topic, index) => {
      const score = input.scores[topic.id];
      out.push(
        `#### #${index + 1} ${topic.name} · hiện tại ${score?.cur ?? NONE} · mục tiêu ${score?.target ?? NONE}`,
        '',
      );
      const topicNote = input.topicNotes[topic.id];
      if (topicNote) out.push(`- Note chung: ${lines(topicNote).join(' / ')}`);
      let any = false;
      for (const level of levels) {
        (topic.req[level] ?? []).forEach((text, i) => {
          any = true;
          const key = gradeReqKey(topic.id, level, i);
          const result = input.results[key];
          out.push(`- [${level}] ${text}: ${STATUS_LABELS[result?.status ?? 'unmet']}`);
          for (const line of result?.summary ?? []) out.push(`  - ${line}`);
          for (const item of result?.evidence ?? []) out.push(`  - Evidence: ${item.file} · “${item.quote}”`);
          for (const line of lines(input.reqNotes[key]?.text ?? '')) out.push(`  - Note: ${line}`);
        });
      }
      if (!any) out.push('- Không có yêu cầu ở các level đang đánh giá.');
      out.push('');
    });
  }
  return out.join('\n').trimEnd();
}

/** Fills the template; a name that is not a variable stays as it was written. */
export function renderGradeReport(template: string, input: ReportInput): string {
  const values: Record<string, () => string> = {
    ky: () => input.period.id,
    khoang_thoi_gian: () => input.period.label,
    ngay_xuat: () => `${input.today.slice(8, 10)}/${input.today.slice(5, 7)}/${input.today.slice(0, 4)}`,
    thanh_vien: () => input.member.name,
    track: () => input.member.track,
    level: () => input.member.level,
    lan_danh_gia: () => lastRunText(input.lastRun),
    bang_diem: () => scoreTable(input),
    chi_tiet: () => details(input),
  };
  return template.replace(gradeReportVarPattern(), (match, name: string) =>
    Object.hasOwn(values, name) ? (values[name] as () => string)() : match,
  );
}
