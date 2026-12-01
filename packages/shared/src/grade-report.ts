/** Variables of the report template ("Template báo cáo" in the Grade roles settings), written `{name}`. */
export const GRADE_REPORT_VARS = [
  { name: 'ky', desc: 'mã kỳ, ví dụ FY2026_2nd' },
  { name: 'khoang_thoi_gian', desc: 'tháng bắt đầu – kết thúc của kỳ' },
  { name: 'ngay_xuat', desc: 'ngày xuất, dd/mm/yyyy' },
  { name: 'thanh_vien', desc: 'tên của bạn' },
  { name: 'track', desc: 'track của bạn' },
  { name: 'level', desc: 'level hiện tại' },
  { name: 'lan_danh_gia', desc: 'lần đánh giá gần nhất' },
  { name: 'bang_diem', desc: 'bảng điểm hiện tại, mục tiêu, yêu cầu đạt của mọi topic' },
  { name: 'chi_tiet', desc: 'từng yêu cầu: trạng thái, việc đã làm, evidence, note' },
] as const;

export type GradeReportVar = (typeof GRADE_REPORT_VARS)[number]['name'];

/** A new RegExp per use, so `lastIndex` is never shared. */
export const gradeReportVarPattern = (): RegExp => /\{([a-z_]+)\}/g;

export const GRADE_REPORT_SAMPLE = [
  '# Báo cáo grade roles · {ky}',
  '',
  '- Thành viên: {thanh_vien} · {track} · {level}',
  '- Kỳ: {khoang_thoi_gian}',
  '- Lần đánh giá: {lan_danh_gia}',
  '- Ngày xuất: {ngay_xuat}',
  '',
  '## Bảng điểm',
  '',
  '{bang_diem}',
  '',
  '## Chi tiết theo yêu cầu',
  '',
  '{chi_tiet}',
  '',
].join('\n');

/** Names in the template that are not variables, once each, in the order they appear. */
export function unknownReportVars(template: string): string[] {
  const known = new Set<string>(GRADE_REPORT_VARS.map((variable) => variable.name));
  const out: string[] = [];
  for (const match of template.matchAll(gradeReportVarPattern())) {
    const name = match[1] ?? '';
    if (!known.has(name) && !out.includes(name)) out.push(name);
  }
  return out;
}
