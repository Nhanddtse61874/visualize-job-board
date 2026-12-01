import { Fragment } from 'react';
import { JumpNav, type JumpTarget } from '../../components/JumpNav';
import { PageMain } from '../../components/PageMain';
import { css } from '../../lib/css';
import { GradeDetailSection } from './GradeDetailSection';
import { GradeLinksSection } from './GradeLinksSection';
import { GradeScoreSection } from './GradeScoreSection';
import type { GradeView } from './grade.view';

/** Entries of "Đi tới mục"; some exist only for the user, some only for the other members. */
function jumpTargets(isMe: boolean): JumpTarget[] {
  return [
    { id: 'sec-members', label: 'Thành viên', color: '#C9CED8' },
    { id: 'sec-roles', label: 'Trung bình theo role', color: '#7FB2FF' },
    { id: 'score-title', label: 'Bảng điểm theo topic', color: '#7FB2FF' },
    ...(isMe
      ? [{ id: 'topic-title', label: 'Chi tiết topic', color: '#7FB2FF' }]
      : [{ id: 'oneonone-title', label: '1on1', color: '#F2B33D' }]),
    { id: 'sec-radar', label: 'Radar hiện tại vs mục tiêu', color: '#7FB2FF' },
    { id: 'sec-principle', label: 'Nguyên tắc chung', color: '#7FB2FF' },
    ...(isMe
      ? [
          { id: 'logs-title', label: 'Kho logs', color: '#C9CED8' },
          { id: 'link-title', label: 'Liên kết giữa các topic', color: '#C9CED8' },
        ]
      : []),
  ];
}

