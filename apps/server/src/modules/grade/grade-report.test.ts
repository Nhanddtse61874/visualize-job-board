import { GRADE_REPORT_SAMPLE, type GradeCriteria } from '@dev-cockpit/shared';
import { describe, expect, it } from 'vitest';
import { renderGradeReport, type ReportInput } from './grade.report.js';

const criteria: GradeCriteria = {
  levels: ['A', 'B', 'C'],
  tracks: ['Dev'],
  tabs: {
    org: {
      name: 'Org',
      levels: ['A', 'B'],
      principle: '',
      topics: [
        { id: 'o1', name: 'Phối hợp | giao tiếp\nnhóm', desc: '', req: { A: ['x', 'y'], B: ['z'] } },
        { id: 'o2', name: 'Chỉ ở bậc C', desc: '', req: {} },
      ],
    },
    prod: {
      name: 'Prod',
      levels: ['C'],
      principle: '',
      topics: [{ id: 'p1', name: 'Chất lượng', desc: '', req: { C: ['v'] } }],
    },
  },
};

const input: ReportInput = {
  period: { id: 'FY2026_2nd', from: '2026-10-01', to: '2027-03-31', label: '10/2026 – 03/2027' },
  today: '2026-11-20',
  member: { name: 'Tôi', track: 'Dev', level: 'A' },
  window: ['A'],
  criteria,
  scores: { o1: { cur: 3, target: 4 } },
  results: {
    'o1|A|0': {
      status: 'met',
      summary: ['Đã làm x'],
      evidence: [{ file: 'plan_a_20261101.md', date: '01/11', quote: 'trích' }],
    },
    'o1|A|1': { status: 'weak', summary: [], evidence: [] },
    'o1|B|0': { status: 'met', summary: ['ngoài cửa sổ'], evidence: [] },
  },
  topicNotes: { o1: 'Ý chung 1\nÝ chung 2' },
  reqNotes: { 'o1|A|0': { text: 'Ý 1\nÝ 2', by: 'agent' } },
  lastRun: { number: 2, finishedAt: new Date(2026, 10, 18, 21, 5).toISOString() },
};

describe('renderGradeReport', () => {
  it('fills every variable and keeps unknown ones', () => {
    const text = renderGradeReport(`${GRADE_REPORT_SAMPLE}\n{khong_co} {ky}`, input);
    expect(text).toContain('# Báo cáo grade roles · FY2026_2nd');
    expect(text).toContain('- Thành viên: Tôi · Dev · A');
    expect(text).toContain('- Kỳ: 10/2026 – 03/2027');
    expect(text).toContain('- Lần đánh giá: #2 · 18/11 21:05');
    expect(text).toContain('- Ngày xuất: 20/11/2026');
    expect(text).toContain('{khong_co} FY2026_2nd');
    expect(text).not.toMatch(/\{(ky|bang_diem|chi_tiet|level)\}/);
  });

  it('escapes table cells', () => {
    const text = renderGradeReport('{bang_diem}', input);
    expect(text).toContain('| 1 | Phối hợp \\| giao tiếp nhóm | 3 | 4 | 1/2 |');
  });

  it('lists only requirements of the evaluation window with status, summary, evidence and notes', () => {
    const text = renderGradeReport('{chi_tiet}', input);
    expect(text).toContain('#### #1 Phối hợp | giao tiếp\nnhóm · hiện tại 3 · mục tiêu 4');
    expect(text).toContain('- Note chung: Ý chung 1 / Ý chung 2');
    expect(text).toContain(
      '- [A] x: Đạt\n  - Đã làm x\n  - Evidence: plan_a_20261101.md · “trích”\n  - Note: Ý 1\n  - Note: Ý 2',
    );
    expect(text).toContain('- [A] y: Chưa đủ evidence');
    expect(text).not.toContain('ngoài cửa sổ');
    expect(text).not.toContain('- [B]');
    expect(text).toContain('- Không có yêu cầu ở các level đang đánh giá.');
  });

  it('says when nothing was evaluated', () => {
    const empty = renderGradeReport('{lan_danh_gia}|{bang_diem}', {
      ...input,
      lastRun: null,
      scores: {},
      results: {},
    });
    expect(empty).toContain('chưa có|');
    expect(empty).toContain('| 1 | Phối hợp \\| giao tiếp nhóm | — | — | 0/2 |');
    expect(empty).toContain('| 2 | Chỉ ở bậc C | — | — | — |');
  });

  it('does not fill a variable that a value contains', () => {
    const text = renderGradeReport('{thanh_vien}', { ...input, member: { ...input.member, name: '{ky}' } });
    expect(text).toBe('{ky}');
  });
});
