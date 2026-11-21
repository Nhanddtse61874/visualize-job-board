import { Fragment } from 'react';
import { css } from '../../lib/css';
import type { GradeView } from './grade.view';

/** "Trung bình theo role" and the score table of the selected tab. */
export function GradeScoreSection({ v }: { v: GradeView }) {
  return (
    <>
      <section
        id="sec-roles"
        aria-label="Trung bình theo role"
        style={css('display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px')}
      >
        {v.roleAvgs.map((ra, i3) => (
          <Fragment key={i3}>
            <div style={css(ra.cardStyle)}>
              <div
                style={css('display: flex; align-items: center; justify-content: space-between; gap: 8px')}
              >
                <span style={css(ra.chipStyle)}>{ra.level}</span>
                <span style={css('font-size: 11px; color: #8A93A2')}>{ra.rel}</span>
              </div>
              {ra.applies && (
                <>
                  <div style={css('display: flex; align-items: flex-end; gap: 14px; margin-top: 10px')}>
                    <div>
                      <div style={css('font-size: 11px; color: #8A93A2')}>TB hiện tại</div>
                      <div
                        style={css(
                          "font-size: 28px; font-weight: 700; font-family: 'JetBrains Mono', monospace; color: #9CC2FF; line-height: 1.1",
                        )}
                      >
                        {ra.cur}
                      </div>
                    </div>
                    <div>
                      <div style={css('font-size: 11px; color: #8A93A2')}>TB mục tiêu</div>
                      <div
                        style={css(
                          "font-size: 20px; font-weight: 700; font-family: 'JetBrains Mono', monospace; color: #5FD49C; line-height: 1.3",
                        )}
                      >
                        {ra.target}
                      </div>
                    </div>
                    <span style={css(ra.gapStyle)}>{ra.gap}</span>
                  </div>
                  <div style={css('font-size: 11px; color: #8A93A2; margin-top: 6px')}>{ra.n}</div>
                </>
              )}
              {ra.notApplies && (
                <>
                  <div style={css('font-size: 12px; color: #6B7385; margin-top: 12px; line-height: 1.5')}>
                    Không có trong tiêu chí {v.tabName}
                  </div>
                </>
              )}
            </div>
          </Fragment>
        ))}
        {v.kpis.map((k, i4) => (
          <Fragment key={i4}>
            <div
              style={css(
                'background: linear-gradient(180deg, #1A1E27 0%, #15181F 100%); border: 1px solid #262A33; border-radius: 14px; padding: 14px 16px; display: flex; flex-direction: column; gap: 4px; box-shadow: 0 16px 36px -28px rgba(0,0,0,0.9)',
              )}
            >
              <div style={css('font-size: 12px; color: #A0A8B6')}>{k.label}</div>
              <div style={css(k.valueStyle)}>{k.value}</div>
              <div style={css('font-size: 11px; color: #8A93A2')}>{k.sub}</div>
            </div>
          </Fragment>
        ))}
      </section>
      <section
        aria-labelledby="score-title"
        style={css('background: #12141A; border: 1px solid #262A33; border-radius: 14px; overflow: hidden')}
      >
        <div
          style={css(
            'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 18px',
          )}
        >
          <div>
            <h2 id="score-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
              Điểm theo topic · {v.tabName} · {v.topicCount} topic
            </h2>
            <div style={css('font-size: 12px; color: #8A93A2; margin-top: 3px')}>{v.scoreHint}</div>
          </div>
          {v.hasProposals && (
            <>
              <button
                type="button"
                onClick={v.acceptAll}
                style={css(
                  'height: 34px; padding: 0 12px; border-radius: 9px; background: #B3A6FF; border: 0; color: #0B0D11; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer',
                )}
              >
                Chấp nhận tất cả đề xuất ({v.proposalCount})
              </button>
            </>
          )}
        </div>
        <div style={css('overflow-x: auto; border-top: 1px solid #232731')}>
          <div style={css(v.gridMinStyle)}>
            <div style={css(v.rowStyleHead)}>
              <span style={css(v.labelHeadStyle)}>Topic</span>
              {v.cols.map((c, i5) => (
                <Fragment key={i5}>
                  <button
                    type="button"
                    onClick={c.pick}
                    aria-pressed={c.pressed}
                    title={c.desc}
                    style={css(c.headStyle)}
                  >
                    <span
                      style={css(
                        "display: block; font-size: 10px; font-weight: 700; font-family: 'JetBrains Mono', monospace; color: #8A93A2",
                      )}
                    >
                      #{c.idx}
                    </span>
                    <span
                      style={css(
                        'display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 12px; font-weight: 700; line-height: 1.3; margin-top: 2px',
                      )}
                    >
                      {c.name}
                    </span>
                  </button>
                </Fragment>
              ))}
            </div>
            <div style={css(v.rowStyle)}>
              <span style={css(v.labelStyle)}>Điểm hiện tại</span>
              {v.cols.map((c, i6) => (
                <Fragment key={i6}>
                  <div style={css(c.cellStyle)}>
                    <button type="button" onClick={c.cycle} aria-label={c.curAria} style={css(c.badgeStyle)}>
                      <span style={css(c.numStyle)}>{c.curNum}</span>
                      {c.hasProp && (
                        <>
                          <span
                            style={css(
                              'position: absolute; top: -4px; right: -4px; width: 11px; height: 11px; border-radius: 50%; background: #B3A6FF; border: 2px solid #12141A; animation: dcpulsep 1.6s ease-out infinite',
                            )}
                          ></span>
                        </>
                      )}
                    </button>
                  </div>
                </Fragment>
              ))}
            </div>
            <div style={css(v.rowStyle)}>
              <span style={css(v.labelStyle)}>Mục tiêu</span>
              {v.cols.map((c, i7) => (
                <Fragment key={i7}>
                  <div style={css(c.cellStyle)}>
                    <select
                      value={c.target}
                      onChange={(event) => c.onTarget(event.target.value)}
                      aria-label={c.targetAria}
                      style={css(
                        'height: 32px; width: 60px; padding: 0 4px; border-radius: 8px; background: #0D0F13; border: 1px solid #2F4A3A; color: #5FD49C; font: inherit; font-size: 13px; font-weight: 600',
                      )}
                    >
                      <option value="">—</option>
                      <option value="1">1</option>
                      <option value="2">2</option>
                      <option value="3">3</option>
                      <option value="4">4</option>
                      <option value="5">5</option>
                    </select>
                  </div>
                </Fragment>
              ))}
            </div>
            <div style={css(v.rowStyle)}>
              <span style={css(v.labelStyle)}>Chênh lệch</span>
              {v.cols.map((c, i8) => (
                <Fragment key={i8}>
                  <div style={css(c.cellStyle)}>
                    <span style={css(c.gapStyle)}>{c.gap}</span>
                  </div>
                </Fragment>
              ))}
            </div>
            <div style={css(v.rowStyle)}>
              <span style={css(v.labelStyle)}>Role áp dụng</span>
              {v.cols.map((c, i9) => (
                <Fragment key={i9}>
                  <div style={css(c.cellStyle)}>
                    <span style={css('display: flex; flex-wrap: wrap; gap: 3px')}>
                      {c.roles.map((rl, i10) => (
                        <Fragment key={i10}>
                          <span
                            style={css(
                              "font-size: 10px; font-weight: 700; font-family: 'JetBrains Mono', monospace; padding: 2px 5px; border-radius: 5px; color: #C9CED8; background: #1E222C; border: 1px solid #2F3542",
                            )}
                          >
                            {rl}
                          </span>
                        </Fragment>
                      ))}
                    </span>
                  </div>
                </Fragment>
              ))}
            </div>
            {v.isMe && (
              <>
                <div style={css(v.rowStyle)}>
                  <span style={css(v.labelStyle)}>Yêu cầu đạt</span>
                  {v.cols.map((c, i11) => (
                    <Fragment key={i11}>
                      <div style={css(c.cellStyle)}>
                        <span style={css(c.metStyle)}>{c.metText}</span>
                      </div>
                    </Fragment>
                  ))}
                </div>
                <div style={css(v.rowStyleLast)}>
                  <span style={css(v.labelStyle)}>Agent đề xuất</span>
                  {v.cols.map((c, i12) => (
                    <Fragment key={i12}>
                      <div style={css(c.cellStyle)}>
                        {c.hasProp && (
                          <>
                            <span style={css('display: inline-flex; align-items: center; gap: 3px')}>
                              <span
                                style={css(
                                  'font-size: 11px; font-weight: 700; padding: 3px 7px; border-radius: 999px; color: #C9B8FF; background: rgba(155,140,255,0.16)',
                                )}
                              >
                                →{c.propScore}
                              </span>
                              <button
                                type="button"
                                onClick={c.accept}
                                aria-label={c.acceptAria}
                                style={css(
                                  'width: 26px; height: 26px; border-radius: 7px; background: #B3A6FF; border: 0; color: #0B0D11; font: inherit; font-size: 11px; font-weight: 700; cursor: pointer',
                                )}
                              >
                                ✓
                              </button>
                              <button
                                type="button"
                                onClick={c.dismiss}
                                aria-label="Bỏ đề xuất"
                                style={css(
                                  'width: 26px; height: 26px; border-radius: 7px; background: transparent; border: 1px solid #343A47; color: #A0A8B6; font: inherit; font-size: 11px; cursor: pointer',
                                )}
                              >
                                ×
                              </button>
                            </span>
                          </>
                        )}
                        {c.noProp && (
                          <>
                            <span style={css('font-size: 12px; color: #6B7385')}>—</span>
                          </>
                        )}
                      </div>
                    </Fragment>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
