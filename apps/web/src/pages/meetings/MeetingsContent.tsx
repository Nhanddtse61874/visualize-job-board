import { Fragment } from 'react';
import { JumpNav, type JumpTarget } from '../../components/JumpNav';
import { PageMain } from '../../components/PageMain';
import { PagerButtons } from '../../components/Pager';
import { SortSelect } from '../../components/SortSelect';
import { Tabs } from '../../components/Tabs';
import { css } from '../../lib/css';
import type { MeetingsView } from './meetings.view';

/** Ids, labels and dot colours of the "ĐI TỚI MỤC" block of the prototype. */
const JUMP_TARGETS: JumpTarget[] = [
  { id: 'sec-kpi', label: 'Thống kê', color: '#C9CED8' },
  { id: 'week-title', label: 'Lịch tuần', color: '#B3A6FF' },
  { id: 'list-title', label: 'Danh sách cuộc họp', color: '#F2B33D' },
  { id: 'detail-title', label: 'Chi tiết cuộc họp', color: '#5FD49C' },
];

/** Markup of design/prototype/Meetings.dc.html, generated with scripts/dc-to-jsx.mjs and wired to the view. */
export function MeetingsContent({ v }: { v: MeetingsView }) {
  const sel = v.sel;
  return (
    <PageMain>
      <div style={css('display: flex; flex-direction: column; gap: 20px')}>
        <header
          style={css(
            'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px',
          )}
        >
          <div>
            <h1 style={css('margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.02em')}>
              Lịch họp
            </h1>
            <p style={css('margin: 6px 0 0; font-size: 14px; color: #A0A8B6')}>
              Kỳ{' '}
              <span style={css("font-family: 'JetBrains Mono', monospace; color: #E7E9EE")}>
                {v.periodId}
              </span>{' '}
              · {v.periodLabel} · đồng bộ từ Teams · họp bạn tạo: lấy transcript tự động · họp người khác tạo:
              bạn tải transcript tay
            </p>
          </div>
          <button type="button" onClick={v.fetchAll} style={css(v.fetchAllStyle)}>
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
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5 M12 15V3"></path>
            </svg>
            {v.fetchAllLabel}
          </button>
        </header>
        {v.hasFailed && (
          <>
            <div
              role="alert"
              style={css(
                'display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 12px; background: rgba(255,143,143,0.08); border: 1px solid rgba(255,143,143,0.45)',
              )}
            >
              <span
                style={css(
                  'width: 10px; height: 10px; border-radius: 50%; background: #FF8F8F; animation: dcpulser 1.6s ease-out infinite',
                )}
              ></span>
              <span style={css('flex: 1; min-width: 240px; font-size: 13px; color: #FFC2C2')}>
                <strong>{v.failedCount} cuộc họp không lấy được transcript.</strong> Bạn tải file transcript
                tay giúp mình, mình sẽ làm tiếp các bước còn lại.
              </span>
              <button
                type="button"
                onClick={v.showFailed}
                style={css(
                  'height: 34px; padding: 0 12px; border-radius: 8px; background: #FF8F8F; border: 0; color: #0B0D11; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer',
                )}
              >
                Xem cuộc họp cần tải tay
              </button>
            </div>
          </>
        )}
        <section
          id="sec-kpi"
          aria-label="Thống kê"
          style={css('display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px')}
        >
          {v.kpis.map((k, i0) => (
            <Fragment key={i0}>
              <div
                style={css(
                  'background: linear-gradient(180deg, #1A1E27 0%, #15181F 100%); border: 1px solid #262A33; border-radius: 14px; padding: 14px 16px; display: flex; flex-direction: column; gap: 4px; box-shadow: 0 16px 36px -28px rgba(0,0,0,0.9)',
                )}
              >
                <div
                  style={css('display: flex; align-items: center; gap: 8px; font-size: 12px; color: #A0A8B6')}
                >
                  <span style={css(k.dotStyle)}></span>
                  {k.label}
                </div>
                <div
                  style={css("font-size: 26px; font-weight: 700; font-family: 'JetBrains Mono', monospace")}
                >
                  {k.value}
                </div>
                <div style={css('font-size: 11px; color: #8A93A2')}>{k.sub}</div>
              </div>
            </Fragment>
          ))}
        </section>
        <section
          aria-labelledby="week-title"
          style={css('background: #12141A; border: 1px solid #262A33; border-radius: 14px; overflow: hidden')}
        >
          <div
            style={css(
              'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px',
            )}
          >
            <div style={css('display: flex; align-items: center; gap: 10px')}>
              <button
                type="button"
                onClick={v.prevWeek}
                aria-label="Tuần trước"
                style={css(
                  'width: 34px; height: 34px; border-radius: 9px; background: #161920; border: 1px solid #2A2F3A; color: #C9CED8; font: inherit; cursor: pointer',
                )}
              >
                ‹
              </button>
              <h2 id="week-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                Tuần {v.weekLabel}
              </h2>
              <button
                type="button"
                onClick={v.nextWeek}
                aria-label="Tuần sau"
                style={css(
                  'width: 34px; height: 34px; border-radius: 9px; background: #161920; border: 1px solid #2A2F3A; color: #C9CED8; font: inherit; cursor: pointer',
                )}
              >
                ›
              </button>
            </div>
            <div style={css('display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; color: #A0A8B6')}>
              {v.legend.map((lg, i1) => (
                <Fragment key={i1}>
                  <span style={css('display: flex; align-items: center; gap: 6px')}>
                    <span style={css(lg.dotStyle)}></span>
                    {lg.label}
                  </span>
                </Fragment>
              ))}
            </div>
          </div>
          <div style={css('overflow-x: auto; border-top: 1px solid #232731')}>
            <div
              style={css(
                'min-width: 820px; display: grid; grid-template-columns: 56px repeat(5, minmax(150px, 1fr))',
              )}
            >
              <div style={css('border-bottom: 1px solid #232731')}></div>
              {v.days.map((d, i2) => (
                <Fragment key={i2}>
                  <div style={css(d.headStyle)}>
                    <span style={css('font-size: 12px; color: #8A93A2')}>{d.dow}</span>{' '}
                    <span
                      style={css(
                        "font-size: 14px; font-weight: 700; font-family: 'JetBrains Mono', monospace",
                      )}
                    >
                      {d.date}
                    </span>
                  </div>
                </Fragment>
              ))}
              <div style={css('position: relative; height: 480px')}>
                {v.hours.map((h, i3) => (
                  <Fragment key={i3}>
                    <span style={css(h.style)}>{h.label}</span>
                  </Fragment>
                ))}
              </div>
              {v.days.map((d, i4) => (
                <Fragment key={i4}>
                  <div style={css(d.colStyle)}>
                    {d.blocks.map((b, i5) => (
                      <Fragment key={i5}>
                        <button
                          type="button"
                          onClick={b.pick}
                          aria-pressed={b.pressed}
                          aria-label={b.aria}
                          style={css(b.style)}
                        >
                          <span
                            style={css(
                              'display: flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 700; min-width: 0',
                            )}
                          >
                            <span style={css(b.dotStyle)}></span>
                            <span
                              style={css('white-space: nowrap; overflow: hidden; text-overflow: ellipsis')}
                            >
                              {b.title}
                            </span>
                          </span>
                          {b.tall && (
                            <>
                              <span
                                style={css(
                                  "display: block; font-size: 10px; font-family: 'JetBrains Mono', monospace; color: #A0A8B6; margin-top: 2px",
                                )}
                              >
                                {b.time} · {b.statusLabel}
                              </span>
                            </>
                          )}
                        </button>
                      </Fragment>
                    ))}
                    {d.hasNow && (
                      <>
                        <div style={css(d.nowStyle)}>
                          <span
                            style={css(
                              'position: absolute; left: -5px; top: -4px; width: 10px; height: 10px; border-radius: 50%; background: #FF8F8F',
                            )}
                          ></span>
                        </div>
                      </>
                    )}
                  </div>
                </Fragment>
              ))}
            </div>
          </div>
        </section>
        <div style={css('display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start')}>
          <section
            aria-labelledby="list-title"
            style={css(
              'flex: 3 1 600px; min-width: 0; background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; overflow: hidden; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
            )}
          >
            <div
              style={css(
                'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 18px',
              )}
            >
              <h2 id="list-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                Tất cả cuộc họp trong kỳ · {v.totalCount}
              </h2>
              <Tabs
                label="Lọc trạng thái"
                items={v.filters.map((f) => ({
                  id: f.id,
                  label: (
                    <>
                      {f.label}{' '}
                      <span style={css("font-family: 'JetBrains Mono', monospace; opacity: 0.8")}>
                        {f.count}
                      </span>
                    </>
                  ),
                }))}
                value={v.filter}
                onChange={v.pickFilter}
                listStyle="display: flex; flex-wrap: wrap; gap: 6px"
                tabStyle={v.filterStyle}
              />
            </div>
            <div
              style={css(
                'display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; padding: 0 18px 14px',
              )}
            >
              <label
                style={css(
                  'display: flex; flex-direction: column; gap: 5px; font-size: 11px; color: #8A93A2; flex: 1 1 200px',
                )}
              >
                Tìm theo tên
                <input
                  type="search"
                  value={v.q}
                  onChange={v.onQ}
                  placeholder="VD: sprint, 1on1, khách hàng…"
                  style={css(
                    'height: 36px; padding: 0 10px; border-radius: 9px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; box-sizing: border-box',
                  )}
                />
              </label>
              <SortSelect
                value={v.sort.value}
                options={v.sort.options}
                onChange={v.sort.onChange}
                size="regular"
              />
              <label
                style={css(
                  'display: flex; flex-direction: column; gap: 5px; font-size: 11px; color: #8A93A2',
                )}
              >
                Từ ngày
                <input
                  type="date"
                  value={v.from}
                  onChange={v.onFrom}
                  min={v.periodFrom}
                  max={v.periodTo}
                  style={css(
                    'height: 36px; padding: 0 8px; border-radius: 9px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; color-scheme: dark; box-sizing: border-box',
                  )}
                />
              </label>
              <label
                style={css(
                  'display: flex; flex-direction: column; gap: 5px; font-size: 11px; color: #8A93A2',
                )}
              >
                Đến ngày
                <input
                  type="date"
                  value={v.to}
                  onChange={v.onTo}
                  min={v.periodFrom}
                  max={v.periodTo}
                  style={css(
                    'height: 36px; padding: 0 8px; border-radius: 9px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; color-scheme: dark; box-sizing: border-box',
                  )}
                />
              </label>
              <div style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
                {v.ranges.map((rg, i7) => (
                  <Fragment key={i7}>
                    <button type="button" onClick={rg.pick} aria-pressed={rg.pressed} style={css(rg.style)}>
                      {rg.label}
                    </button>
                  </Fragment>
                ))}
              </div>
              {v.isSearching && (
                <>
                  <span style={css('font-size: 12px; color: #9CC2FF; padding-bottom: 9px')}>
                    {v.resultInfo}
                  </span>
                </>
              )}
            </div>
            <div style={css('border-top: 1px solid #232731')}>
              {v.groups.map((gp, i8) => (
                <Fragment key={i8}>
                  <div
                    style={css(
                      'padding: 8px 18px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #8A93A2; background: #12141A; border-bottom: 1px solid #232731',
                    )}
                  >
                    {gp.label}
                  </div>
                  {gp.rows.map((r, i9) => (
                    <Fragment key={i9}>
                      <div style={css(r.rowStyle)}>
                        <button
                          type="button"
                          onClick={r.pick}
                          aria-pressed={r.pressed}
                          style={css(
                            'flex: 1 1 260px; min-width: 0; display: flex; align-items: center; gap: 12px; background: transparent; border: 0; padding: 0; font: inherit; color: #E7E9EE; cursor: pointer; text-align: left',
                          )}
                        >
                          <span style={css('width: 74px; flex-shrink: 0')}>
                            <span
                              style={css(
                                "display: block; font-size: 12px; font-weight: 700; font-family: 'JetBrains Mono', monospace",
                              )}
                            >
                              {r.date}
                            </span>
                            <span
                              style={css(
                                "display: block; font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #8A93A2; margin-top: 2px",
                              )}
                            >
                              {r.time}
                            </span>
                          </span>
                          <span style={css('min-width: 0')}>
                            <span style={css('display: flex; align-items: center; gap: 8px')}>
                              <span
                                style={css(
                                  'font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                                )}
                              >
                                {r.title}
                              </span>
                              <span style={css(r.kindStyle)}>{r.kind}</span>
                              {r.notMine && (
                                <>
                                  <span
                                    style={css(
                                      'font-size: 10px; font-weight: 600; padding: 1px 7px; border-radius: 999px; flex-shrink: 0; white-space: nowrap; color: #E8A15B; border: 1px solid rgba(232,161,91,0.45)',
                                    )}
                                  >
                                    {r.orgLabel}
                                  </span>
                                </>
                              )}
                            </span>
                            <span
                              style={css('display: flex; align-items: center; gap: 4px; margin-top: 6px')}
                            >
                              {r.steps.map((sp, i10) => (
                                <Fragment key={i10}>
                                  <span style={css(sp.style)} title={sp.label}></span>
                                </Fragment>
                              ))}
                              <span style={css(r.statusStyle)}>{r.statusLabel}</span>
                            </span>
                          </span>
                        </button>
                        <span
                          style={css('display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end')}
                        >
                          {r.actions.map((ac, i11) => (
                            <Fragment key={i11}>
                              {ac.isUpload && (
                                <>
                                  <label style={css(ac.style)}>
                                    {ac.label}
                                    <input
                                      type="file"
                                      accept=".vtt,.docx,.txt,.md"
                                      onChange={ac.pick}
                                      aria-label="Chọn file transcript"
                                      style={css(
                                        'position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden',
                                      )}
                                    />
                                  </label>
                                </>
                              )}
                              {ac.isButton && (
                                <>
                                  <button type="button" onClick={ac.run} style={css(ac.style)}>
                                    {ac.label}
                                  </button>
                                </>
                              )}
                            </Fragment>
                          ))}
                        </span>
                      </div>
                    </Fragment>
                  ))}
                </Fragment>
              ))}
              {v.emptyList && (
                <>
                  <div style={css('padding: 32px 18px; text-align: center; font-size: 13px; color: #8A93A2')}>
                    Không có cuộc họp nào ở trạng thái này.
                  </div>
                </>
              )}
            </div>
            {v.pg.show && (
              <>
                <div
                  style={css(
                    'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 18px; border-top: 1px solid #232731; background: #12141A',
                  )}
                >
                  <span style={css('font-size: 12px; color: #8A93A2')}>{v.pg.info}</span>
                  <PagerButtons info={v.pg} onPage={v.goPage} />
                </div>
              </>
            )}
          </section>
          <aside
            aria-labelledby="detail-title"
            style={css(
              'flex: 2 1 420px; min-width: 0; background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 16px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
            )}
          >
            {sel ? (
              <>
                <div>
                  <div style={css('display: flex; align-items: center; gap: 8px; flex-wrap: wrap')}>
                    <span style={css(sel.kindStyle)}>{sel.kind}</span>
                    <span
                      style={css("font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #8A93A2")}
                    >
                      {sel.date} · {sel.time} · {sel.people} người · người tạo: {sel.org}
                    </span>
                  </div>
                  <h2 id="detail-title" style={css('margin: 8px 0 0; font-size: 19px; font-weight: 700')}>
                    {sel.title}
                  </h2>
                </div>
                <div
                  style={css(
                    'background: #0D0F13; border: 1px solid #232731; border-radius: 12px; padding: 14px 10px; background-image: radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1.3px); background-size: 20px 20px',
                  )}
                >
                  <div style={css('display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0')}>
                    {sel.steps.map((sp, i13) => (
                      <Fragment key={i13}>
                        <div
                          style={css(
                            'position: relative; display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center',
                          )}
                        >
                          {sp.hasLine && (
                            <>
                              <span style={css(sp.lineStyle)}></span>
                            </>
                          )}
                          <span style={css(sp.nodeStyle)}>{sp.icon}</span>
                          <span
                            style={css('font-size: 11px; font-weight: 600; line-height: 1.3; color: #E7E9EE')}
                          >
                            {sp.label}
                          </span>
                          <span style={css(sp.subStyle)}>{sp.sub}</span>
                        </div>
                      </Fragment>
                    ))}
                  </div>
                </div>
                <div style={css(sel.msgStyle)}>
                  <div
                    style={css('font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: inherit')}
                  >
                    {sel.msgTitle}
                  </div>
                  <div style={css('font-size: 13px; line-height: 1.55; color: #E7E9EE; margin-top: 4px')}>
                    {sel.msg}
                  </div>
                </div>
                <div style={css('display: flex; flex-wrap: wrap; gap: 8px')}>
                  {sel.actions.map((ac, i14) => (
                    <Fragment key={i14}>
                      {ac.isUpload && (
                        <>
                          <label style={css(ac.styleLg)}>
                            {ac.label}
                            <input
                              type="file"
                              accept=".vtt,.docx,.txt,.md"
                              onChange={ac.pick}
                              aria-label="Chọn file transcript"
                              style={css(
                                'position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden',
                              )}
                            />
                          </label>
                        </>
                      )}
                      {ac.isButton && (
                        <>
                          <button type="button" onClick={ac.run} style={css(ac.styleLg)}>
                            {ac.label}
                          </button>
                        </>
                      )}
                    </Fragment>
                  ))}
                </div>
                {sel.asking && (
                  <>
                    <div
                      style={css(
                        'padding: 14px; border-radius: 12px; background: rgba(155,140,255,0.08); border: 1px solid rgba(179,166,255,0.5); display: flex; flex-direction: column; gap: 10px',
                      )}
                    >
                      <div style={css('font-size: 14px; font-weight: 600')}>
                        Bỏ qua log cuộc họp này. Bạn có cần ghi note thay cho log không?
                      </div>
                      <div style={css('font-size: 12px; color: #A0A8B6')}>
                        Nếu có, note sẽ được sửa chính tả, phân loại và dùng như log của cuộc họp.
                      </div>
                      <div style={css('display: flex; gap: 8px; flex-wrap: wrap')}>
                        <button
                          type="button"
                          onClick={v.noteYes}
                          style={css(
                            'height: 38px; padding: 0 14px; border-radius: 9px; background: #B3A6FF; border: 0; color: #0B0D11; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer',
                          )}
                        >
                          Có, ghi note
                        </button>
                        <button
                          type="button"
                          onClick={v.noteNo}
                          style={css(
                            'height: 38px; padding: 0 14px; border-radius: 9px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 13px; cursor: pointer',
                          )}
                        >
                          Không, bỏ qua luôn
                        </button>
                        <button
                          type="button"
                          onClick={v.cancelAsk}
                          style={css(
                            'height: 38px; padding: 0 14px; border-radius: 9px; background: transparent; border: 0; color: #A0A8B6; font: inherit; font-size: 13px; cursor: pointer',
                          )}
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  </>
                )}
                {sel.noting && (
                  <>
                    <div
                      style={css(
                        'padding: 14px; border-radius: 12px; background: #0D0F13; border: 1px solid #3A4A66; display: flex; flex-direction: column; gap: 10px',
                      )}
                    >
                      <label htmlFor="meeting-note" style={css('font-size: 13px; font-weight: 600')}>
                        Note thay cho log
                      </label>
                      <textarea
                        id="meeting-note"
                        value={v.noteText}
                        onChange={v.onNote}
                        rows={4}
                        placeholder="VD: Chốt demo cho khách hàng ngày 27/11, ưu tiên màn hình kết quả…"
                        style={css(
                          'width: 100%; min-height: 96px; padding: 12px; border-radius: 10px; background: #12141A; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; line-height: 1.5; resize: vertical; box-sizing: border-box',
                        )}
                      ></textarea>
                      <div style={css('display: flex; gap: 8px')}>
                        <button
                          type="button"
                          onClick={v.saveNote}
                          style={css(
                            'height: 38px; padding: 0 14px; border-radius: 9px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer',
                          )}
                        >
                          Lưu note và dùng thay log
                        </button>
                        <button
                          type="button"
                          onClick={v.cancelAsk}
                          style={css(
                            'height: 38px; padding: 0 14px; border-radius: 9px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 13px; cursor: pointer',
                          )}
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  </>
                )}
                {sel.hasLog && (
                  <>
                    <div style={css('display: flex; flex-direction: column; gap: 10px')}>
                      <Tabs
                        label="Bản log"
                        items={v.logTabs}
                        value={v.logTab}
                        onChange={v.pickLogTab}
                        listStyle="display: flex; gap: 4px; background: #0D0F13; border: 1px solid #232731; border-radius: 10px; padding: 4px"
                        tabStyle={v.logTabStyle}
                      />
                      <div
                        style={css(
                          "font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF; word-break: break-all",
                        )}
                      >
                        {sel.filePath}
                      </div>
                      {v.isFull && (
                        <>
                          <div
                            style={css(
                              "max-height: 300px; overflow: auto; background: #0A0B0E; border: 1px solid #232731; border-radius: 10px; padding: 12px; font-family: 'JetBrains Mono', monospace; font-size: 12px; line-height: 1.75",
                            )}
                          >
                            {sel.full.map((ln, i16) => (
                              <Fragment key={i16}>
                                <div>
                                  <span style={css('color: #6B7385')}>{ln.t}</span>{' '}
                                  <span style={css(ln.whoStyle)}>{ln.who}</span>{' '}
                                  <span style={css('color: #C9CED8')}>{ln.text}</span>
                                </div>
                              </Fragment>
                            ))}
                          </div>
                          <div style={css('font-size: 11px; color: #8A93A2')}>{sel.fixNote}</div>
                        </>
                      )}
                      {v.isSummary && (
                        <>
                          <div style={css('display: flex; flex-direction: column; gap: 10px')}>
                            {sel.summary.map((sg, i17) => (
                              <Fragment key={i17}>
                                <div
                                  style={css(
                                    `padding: 10px 12px; border-radius: 10px; background: #1B1F28; border: 1px solid #2A2F3A; border-left: 3px solid ${sg.color}`,
                                  )}
                                >
                                  <div
                                    style={css(
                                      `font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: ${sg.color}; margin-bottom: 4px`,
                                    )}
                                  >
                                    {sg.title}
                                  </div>
                                  {sg.items.map((si, i18) => (
                                    <Fragment key={i18}>
                                      <div style={css('font-size: 13px; line-height: 1.6; color: #E7E9EE')}>
                                        • {si}
                                      </div>
                                    </Fragment>
                                  ))}
                                </div>
                              </Fragment>
                            ))}
                          </div>
                        </>
                      )}
                      <div
                        style={css(
                          'padding: 10px 12px; border-radius: 10px; background: #12141A; border: 1px solid #2A2F3A; display: flex; flex-wrap: wrap; align-items: center; gap: 8px',
                        )}
                      >
                        <span
                          style={css(
                            'font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2',
                          )}
                        >
                          PHÂN LOẠI
                        </span>
                        {sel.tags.map((tg, i19) => (
                          <Fragment key={i19}>
                            <span style={css(tg.style)}>{tg.text}</span>
                          </Fragment>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                <h2 id="detail-title" style={css('margin: 0; font-size: 19px; font-weight: 700')}>
                  Chi tiết cuộc họp
                </h2>
                <div style={css('font-size: 13px; color: #8A93A2')}>Chưa có cuộc họp nào trong kỳ.</div>
              </>
            )}
          </aside>
        </div>
        <JumpNav targets={JUMP_TARGETS} />
      </div>
    </PageMain>
  );
}
