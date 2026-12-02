import { css } from '../../lib/css';
import type { ReportTemplateView } from './grade-report.view';

const SECTION_LABEL =
  'font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #8A93A2';

/** "Template báo cáo" of the Grade roles popup (design/prototype/Settings.dc.html). Saved as it is typed. */
export function ReportTemplateBlock({ v }: { v: ReportTemplateView }) {
  return (
    <div
      style={css(
        'display: flex; flex-direction: column; gap: 10px; padding: 14px; border-radius: 8px; background: #0D0F13; border: 1px solid #262A33',
      )}
    >
      <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 10px')}>
        <span style={css(SECTION_LABEL)}>Template báo cáo</span>
        <span style={css(v.chipStyle)}>{v.chip}</span>
      </div>
      <p style={css('margin: 0; font-size: 12px; line-height: 1.5; color: #A0A8B6')}>
        Nút “Xuất báo cáo” ở Grade roles điền template này bằng dữ liệu kỳ hiện tại rồi lưu file .md vào thư
        mục xuất file{' '}
        <span
          style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF; overflow-wrap: anywhere")}
        >
          {v.folder}
        </span>{' '}
        · đổi thư mục ở Lưu trữ local.
      </p>
      <textarea
        value={v.text}
        onChange={(event) => v.onText(event.target.value)}
        aria-label="Template báo cáo"
        rows={8}
        placeholder="# Báo cáo grade roles · {ky}"
        style={css(
          "width: 100%; min-height: 160px; padding: 12px; border-radius: 8px; background: #12141A; border: 1px solid #2A2F3A; color: #E7E9EE; font-family: 'JetBrains Mono', monospace; font-size: 12px; line-height: 1.6; resize: vertical; box-sizing: border-box",
        )}
      />
      <div style={css('font-size: 11px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2')}>
        BIẾN DÙNG ĐƯỢC
      </div>
      <div
        style={css(
          'display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 4px 16px; font-size: 12px; color: #A0A8B6',
        )}
      >
        {v.vars.map((vr) => (
          <span key={vr.name}>
            <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>{vr.name}</span> ·{' '}
            {vr.desc}
          </span>
        ))}
      </div>
      {v.hasUnknown && (
        <div style={css('font-size: 12px; color: #F2B33D; line-height: 1.5')}>⚠ {v.unknown}</div>
      )}
      {v.isEmpty && (
        <div>
          <button
            type="button"
            onClick={v.useSample}
            style={css(
              'display: inline-flex; align-items: center; min-height: 40px; padding: 0 16px; border-radius: 8px; border: 1px solid #262A33; background: #12141A; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer',
            )}
          >
            Dùng template gợi ý
          </button>
        </div>
      )}
    </div>
  );
}
