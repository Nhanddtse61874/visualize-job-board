import {
  FRAME_EMPTY_TEXT,
  planMarkdown,
  type Pdca,
  type PlanFields,
  type PlanTemplate,
  type Task,
  type TaskStatus,
} from '@dev-cockpit/shared';
import { describe, expect, it } from 'vitest';
import { importedFields, importedPdca, parsePlanMarkdown, sameContent } from './plan-import.js';

const item = (id: string, text: string, st: TaskStatus, isNew = false) => ({ id, text, st, isNew });

function taskOf(template: PlanTemplate, fields: PlanFields, pdca: Pdca): Task {
  return {
    id: 't1',
    title: 'Giảm thời gian vào lobby',
    due: '2026-12-15',
    st: 'active',
    note: '',
    checks: [],
    updatedAt: '2026-11-19T10:00:00.000Z',
    plan: {
      template,
      cycle: 2,
      phase: 'D',
      version: 5,
      session: 's',
      file: 'f.md',
      fields,
      pdca,
      logs: [
        { id: 'l1', date: '2026-11-19', text: 'Dòng 1\nDòng 2', by: null, changes: ['+ Do: thêm cache'] },
      ],
      history: [
        { version: 1, at: '2026-11-18T10:00:00.000Z', who: 'Bạn', label: 'Khởi tạo', canUndo: false },
      ],
      proposal: null,
      updating: false,
    },
  } as unknown as Task;
}

