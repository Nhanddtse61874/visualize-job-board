import { css } from '../../lib/css';
import type { CriteriaEditorView } from './grade-criteria.view';

const SECTION_LABEL =
  'font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #8A93A2';
const SMALL_LABEL = 'font-size: 11px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2';
const FIELD = 'display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: #A0A8B6';
const INPUT =
  'padding: 0 10px; border-radius: 8px; background: #12141A; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; box-sizing: border-box';
const DASHED =
  'padding: 0 10px; border-radius: 8px; background: transparent; border: 1px dashed #4A5160; color: #C9CED8; font: inherit; font-size: 12px; cursor: pointer';
const GHOST_X =
  'width: 24px; height: 24px; border-radius: 6px; border: 0; background: transparent; color: #A0A8B6; font: inherit; font-size: 13px; cursor: pointer';

/**
 * "Bộ tiêu chí" of the Grade roles popup (design/prototype/Settings.dc.html): levels, tracks, the two
 * tabs with their principle, topics and the requirements per level. Edits stay in a draft until saved.
 */
export function GradeCriteriaEditor({ v }: { v: CriteriaEditorView }) {
  return (
    <div
      style={css(
        'display: flex; flex-direction: column; gap: 12px; padding: 14px; border-radius: 8px; background: #0D0F13; border: 1px solid #262A33',
      )}
    >
      <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 10px')}>
        <span style={css(SECTION_LABEL)}>Bộ tiêu chí</span>
        {v.isSample && (
          <span
            style={css(
              'font-size: 11px; font-weight: 700; padding: 2px 9px; border-radius: 999px; white-space: nowrap; color: #F2B33D; background: rgba(242,179,61,0.14)',
            )}
          >
            Đang dùng nội dung mẫu
          </span>
        )}
      </div>
      <p style={css('margin: 0; font-size: 12px; line-height: 1.5; color: #A0A8B6')}>
        Sửa ngay tại đây để thay nội dung mẫu bằng tiêu chí thật của công ty. Đổi tên bậc, track, topic hay
        sửa câu chữ của yêu cầu vẫn giữ điểm, note và kết quả đã có. Supervisor dùng bộ tiêu chí mới từ lần
        đánh giá sau.
      </p>

      <div style={css('display: flex; flex-direction: column; gap: 6px')}>
        <span style={css(SMALL_LABEL)}>BẬC · TỪ THẤP LÊN CAO</span>
        <div
          style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 6px')}
          aria-label="Các bậc trong bộ tiêu chí"
        >
          {v.levels.map((lv) => (
            <span
              key={lv.rid}
              style={css(
                'display: inline-flex; align-items: center; gap: 2px; padding: 2px 2px 2px 4px; border-radius: 8px; background: rgba(232,155,216,0.12); border: 1px solid rgba(232,155,216,0.35)',
              )}
            >
              <input
                type="text"
                value={lv.name}
                onChange={(event) => lv.onName(event.target.value)}
                aria-label={lv.aria}
                style={css(
                  "width: 64px; height: 28px; padding: 0 6px; border: 0; border-radius: 6px; background: transparent; color: #E89BD8; font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 700",
                )}
              />
              <button type="button" onClick={lv.lower} aria-label={lv.lowerAria} style={css(lv.lowerStyle)}>
                ‹
              </button>
              <button
                type="button"
                onClick={lv.higher}
                aria-label={lv.higherAria}
                style={css(lv.higherStyle)}
              >
                ›
              </button>
              <button type="button" onClick={lv.remove} aria-label={lv.removeAria} style={css(GHOST_X)}>
                ×
              </button>
            </span>
          ))}
          <button type="button" onClick={v.addLevel} style={css(`height: 34px; ${DASHED}`)}>
            + Thêm bậc
          </button>
        </div>
      </div>

      <div style={css('display: flex; flex-direction: column; gap: 6px')}>
        <span style={css(SMALL_LABEL)}>TRACK</span>
        <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 6px')}>
          {v.tracks.map((tk) => (
            <span
              key={tk.rid}
              style={css(
                'display: inline-flex; align-items: center; gap: 2px; padding: 2px 2px 2px 4px; border-radius: 8px; background: #12141A; border: 1px solid #2A2F3A',
              )}
            >
              <input
                type="text"
                value={tk.name}
                onChange={(event) => tk.onName(event.target.value)}
                aria-label={tk.aria}
                style={css(
                  'width: 80px; height: 28px; padding: 0 6px; border: 0; border-radius: 6px; background: transparent; color: #E7E9EE; font: inherit; font-size: 12px; font-weight: 600',
                )}
              />
              <button type="button" onClick={tk.remove} aria-label={tk.removeAria} style={css(GHOST_X)}>
                ×
              </button>
            </span>
          ))}
          <button type="button" onClick={v.addTrack} style={css(`height: 34px; ${DASHED}`)}>
            + Thêm track
          </button>
        </div>
      </div>

      <div role="tablist" aria-label="Mục của bộ tiêu chí" style={css('display: flex; gap: 6px')}>
        {v.tabs.map((ct) => (
          <button
            key={ct.id}
            type="button"
            role="tab"
            aria-selected={ct.selected === 'true'}
            onClick={ct.pick}
            style={css(ct.style)}
          >
            {ct.label}
          </button>
        ))}
      </div>
      <label style={css(FIELD)}>
        Tên mục
        <input
          type="text"
          value={v.tabName}
          onChange={(event) => v.onTabName(event.target.value)}
          style={css(`height: 36px; ${INPUT}`)}
        />
      </label>
      <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 6px')}>
        <span style={css('font-size: 12px; color: #A0A8B6; margin-right: 4px')}>
          Bậc có tiêu chí ở mục này
        </span>
        {v.tabLevels.map((tl) => (
          <button
            key={tl.rid}
            type="button"
            onClick={tl.toggle}
            aria-pressed={tl.pressed === 'true'}
            style={css(tl.style)}
          >
            {tl.label}
          </button>
        ))}
      </div>
      <label style={css(FIELD)}>
        Nguyên tắc chung
        <textarea
          value={v.principle}
          onChange={(event) => v.onPrinciple(event.target.value)}
          rows={3}
          style={css(
            'width: 100%; min-height: 72px; padding: 10px; border-radius: 8px; background: #12141A; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; line-height: 1.5; resize: vertical; box-sizing: border-box',
          )}
        />
      </label>

      <div style={css('display: flex; align-items: center; justify-content: space-between; gap: 10px')}>
        <span style={css(SMALL_LABEL)}>{v.topicTitle}</span>
        <button type="button" onClick={v.addTopic} style={css(`height: 30px; ${DASHED}`)}>
          + Thêm topic
        </button>
      </div>
      <div style={css('border: 1px solid #262A33; border-radius: 10px; overflow: hidden')}>
        {v.topics.map((tp) => (
          <div key={tp.rid} style={css(tp.rowStyle)}>
            <div style={css('display: flex; align-items: center; gap: 10px; padding: 8px 12px')}>
              <span
                style={css(
                  "font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 700; color: #8A93A2",
                )}
              >
                #{tp.idx}
              </span>
              <span style={css('flex: 1; min-width: 0; font-size: 13px; font-weight: 600')}>{tp.name}</span>
              <span style={css('font-size: 11px; color: #8A93A2')}>{tp.count}</span>
              <button
                type="button"
                onClick={tp.toggle}
                aria-expanded={tp.expanded === 'true'}
                aria-label={tp.toggleAria}
                style={css(
                  'height: 28px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; cursor: pointer',
                )}
              >
                {tp.toggleLabel}
              </button>
            </div>
            {tp.expanded === 'true' && (
              <div style={css('display: flex; flex-direction: column; gap: 10px; padding: 4px 12px 12px')}>
                <label style={css(FIELD)}>
                  Tên topic
                  <input
                    type="text"
                    value={tp.name}
                    onChange={(event) => tp.onName(event.target.value)}
                    style={css(`height: 34px; ${INPUT}`)}
                  />
                </label>
                <label style={css(FIELD)}>
                  Mô tả
                  <input
                    type="text"
                    value={tp.desc}
                    onChange={(event) => tp.onDesc(event.target.value)}
                    style={css(`height: 34px; ${INPUT}`)}
                  />
                </label>
                {tp.reqs.map((rqe) => (
                  <div key={rqe.rid} style={css('display: flex; flex-direction: column; gap: 6px')}>
                    <span style={css('font-size: 12px; color: #A0A8B6')}>{rqe.label}</span>
                    {rqe.items.map((ri) => (
                      <div key={ri.rid} style={css('display: flex; align-items: flex-start; gap: 4px')}>
                        <textarea
                          value={ri.text}
                          onChange={(event) => ri.onText(event.target.value)}
                          aria-label={ri.aria}
                          rows={2}
                          style={css(
                            'flex: 1; min-width: 0; min-height: 52px; padding: 8px 10px; border-radius: 8px; background: #12141A; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 12px; line-height: 1.5; resize: vertical; box-sizing: border-box',
                          )}
                        />
                        <button type="button" onClick={ri.up} aria-label={ri.upAria} style={css(ri.upStyle)}>
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={ri.down}
                          aria-label={ri.downAria}
                          style={css(ri.downStyle)}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={ri.remove}
                          aria-label={ri.removeAria}
                          style={css(
                            'width: 28px; height: 28px; border-radius: 6px; border: 0; background: transparent; color: #A0A8B6; font: inherit; font-size: 14px; cursor: pointer',
                          )}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={rqe.add}
                      aria-label={rqe.addAria}
                      style={css(`align-self: flex-start; height: 28px; ${DASHED}`)}
                    >
                      + Thêm yêu cầu
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={tp.remove}
                  style={css(
                    'align-self: flex-start; height: 30px; padding: 0 10px; border-radius: 8px; background: transparent; border: 1px solid rgba(255,143,143,0.45); color: #FF8F8F; font: inherit; font-size: 12px; cursor: pointer',
                  )}
                >
                  Xoá topic
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {v.hasProblem && (
        <div role="alert" style={css('font-size: 12px; color: #F2B33D; line-height: 1.5')}>
          ⚠ {v.problem}
        </div>
      )}
      {v.hasReload && (
        <div>
          <button
            type="button"
            onClick={v.reload}
            style={css(
              'height: 30px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; cursor: pointer',
            )}
          >
            Tải lại bộ tiêu chí
          </button>
        </div>
      )}
      {v.hasLoss && <div style={css('font-size: 12px; color: #F2B33D; line-height: 1.5')}>⚠ {v.loss}</div>}
      <div
        style={css(
          'display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px',
        )}
      >
        <span style={css('flex: 1; font-size: 12px; color: #A0A8B6')}>{v.status}</span>
        <button
          type="button"
          onClick={v.reset}
          style={css(
            'height: 34px; padding: 0 12px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; cursor: pointer',
          )}
        >
          Huỷ thay đổi
        </button>
        <button
          type="button"
          onClick={v.save}
          aria-disabled={v.saveDisabled === 'true'}
          style={css(v.saveStyle)}
        >
          Lưu bộ tiêu chí
        </button>
      </div>
    </div>
  );
}
