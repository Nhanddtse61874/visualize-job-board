import { describe, expect, it, vi } from 'vitest';
import { buildReportTemplateView } from './grade-report.view';

const ops = () => ({ setText: vi.fn(), useSample: vi.fn() });

describe('report template view', () => {
  it('shows whether a template exists and where reports go', () => {
    const empty = buildReportTemplateView({ text: '', exportsPath: undefined }, ops());
    expect(empty).toMatchObject({
      chip: 'Chưa có template',
      isEmpty: true,
      folder: '~/dev-cockpit/exports/',
    });
    expect(empty.chipStyle).toContain('#F2B33D');
    const filled = buildReportTemplateView({ text: '# {ky}', exportsPath: 'D:/bao-cao' }, ops());
    expect(filled).toMatchObject({ chip: 'Đã có template', isEmpty: false, folder: 'D:/bao-cao/' });
    expect(filled.chipStyle).toContain('#5FD49C');
    expect(filled.vars.map((item) => item.name)).toContain('{bang_diem}');
    expect(filled.vars).toHaveLength(9);
  });

  it('warns about unknown variables', () => {
    const ok = buildReportTemplateView({ text: '{ky} {level}', exportsPath: undefined }, ops());
    expect(ok.hasUnknown).toBe(false);
    const bad = buildReportTemplateView({ text: '{ky} {abc} {abc} {x_y}', exportsPath: undefined }, ops());
    expect(bad.hasUnknown).toBe(true);
    expect(bad.unknown).toContain('{abc}, {x_y}');
  });

  it('offers the suggested template only when empty', () => {
    const o = ops();
    const empty = buildReportTemplateView({ text: '  ', exportsPath: undefined }, o);
    expect(empty.isEmpty).toBe(true);
    empty.useSample();
    expect(o.useSample).toHaveBeenCalledTimes(1);
    empty.onText('x');
    expect(o.setText).toHaveBeenCalledWith('x');
    expect(buildReportTemplateView({ text: 'x', exportsPath: undefined }, o).isEmpty).toBe(false);
  });
});