describe('parsePlanMarkdown', () => {
  it('reads back the plan that "Xuất .md" writes', () => {
    const task = taskOf(
      'problem',
      { current: 'p50 2,8s\np95 5,1s', causes: ['A', 'B'] },
      {
        P: [item('1', 'Gộp request', 'done'), item('2', 'Đo p50', 'active')],
        D: [item('3', 'Viết endpoint', 'todo')],
        C: [],
        A: [item('4', 'Dùng làm chuẩn', 'todo')],
      },
    );
    const imported = parsePlanMarkdown(planMarkdown('Mission', task));

    expect(imported).toMatchObject({ template: 'problem', cycle: 2, phase: 'D' });
    const lines = (key: string) => imported.sections.find((section) => section.key === key)?.lines;
    expect(lines('current')).toEqual(['p50 2,8s', 'p95 5,1s']);
    expect(lines('causes')).toEqual(['A', 'B']);
    expect(lines('problem')).toEqual([]);
    expect(imported.pdca).toEqual({
      P: [
        { text: 'Gộp request', st: 'done' },
        { text: 'Đo p50', st: 'active' },
      ],
      D: [{ text: 'Viết endpoint', st: 'todo' }],
      C: [],
      A: [{ text: 'Dùng làm chuẩn', st: 'todo' }],
    });
    // Nothing of "Nhật ký" or "Lịch sử phiên bản" is a task line.
    expect(JSON.stringify(imported)).not.toContain('thêm cache');
    expect(JSON.stringify(imported)).not.toContain('Khởi tạo');
  });

  it('finds frame sections by label, by label without brackets or by key, whatever the accents and case', () => {
    const imported = parsePlanMarkdown('## HIỆN TRẠNG\np50 2,8s\n## muc dich\nX\n## criteria\n- a\n- b');
    const lines = (key: string) => imported.sections.find((section) => section.key === key)?.lines;
    expect(lines('current')).toEqual(['p50 2,8s']);
    expect(lines('purpose')).toEqual(['X']);
    expect(lines('criteria')).toEqual(['a', 'b']);
    expect(imported.template).toBeNull();
  });

  it('reads the empty-section text as empty and strips bullets and numbers', () => {
    const imported = parsePlanMarkdown(`## Vấn đề\n${FRAME_EMPTY_TEXT}\n## Nguyên nhân gốc\n1. A\n2) B\n- C`);
    expect(imported.sections.map((section) => [section.key, section.lines])).toEqual([
      ['problem', []],
      ['causes', ['A', 'B', 'C']],
    ]);
    expect(imported.template).toBe('problem');
  });

  it('takes Plan/Do/Check/Act headings in English or Vietnamese and the state of each item', () => {
    const imported = parsePlanMarkdown('### Đánh giá\n- [x] a\n- [ ] b _(đang làm)_\n* c\n1. d (đang làm)');
    expect(imported.pdca).toEqual({
      P: [],
      D: [],
      C: [
        { text: 'a', st: 'done' },
        { text: 'b', st: 'active' },
        { text: 'c', st: 'todo' },
        { text: 'd', st: 'active' },
      ],
      A: [],
    });
  });

  it('puts task lines outside the phases into Plan and skips Nhật ký and Lịch sử phiên bản', () => {
    const imported = parsePlanMarkdown(
      [
        '# Plan cải thiện build',
        '- việc 1',
        '## Ghi chú',
        '- [x] việc 2',
        '## Do',
        '- làm x',
        '## Nhật ký',
        '- **20/11** · y',
        '  - + Do: z',
        '## Lịch sử phiên bản',
        '- v1 · 20/11 10:00 · Bạn · z',
      ].join('\n'),
    );
    expect(imported.pdca?.P).toEqual([
      { text: 'việc 1', st: 'todo' },
      { text: 'việc 2', st: 'done' },
    ]);
    expect(imported.pdca?.D).toEqual([{ text: 'làm x', st: 'todo' }]);
  });

  it('has no PDCA when the file has no phase heading and no task line', () => {
    expect(parsePlanMarkdown('## Vấn đề\nA').pdca).toBeNull();
  });

  it('takes template, cycle and phase from the header line, else from the headings', () => {
    expect(
      parsePlanMarkdown(
        '> Group: G · Template: Purpose-driven + PDCA · Chu kỳ 3 · Pha: Check · Hạn: — · Phiên bản v9',
      ),
    ).toMatchObject({ template: 'purpose', cycle: 3, phase: 'C' });
    expect(parsePlanMarkdown('## Ai được lợi\nX').template).toBe('purpose');
    expect(parsePlanMarkdown('## PDCA · Chu kỳ 4\n### Do\n- a').cycle).toBe(4);
  });

  it('only takes headings at the start of a line', () => {
    expect(parsePlanMarkdown('## Nhật ký\n- **20/11** · a\n  ### Plan\n  - b').pdca).toBeNull();
  });

  it('bounds what one file can bring in', () => {
    const many = ['### Plan', ...Array.from({ length: 150 }, (_, index) => `- việc ${index}`)].join('\n');
    expect(parsePlanMarkdown(many).pdca?.P).toHaveLength(100);
    expect(parsePlanMarkdown(`### Plan\n- ${'x'.repeat(600)}`).pdca?.P[0]?.text).toHaveLength(500);
    const frame = parsePlanMarkdown(`## Vấn đề\n${'y'.repeat(3000)}`).sections[0]?.lines.join('\n') ?? '';
    expect(frame.length).toBeLessThanOrEqual(2000);
  });

  it('reads Windows line ends, a byte order mark and decomposed accents', () => {
    const imported = parsePlanMarkdown(
      `\uFEFF## Vấn đề\r\nA\r\n## ${'Mục tiêu cải thiện'.normalize('NFD')}\r\nB`,
    );
    expect(imported.sections.map((section) => [section.key, section.lines])).toEqual([
      ['problem', ['A']],
      ['target', ['B']],
    ]);
  });

  it('does not stall on a very long line of spaces', () => {
    const started = Date.now();
    parsePlanMarkdown(`- ${' '.repeat(150_000)}\n## ${' '.repeat(50_000)}x`);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

describe('applying an import', () => {
  it('keeps the sections a file does not name, replaces and clears the ones it names', () => {
    const imported = parsePlanMarkdown('## Vấn đề\nmới\n## Hiện trạng (số liệu)\n## Nguyên nhân gốc\nA\nB');
    const fields = importedFields(imported, 'problem', { problem: 'cũ', target: 'giữ', current: 'x' });
    expect(fields).toEqual({ problem: 'mới', target: 'giữ', causes: ['A', 'B'] });
  });

  it('keeps the id of an item whose text is unchanged in its phase', () => {
    const pdca = importedPdca(
      {
        P: [
          { text: 'Y', st: 'done' },
          { text: 'Z', st: 'todo' },
        ],
        D: [],
        C: [],
        A: [],
      },
      { P: [item('a', 'X', 'todo'), item('b', 'Y', 'todo', true)], D: [], C: [], A: [] },
    );
    expect(pdca.P.map((entry) => entry.id)[0]).toBe('b');
    expect(pdca.P[1]?.id).not.toBe('a');
    expect(pdca.P[1]?.id).not.toBe('b');
    expect(pdca.P.every((entry) => !entry.isNew)).toBe(true);
  });

  it('compares plans by content only', () => {
    const base = {
      phase: 'P' as const,
      cycle: 1,
      fields: { current: 'a\nb' },
      pdca: { P: [item('1', 'X', 'todo')], D: [], C: [], A: [] },
    };
    const same = {
      ...base,
      fields: { current: '- a\n- b' },
      pdca: { P: [item('2', 'X', 'todo', true)], D: [], C: [], A: [] },
    };
    expect(sameContent('problem', base, same)).toBe(true);
    expect(
      sameContent('problem', base, { ...base, pdca: { ...base.pdca, P: [item('1', 'X', 'done')] } }),
    ).toBe(false);
  });
});
