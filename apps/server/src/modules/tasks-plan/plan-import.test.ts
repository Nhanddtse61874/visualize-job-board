import {
  FRAME_EMPTY_TEXT,
  frameLines,
  planMarkdown,
  type Pdca,
  type PlanFields,
  type PlanTemplate,
  type Task,
  type TaskStatus,
} from '@dev-cockpit/shared';
import { describe, expect, it } from 'vitest';
import {
  importLimitError,
  importedFields,
  importedPdca,
  parsePlanMarkdown,
  sameContent,
} from './plan-import.js';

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
    const imported = parsePlanMarkdown('### Đánh giá\n- [x] a\n- [ ] b _(đang làm)_\n* c\n1. d _(đang làm)_');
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

  it('never cuts what it reads, and says what is too big instead', () => {
    // What the app can hold is read whole: 150 items in a phase, an item of 600 and one of 3.000
    // characters, a section of 55 ideas, a section of 3.000 characters.
    const many = ['### Plan', ...Array.from({ length: 150 }, (_, index) => `- việc ${index}`)].join('\n');
    const long = `### Plan\n- ${'x'.repeat(600)}\n- ${'z'.repeat(3000)}`;
    const causes = [
      '## Nguyên nhân gốc',
      ...Array.from({ length: 55 }, (_, index) => `${index + 1}. Ý ${index}`),
    ];
    const frame = `## Vấn đề\n${'y'.repeat(3000)}`;
    expect(parsePlanMarkdown(many).pdca?.P).toHaveLength(150);
    expect(parsePlanMarkdown(long).pdca?.P.map((entry) => entry.text.length)).toEqual([600, 3000]);
    expect(parsePlanMarkdown(causes.join('\n')).sections[0]?.lines).toHaveLength(55);
    expect(parsePlanMarkdown(frame).sections[0]?.lines.join('\n')).toHaveLength(3000);
    for (const markdown of [many, long, causes.join('\n'), frame]) {
      expect(importLimitError(parsePlanMarkdown(markdown))).toBeNull();
    }

    const tooMany = ['### Plan', ...Array.from({ length: 1001 }, (_, index) => `- việc ${index}`)].join('\n');
    expect(importLimitError(parsePlanMarkdown(tooMany))).toContain('Pha Plan có hơn 1.000 mục');
    expect(importLimitError(parsePlanMarkdown(`### Do\n- ${'x'.repeat(3001)}`))).toContain(
      'dài hơn 3.000 ký tự',
    );
    expect(importLimitError(parsePlanMarkdown(`## Vấn đề\n${'y'.repeat(5001)}`))).toContain(
      'Mục khung “Vấn đề” dài hơn 5.000 ký tự',
    );
  });

  it('keeps the lines of a frame section as the file has them, and counts its ideas without the markers', () => {
    const imported = parsePlanMarkdown('## Mục tiêu cải thiện\n- - x\n- + 20% doanh thu\n1. ý ba\n');
    const target = imported.sections[0];
    expect(target?.raw).toEqual(['- - x', '- + 20% doanh thu', '1. ý ba']);
    expect(target?.lines).toEqual(['- x', '+ 20% doanh thu', 'ý ba']);
    // The stored value is read back once: the second marker is part of the idea.
    const fields = importedFields(imported, 'problem', {});
    expect(frameLines(fields.target)).toEqual(['- x', '+ 20% doanh thu', 'ý ba']);
  });

  it('keeps a heading deeper than its section inside that section', () => {
    const imported = parsePlanMarkdown(
      [
        '## Nguyên nhân gốc',
        '### Kỹ thuật',
        '- Thiếu cache',
        '#### Quy trình',
        '- Review chậm',
        '## Mục tiêu cải thiện',
        'Nhanh hơn',
        '### Do',
        '#### Tuần 1',
        '- Bật cache',
        '### Check',
        '- Đo lại',
      ].join('\n'),
    );
    expect(imported.sections.find((section) => section.key === 'causes')?.lines).toEqual([
      'Thiếu cache',
      'Review chậm',
    ]);
    expect(imported.sections.find((section) => section.key === 'target')?.lines).toEqual(['Nhanh hơn']);
    expect(imported.pdca).toMatchObject({
      D: [{ text: 'Bật cache' }],
      C: [{ text: 'Đo lại' }],
      P: [],
    });
  });

  it('ignores fenced code blocks', () => {
    const imported = parsePlanMarkdown(
      [
        '### Plan',
        '- thật 1',
        '```md',
        '## Vấn đề',
        '- giả 1',
        '### Do',
        '```',
        '- thật 2',
        '~~~',
        '- giả 2',
        '~~~',
      ].join('\n'),
    );
    expect(imported.sections).toEqual([]);
    expect(imported.pdca?.P.map((entry) => entry.text)).toEqual(['thật 1', 'thật 2']);
    expect(imported.pdca?.D).toEqual([]);
  });

  it('takes the mark of an item in progress only when it is the exact mark of the export', () => {
    const imported = parsePlanMarkdown(
      [
        '### Plan',
        '- [ ] Việc A (đang làm)',
        '- [x] Việc B (đang làm)',
        '- [ ] abc (đang làm)_',
        '- [ ] Việc C _(đang làm)_',
        '- [x] Việc D _(đang làm)_',
      ].join('\n'),
    );
    expect(imported.pdca?.P).toEqual([
      { text: 'Việc A (đang làm)', st: 'todo' },
      { text: 'Việc B (đang làm)', st: 'done' },
      { text: 'abc (đang làm)_', st: 'todo' },
      { text: 'Việc C', st: 'active' },
      { text: 'Việc D _(đang làm)_', st: 'done' },
    ]);
  });

  it('reads the header only from the first quotation before any heading, field by field', () => {
    const header =
      '> Group: Pha Do team · Template: Problem-driven + PDCA · Chu kỳ 3 · Pha: Act · Hạn: — · Phiên bản v9';
    expect(parsePlanMarkdown(`# T\n\n${header}\n\n## Vấn đề\nA`)).toMatchObject({
      template: 'problem',
      cycle: 3,
      phase: 'A',
    });
    // A group name that looks like fields does not move the plan.
    const spoof =
      '> Group: X · Chu kỳ 7 · Pha: Check · Template: Purpose-driven + PDCA · Chu kỳ 3 · Pha: Do · Hạn: — · Phiên bản v1';
    expect(parsePlanMarkdown(`${spoof}\n## Vấn đề\nA`)).toMatchObject({
      cycle: 3,
      phase: 'D',
      template: 'purpose',
    });
    // Hand-written header.
    expect(parsePlanMarkdown('> Template: Purpose-driven · Chu kỳ 2 · Pha: Check\n- a')).toMatchObject({
      template: 'purpose',
      cycle: 2,
      phase: 'C',
    });
    // Later quotations are content, in a frame section and in a phase.
    const imported = parsePlanMarkdown(
      '## Vấn đề\n> Template: Purpose-driven · Chu kỳ 5 · Pha: Do\n> ý trích dẫn\n### Do\n> - việc trích dẫn',
    );
    expect(imported).toMatchObject({ template: 'problem', cycle: null, phase: null });
    expect(imported.sections[0]?.lines).toEqual([
      'Template: Purpose-driven · Chu kỳ 5 · Pha: Do',
      'ý trích dẫn',
    ]);
    expect(imported.pdca?.D).toEqual([{ text: 'việc trích dẫn', st: 'todo' }]);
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

/** What "Nhập .md" would make of the plan's own export: the plan it already has, or something else. */
function roundTrip(groupName: string, task: Task): { same: boolean; template: PlanTemplate | null } {
  const plan = task.plan;
  if (!plan) throw new Error('no plan');
  const imported = parsePlanMarkdown(planMarkdown(groupName, task));
  expect(importLimitError(imported)).toBeNull();
  const next = {
    fields: importedFields(imported, plan.template, plan.fields),
    pdca: imported.pdca ? importedPdca(imported.pdca, plan.pdca) : plan.pdca,
    phase: imported.phase ?? plan.phase,
    cycle: imported.cycle ?? plan.cycle,
  };
  return { same: sameContent(plan.template, next, plan), template: imported.template };
}

describe('the export read back', () => {
  const tricky = [
    item('1', 'Việc A (đang làm)', 'done'),
    item('2', 'abc (đang làm)_', 'todo'),
    item('3', '# giống tiêu đề', 'todo'),
    item('4', '> giống trích dẫn', 'active'),
    item('5', 'Việc B', 'active'),
    item('6', 'Việc C _(đang làm)_', 'done'),
    item('7', '[x] giống ô chọn', 'todo'),
  ];

  it('is the plan it came from, whatever the group, the items and the ideas look like', () => {
    const purpose = taskOf(
      'purpose',
      {
        purpose: '# giống tiêu đề',
        beneficiary: '> giống trích dẫn',
        outcome: '```giống hàng rào',
        criteria: [
          'Ý một',
          '# ý hai',
          '> ý ba',
          '-5 độ so với hôm qua',
          '- - dấu kép',
          '- + 20% doanh thu',
          '1.5s nhanh hơn',
        ],
      },
      { P: tricky, D: [item('8', 'Pha Do', 'todo')], C: [], A: [item('9', '## giống mục', 'todo')] },
    );
    for (const group of ['Pha Do team', 'Nhóm · Chu kỳ 7 · Pha: Check', '> Group', '# Nhóm']) {
      expect(roundTrip(group, purpose)).toEqual({ same: true, template: 'purpose' });
    }

    const problem = taskOf(
      'problem',
      {
        problem: FRAME_EMPTY_TEXT.replace('Chưa có', 'Chưa có'),
        current: '- một ý bắt đầu bằng gạch\n# và một ý như tiêu đề',
        causes: ['- gạch đầu dòng'],
        target: '1) số',
      },
      { P: [], D: tricky, C: [], A: [] },
    );
    expect(roundTrip('Pha Do team', problem)).toEqual({ same: true, template: 'problem' });
  });

  it('is the plan it came from with a lone idea that starts with a marker', () => {
    const task = taskOf(
      'purpose',
      { purpose: '- + 20% doanh thu', outcome: '- - x', beneficiary: '+ 1 người' },
      { P: [], D: [], C: [], A: [] },
    );
    expect(roundTrip('G', task)).toEqual({ same: true, template: 'purpose' });
  });

  it('is the plan it came from with 300 long daily logs and 400 versions', () => {
    const task = taskOf(
      'problem',
      { problem: 'Chậm', causes: ['A', 'B'] },
      { P: [item('1', 'Đo', 'todo')], D: [], C: [], A: [] },
    );
    const plan = task.plan;
    if (!plan) throw new Error('no plan');
    plan.logs = Array.from({ length: 300 }, (_, index) => ({
      id: `l${index}`,
      date: '2026-11-19',
      text: `${'nhật ký dài '.repeat(500)}${index}`,
      by: null,
      changes: ['+ Do: x'],
    }));
    plan.history = Array.from({ length: 400 }, (_, index) => ({
      version: index + 1,
      at: '2026-11-19T10:00:00.000Z',
      who: 'Bạn',
      label: `Sửa mục ${index}`,
      canUndo: false,
    }));
    expect(planMarkdown('G', task).length).toBeGreaterThan(200_000);
    expect(roundTrip('G', task)).toEqual({ same: true, template: 'problem' });
  });

  it('is the plan it came from with 55 causes and long items', () => {
    const causes = Array.from({ length: 55 }, (_, index) => `Nguyên nhân số ${index + 1}`);
    const long = (letter: string) => item(letter, `${letter} `.repeat(1400).trim(), 'todo');
    const task = taskOf(
      'problem',
      { causes, problem: 'x'.repeat(2500) },
      {
        P: [long('a'), long('b')],
        D: Array.from({ length: 150 }, (_, i) => item(`d${i}`, `Việc ${i}`, 'done')),
        C: [],
        A: [],
      },
    );
    expect(roundTrip('G', task)).toEqual({ same: true, template: 'problem' });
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