/** Markup of design/prototype/Grade.dc.html, generated with scripts/dc-to-jsx.mjs and wired to the view. */
export function GradeContent({ v }: { v: GradeView }) {
  return (
    <PageMain>
      {/* The design spaces the sections of this screen by 20px. */}
      <div style={css('min-width: 0; display: flex; flex-direction: column; gap: 20px')}>
        <header
          style={css(
            'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px',
          )}
        >
          <div>
            <h1 style={css('margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.02em')}>
              Grade roles
            </h1>
            <p style={css('margin: 6px 0 0; font-size: 14px; color: #A0A8B6')}>
              Kỳ{' '}
              <span style={css("font-family: 'JetBrains Mono', monospace; color: #E7E9EE")}>
                {v.periodName}
              </span>
              {v.periodLine}
            </p>
          </div>
          <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 10px')}>
            <span style={css(v.runChip.style)}>
              <span style={css(v.runChip.dot)}></span>
              {v.runChip.label}
            </span>
            {v.isMe && (
              <>
                <button type="button" onClick={v.runEval} style={css(v.runBtnStyle)}>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"></path>
                  </svg>
                  {v.runLabel}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={v.exportReport}
              style={css(
                'height: 44px; padding: 0 14px; border-radius: 12px; background: #161920; border: 1px solid #262A33; color: #A0A8B6; font: inherit; font-size: 13px; cursor: pointer',
              )}
            >
              {v.exportLabel}
            </button>
            {v.hasExportNote && <span style={css(v.exportNoteStyle)}>{v.exportNote}</span>}
          </div>
        </header>
        <section
          id="sec-members"
          aria-label="Thành viên"
          style={css(
            'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
          )}
        >
          <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 8px')}>
            {v.members.map((m, i0) => (
              <Fragment key={i0}>
                <button type="button" onClick={m.pick} aria-pressed={m.pressed} style={css(m.style)}>
                  <span style={css(m.avatarStyle)}>{m.initial}</span>
                  <span style={css('text-align: left')}>
                    <span style={css('display: block; font-size: 13px; font-weight: 600')}>{m.name}</span>
                    <span style={css('display: block; font-size: 11px; color: #8A93A2; margin-top: 1px')}>
                      {m.meta}
                    </span>
                  </span>
                </button>
              </Fragment>
            ))}
            <button
              type="button"
              onClick={v.toggleAddMember}
              style={css(
                'height: 48px; padding: 0 14px; border-radius: 12px; background: transparent; border: 1px dashed #4A5160; color: #C9CED8; font: inherit; font-size: 13px; cursor: pointer',
              )}
            >
              + Thêm member
            </button>
          </div>
          {v.showAddMember && (
            <>
              <div
                style={css(
                  'display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; padding: 12px; border-radius: 12px; background: #0D0F13; border: 1px solid #3A4A66',
                )}
              >
                <label
                  style={css(
                    'display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: #A0A8B6; flex: 1 1 200px',
                  )}
                >
                  Tên member
                  <input
                    type="text"
                    value={v.newName}
                    onChange={(event) => v.onNewName(event.target.value)}
                    placeholder="VD: Thu Trang"
                    style={css(
                      'height: 40px; padding: 0 12px; border-radius: 10px; background: #12141A; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 14px; box-sizing: border-box',
                    )}
                  />
                </label>
                <label
                  style={css(
                    'display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: #A0A8B6',
                  )}
                >
                  Track
                  <select
                    value={v.newTrack}
                    onChange={(event) => v.onNewTrack(event.target.value)}
                    style={css(
                      'height: 40px; padding: 0 10px; border-radius: 10px; background: #12141A; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px',
                    )}
                  >
                    {v.tracks.map((track) => (
                      <option key={track} value={track}>
                        {track}
                      </option>
                    ))}
                  </select>
                </label>
                <label
                  style={css(
                    'display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: #A0A8B6',
                  )}
                >
                  Level hiện tại
                  <select
                    value={v.newLevel}
                    onChange={(event) => v.onNewLevel(event.target.value)}
                    style={css(
                      'height: 40px; padding: 0 10px; border-radius: 10px; background: #12141A; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px',
                    )}
                  >
                    {v.levels.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={v.addMember}
                  style={css(
                    'height: 40px; padding: 0 16px; border-radius: 10px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer',
                  )}
                >
                  Tạo member
                </button>
              </div>
            </>
          )}
          <div
            style={css(
              'display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding-top: 10px; border-top: 1px solid #232731',
            )}
          >
            <label
              style={css('display: flex; align-items: center; gap: 6px; font-size: 12px; color: #8A93A2')}
            >
              Track
              <select
                value={v.memberTrack}
                onChange={(event) => v.onMemberTrack(event.target.value)}
                aria-label={v.memberTrackAria}
                style={css(
                  'height: 30px; padding: 0 8px; border-radius: 8px; background: #12141A; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 12px',
                )}
              >
                {v.trackOptions.map((op) => (
                  <option key={op.value} value={op.value} disabled={op.disabled}>
                    {op.label}
                  </option>
                ))}
              </select>
            </label>
            <label
              style={css(
                'display: flex; align-items: center; gap: 6px; font-size: 12px; color: #8A93A2; margin-right: 8px',
              )}
            >
              Level hiện tại
              <select
                value={v.memberLevel}
                onChange={(event) => v.onMemberLevel(event.target.value)}
                aria-label={v.memberLevelAria}
                style={css(
                  'height: 30px; padding: 0 8px; border-radius: 8px; background: #12141A; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 12px',
                )}
              >
                {v.levelOptions.map((op) => (
                  <option key={op.value} value={op.value} disabled={op.disabled}>
                    {op.label}
                  </option>
                ))}
              </select>
            </label>
            <span style={css('font-size: 12px; color: #8A93A2')}>Đánh giá kiểu</span>
            <span style={css(v.modeChip.style)}>{v.modeChip.label}</span>
            <span style={css('font-size: 12px; color: #8A93A2; margin-left: 8px')}>Level cần đánh giá</span>
            {v.windowChips.map((w, i1) => (
              <Fragment key={i1}>
                <button type="button" onClick={w.toggle} aria-pressed={w.pressed} style={css(w.style)}>
                  {w.label}
                </button>
              </Fragment>
            ))}
          </div>
        </section>
        <div style={css('display: flex; flex-direction: column')}>
          <div
            role="tablist"
            aria-label="Mục grade roles"
            style={css('display: flex; flex-wrap: wrap; gap: 6px; position: relative; z-index: 1')}
          >
            {v.tabs.map((tb, i2) => (
              <Fragment key={i2}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tb.selected}
                  onClick={tb.pick}
                  style={css(tb.style)}
                >
                  <span style={css(tb.dotStyle)}></span>
                  <span style={css('font-size: 15px; font-weight: 700')}>{tb.name}</span>
                  <span style={css('font-size: 12px; color: #8A93A2')}>{tb.count}</span>
                </button>
              </Fragment>
            ))}
          </div>
          <div role="tabpanel" aria-label={v.tabName} style={css(v.tabFrame.bodyStyle)}>
            <div style={css(v.tabFrame.bandStyle)}>
              <span style={css(v.tabFrame.dotStyle)}></span>
              <span>
                Đang xem tab <strong style={css(v.tabFrame.nameStyle)}>{v.tabName}</strong> · mọi phần trong
                khung viền này đổi theo tab: trung bình theo role, bảng điểm, chi tiết topic, radar, nguyên
                tắc chung
              </span>
            </div>
            <GradeScoreSection v={v} />
            <GradeDetailSection v={v} />
            <div style={css(v.tabFrame.endStyle)}>
              <span style={css(`flex: 1; height: 1px; background: ${v.tabFrame.lineColor}`)}></span>
              <span>Hết phạm vi tab {v.tabName} · phần bên dưới dùng chung cho cả 2 mục</span>
              <span style={css(`flex: 1; height: 1px; background: ${v.tabFrame.lineColor}`)}></span>
            </div>
          </div>
        </div>
        {v.isMe && (
          <>
            <section
              aria-labelledby="logs-title"
              style={css(
                'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 16px; display: flex; flex-direction: column; gap: 12px',
              )}
            >
              <div>
                <h2
                  id="logs-title"
                  style={css(
                    'margin: 0; font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 10px; flex-wrap: wrap',
                  )}
                >
                  Kho logs · evidence{' '}
                  <span
                    style={css(
                      'font-size: 11px; font-weight: 700; padding: 2px 9px; border-radius: 999px; color: #C9CED8; background: #262B36',
                    )}
                  >
                    Chung cho cả 2 mục
                  </span>
                </h2>
                <div style={css('font-size: 11px; color: #8A93A2; margin-top: 3px')}>
                  Ý chính + log đầy đủ ·{' '}
                  <span style={css("font-family: 'JetBrains Mono', monospace; color: #C9CED8")}>
                    &lt;loại&gt;_&lt;mô tả&gt;_yyyymmdd.md
                  </span>
                </div>
              </div>
              {v.hasInbox && (
                <>
                  <div
                    style={css(
                      'display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px; border-radius: 10px; background: rgba(242,179,61,0.08); border: 1px solid rgba(242,179,61,0.4)',
                    )}
                  >
                    <span style={css('flex: 1; min-width: 160px; font-size: 12px; color: #F2D08A')}>
                      Inbox · {v.inboxCount} file chưa phân loại
                    </span>
                    <button
                      type="button"
                      onClick={v.classify}
                      style={css(
                        'height: 30px; padding: 0 10px; border-radius: 8px; background: #F2B33D; border: 0; color: #0B0D11; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer',
                      )}
                    >
                      {v.classifyLabel}
                    </button>
                  </div>
                </>
              )}
              <div style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
                {v.folders.map((fd, i28) => (
                  <Fragment key={i28}>
                    <span style={css(fd.style)}>
                      {fd.name}/ <span style={css('color: #8A93A2')}>{fd.count}</span>
                    </span>
                  </Fragment>
                ))}
              </div>
            </section>
          </>
        )}
        {v.isMe && <GradeLinksSection v={v} />}
      </div>
      <JumpNav targets={jumpTargets(v.isMe)} />
    </PageMain>
  );
}
