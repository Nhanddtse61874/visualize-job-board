import { GRADE_REPORT_VARS, unknownReportVars } from '@dev-cockpit/shared';
import { hexA } from '../../lib/design';

/** The "Template báo cáo" block of the Grade roles settings (design/prototype/Settings.dc.html). */

export interface ReportTemplateInput {
  /** The text shown in the box: what the user typed, or else the saved template. */
  text: string;
  /** Display path of the exports folder; the design's path until the storage has loaded. */
  exportsPath: string | undefined;
}

export interface ReportTemplateOps {
  setText(text: string): void;
  useSample(): void;
}

const DEFAULT_FOLDER = '~/dev-cockpit/exports/';

export function buildReportTemplateView(input: ReportTemplateInput, ops: ReportTemplateOps) {
  const has = input.text.trim() !== '';
  const color = has ? '#5FD49C' : '#F2B33D';
  const unknown = unknownReportVars(input.text).map((name) => `{${name}}`);
  const folder = input.exportsPath ?? DEFAULT_FOLDER;
  return {
    chip: has ? 'Đã có template' : 'Chưa có template',
    chipStyle: `font-size:11px;font-weight:700;padding:2px 9px;border-radius:999px;white-space:nowrap;color:${color};background:${hexA(color, 0.14)}`,
    folder: folder.endsWith('/') ? folder : `${folder}/`,
    text: input.text,
    onText: ops.setText,
    vars: GRADE_REPORT_VARS.map((variable) => ({ name: `{${variable.name}}`, desc: variable.desc })),
    hasUnknown: unknown.length > 0,
    unknown: `Biến không có trong danh sách, giữ nguyên chữ khi xuất: ${unknown.join(', ')}`,
    isEmpty: !has,
    useSample: ops.useSample,
  };
}

export type ReportTemplateView = ReturnType<typeof buildReportTemplateView>;
