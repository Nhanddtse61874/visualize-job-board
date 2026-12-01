import { describe, expect, it } from 'vitest';
import {
  FRAME_EMPTY_TEXT,
  frameLines,
  planLines,
  planMarkdown,
  type PlanFields,
  type Task,
} from './tasks.js';

describe('planLines', () => {
  it('splits a text into ideas, one per line, without bullets or numbers', () => {
    expect(planLines(' - A \n\n2) B\n* C\n• D\n10. E\n1.5s nhanh hơn')).toEqual([
      'A',
      'B',
      'C',
      'D',
      'E',
      '1.5s nhanh hơn',
    ]);
  });

  it('reads a text or a list section', () => {
    expect(frameLines(['1. A', 'B\nC'])).toEqual(['A', 'B', 'C']);
    expect(frameLines(undefined)).toEqual([]);
    expect(frameLines('')).toEqual([]);
  });
});

function purposeTask(fields: PlanFields, logText = 'x'): Task {
  return {
    id: 't1',
    title: 'Việc',
    due: null,
    st: 'active',
    note: '',
    checks: [],
    updatedAt: '2026-11-19T10:00:00.000Z',
    plan: {
      template: 'purpose',
      cycle: 1,
      phase: 'P',
      version: 1,
      session: 's',
      file: 'f.md',
      fields,
      pdca: { P: [], D: [], C: [], A: [] },
      logs: [{ id: 'l1', date: '2026-11-19', text: logText, by: null, changes: ['+ Do: x'] }],
      history: [],
      proposal: null,
      updating: false,
    },
  } as unknown as Task;
}

describe('planMarkdown', () => {
  it('writes a section with several ideas as a bullet list and one idea as a line', () => {
    const md = planMarkdown('G', purposeTask({ purpose: 'Một ý', criteria: 'Ý 1\nÝ 2' }));
    expect(md).toContain('## Mục đích (Why)\nMột ý\n');
    expect(md).toContain('## Tiêu chí thành công\n- Ý 1\n- Ý 2\n');
    expect(md).toContain(`## Ai được lợi\n${FRAME_EMPTY_TEXT}\n`);
  });

  it('keeps the further lines of a daily log inside its list item', () => {
    const md = planMarkdown('G', purposeTask({}, 'Dòng 1\nDòng 2'));
    expect(md).toContain('- **19/11** · Dòng 1\n  Dòng 2\n  - + Do: x');
  });
});
