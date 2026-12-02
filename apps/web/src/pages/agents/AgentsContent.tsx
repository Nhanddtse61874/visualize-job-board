import { Fragment, type CSSProperties } from 'react';
import { Chibi } from '../../components/chibi/Chibi';
import { ChibiScene } from '../../components/chibi/ChibiScene';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { JumpNav, type JumpTarget } from '../../components/JumpNav';
import { PageMain } from '../../components/PageMain';
import { PagerButtons } from '../../components/Pager';
import { SortSelect } from '../../components/SortSelect';
import { Tabs, type TabItem } from '../../components/Tabs';
import { css } from '../../lib/css';
import type { AgentsTab, AgentsView } from './agents.view';

/** Ground of the scene of a running phase (Chibi theme only, so the colour is fixed). */
const SCENE_BOX: CSSProperties = {
  display: 'flex',
  justifyContent: 'center',
  borderRadius: 18,
  background: '#F3F7FF',
  border: '2px solid #E3DAF6',
};

const JUMP_TARGETS: JumpTarget[] = [
  { id: 'runs-title', label: 'Lần chạy', color: '#C9CED8' },
  { id: 'flow-title', label: 'Đồ thị phase', color: '#7FB2FF' },
  { id: 'events-title', label: 'Dòng thời gian bàn giao', color: '#5FD49C' },
  { id: 'session-title', label: 'Session của agent', color: '#B3A6FF' },
];

const TABS: TabItem<AgentsTab>[] = [
  { id: 'chat', label: 'Chat' },
  { id: 'handoff', label: 'Bàn giao' },
  { id: 'info', label: 'Thông tin' },
];
const tabStyle = (selected: boolean): string =>
  'flex:1;height:34px;border-radius:7px;border:0;font:inherit;font-size:13px;font-weight:600;cursor:pointer;' +
  (selected ? 'background:#262B36;color:#E7E9EE' : 'background:transparent;color:#A0A8B6');

/** Markup of design/prototype/Agents.dc.html, generated with scripts/dc-to-jsx.mjs and wired to the view. */
export function AgentsContent({ v }: { v: AgentsView }) {
  const { run, fl, sel } = v;
  return (
    <PageMain>
      {/* PageMain spaces its children 22px apart; this screen's design uses 20px. */}
      <div style={css('min-width: 0; display: flex; flex-direction: column; gap: 20px')}>
        <header
          style={css(
            'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px',
          )}
        >
          <div>
            <h1 style={css('margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.02em')}>
              Agent &amp; phase
            </h1>
            <p style={css('margin: 6px 0 0; font-size: 14px; color: #A0A8B6')}>
              Chạy theo plugin AIDD của từng team · mỗi phase = 1 agent = 1 session · chạy lại phase thì dùng
              lại session cũ · trang này chỉ hiển thị
            </p>
          </div>
          <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 6px')}>
            <span style={css('font-size: 11px; color: #8A93A2')}>
              Agent từ plugin{' '}
              <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>{v.plugin}</span>
            </span>
            {v.roster.map((rs, i0) => (
              <Fragment key={i0}>
                <span style={css(rs.style)}>
                  <span style={css(rs.dotStyle)}></span>
                  {rs.name} <span style={css('color: #8A93A2; font-weight: 500')}>· {rs.model}</span>
                </span>
              </Fragment>
            ))}
          </div>
        </header>
        <section
          aria-label="Chỉ số"
          style={css('display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px')}
        >
          {v.kpis.map((k, i1) => (
            <Fragment key={i1}>
              <div
                style={css(
                  'background: linear-gradient(180deg, #1A1E27 0%, #15181F 100%); border: 1px solid #262A33; border-radius: 14px; padding: 12px 16px; display: flex; flex-direction: column; gap: 4px; box-shadow: 0 16px 36px -28px rgba(0,0,0,0.9)',
                )}
              >
                <div
                  style={css('display: flex; align-items: center; gap: 8px; font-size: 12px; color: #A0A8B6')}
                >
                  <span style={css(k.dotStyle)}></span>
                  {k.label}
                </div>
                <div
                  style={css("font-size: 24px; font-weight: 700; font-family: 'JetBrains Mono', monospace")}
                >
                  {k.value}
                </div>
              </div>
            </Fragment>
          ))}
        </section>
        <section
          aria-labelledby="runs-title"
          style={css(
            'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; overflow: hidden; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
          )}
        >
          <div
            style={css(
              'display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px; padding: 14px 18px',
            )}
          >
            <div>
              <h2 id="runs-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                Lần chạy · {v.runCount}
              </h2>
              <div style={css('font-size: 12px; color: #8A93A2; margin-top: 3px')}>
                Mỗi lần chạy đặt tên theo công việc (ticket Jira, đánh giá grade, log họp) · ticket lớn gom
                các sub-task bên dưới, mỗi sub-task là 1 lần chạy riêng
              </div>
            </div>
            <div style={css('display: flex; flex-wrap: wrap; align-items: flex-end; gap: 8px')}>
              <label
                style={css(
                  'display: flex; flex-direction: column; gap: 4px; font-size: 10px; color: #8A93A2',
                )}
              >
                Tìm
                <input
                  type="search"
                  value={v.q}
                  onChange={(event) => v.onQ(event.target.value)}
                  placeholder="PROJ-142, lobby…"
                  style={css(
                    'height: 32px; width: 170px; padding: 0 8px; border-radius: 8px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 12px; box-sizing: border-box',
                  )}
                />
              </label>
              <SortSelect value={v.rsort.value} options={v.rsort.options} onChange={v.rsort.onChange} />
              <DateRangeFilter from={v.rc.from} to={v.rc.to} quick={v.rc.quick} onChange={v.rc.onChange} />
            </div>
          </div>
          <div style={css('overflow-x: auto; border-top: 1px solid #232731')}>
            <div style={css('min-width: 760px')}>
              {v.runRows.map((rr, i3) => (
                <Fragment key={i3}>
                  {rr.isParent && (
                    <>
                      <div style={css(rr.style)}>
                        <button
                          type="button"
                          onClick={rr.toggle}
                          aria-expanded={rr.expanded}
                          aria-label={`Mở hoặc thu gọn sub-task của ${rr.key}`}
                          style={css(rr.chevStyle)}
                        >
                          {rr.chev}
                        </button>
                        <button
                          type="button"
                          onClick={rr.pick}
                          aria-pressed={rr.pressed}
                          aria-label={`Xem session Team Lead của ${rr.key}`}
                          style={css(rr.mainStyle)}
                        >
                          <span style={css('min-width: 0; display: flex; align-items: center; gap: 8px')}>
                            <span style={css(rr.typeStyle)}>{rr.type}</span>
                            <span
                              style={css(
                                'font-size: 13px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                              )}
                            >
                              <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>
                                {rr.key}
                              </span>{' '}
                              · {rr.title}
                            </span>
                            <span
                              style={css(
                                'font-size: 11px; color: #A0A8B6; padding: 1px 8px; border-radius: 999px; background: #232731; flex-shrink: 0; white-space: nowrap',
                              )}
                            >
                              {rr.subCount}
                            </span>
                          </span>
                          <span style={css('display: flex; align-items: center; gap: 3px')}>
                            {rr.segs.map((sg, i4) => (
                              <Fragment key={i4}>
                                <span style={css(sg.style)} title={sg.label}></span>
                              </Fragment>
                            ))}
                          </span>
                          <span style={css(rr.statusStyle)}>{rr.status}</span>
                          <span
                            style={css(
                              "font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #C9CED8; text-align: right",
                            )}
                          >
                            {rr.cost}
                          </span>
                        </button>
                      </div>
                    </>
                  )}
                  {rr.isRun && (
                    <>
                      <button type="button" onClick={rr.pick} aria-pressed={rr.pressed} style={css(rr.style)}>
                        <span
                          style={css(
                            "font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #8A93A2",
                          )}
                        >
                          {rr.date}
                        </span>
                        <span style={css('min-width: 0; display: flex; align-items: center; gap: 8px')}>
                          <span style={css(rr.treeStyle)}></span>
                          <span style={css(rr.typeStyle)}>{rr.type}</span>
                          <span
                            style={css(
                              'font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                            )}
                          >
                            <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>
                              {rr.key}
                            </span>{' '}
                            · {rr.title}
                          </span>
                        </span>
                        <span style={css('display: flex; align-items: center; gap: 4px')}>
                          {rr.dots.map((dt, i5) => (
                            <Fragment key={i5}>
                              <span style={css(dt.style)} title={dt.label}></span>
                            </Fragment>
                          ))}
                        </span>
                        <span style={css(rr.statusStyle)}>{rr.status}</span>
                        <span
                          style={css(
                            "font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #C9CED8; text-align: right",
                          )}
                        >
                          {rr.cost}
                        </span>
                      </button>
                    </>
                  )}
                </Fragment>
              ))}
              {v.noRuns && (
                <>
                  <div style={css('padding: 24px 18px; text-align: center; font-size: 13px; color: #8A93A2')}>
                    Không có lần chạy nào khớp bộ lọc.
                  </div>
                </>
              )}
            </div>
          </div>
          {v.rpg.show && (
            <>
              <div
                style={css(
                  'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 18px; border-top: 1px solid #232731; background: #12141A',
                )}
              >
                <span style={css('font-size: 12px; color: #8A93A2')}>{v.rpg.info}</span>
                <PagerButtons info={v.rpg} onPage={v.setPage} />
              </div>
            </>
          )}
        </section>
        {run && fl && sel && (
          <>
            <section
              aria-labelledby="flow-title"
              style={css(
                'background: #12141A; border: 1px solid #262A33; border-radius: 14px; overflow: hidden',
              )}
            >
              <div
                style={css(
                  'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 18px',
                )}
              >
                <div>
                  <h2 id="flow-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                    <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>
                      {run.key}
                    </span>{' '}
                    · {run.title}
                  </h2>
                  <div style={css('font-size: 12px; color: #8A93A2; margin-top: 3px')}>{run.sub}</div>
                  {run.hasParent && (
                    <>
                      <div
                        style={css(
                          'display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 8px',
                        )}
                      >
                        <span style={css('font-size: 11px; color: #8A93A2')}>
                          Thuộc{' '}
                          <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>
                            {run.parentKey}
                          </span>{' '}
                          · {run.parentTitle} · Team Lead và các sub-task:
                        </span>
                        {run.sibs.map((sb, i7) => (
                          <Fragment key={i7}>
                            <button
                              type="button"
                              onClick={sb.pick}
                              aria-pressed={sb.pressed}
                              title={sb.label}
                              style={css(sb.style)}
                            >
                              <span style={css(sb.dotStyle)}></span>
                              {sb.key}
                            </button>
                          </Fragment>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <div
                  style={css('display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; color: #A0A8B6')}
                >
                  {v.legend.map((lg, i8) => (
                    <Fragment key={i8}>
                      <span style={css('display: flex; align-items: center; gap: 6px')}>
                        <span style={css(lg.dotStyle)}></span>
                        {lg.label}
                      </span>
                    </Fragment>
                  ))}
                </div>
              </div>
              <div
                style={css(
                  'overflow-x: auto; border-top: 1px solid #232731; background-color: #0D0F13; background-image: radial-gradient(rgba(255,255,255,0.075) 1px, transparent 1.3px); background-size: 22px 22px',
                )}
              >
                <div style={css('position: relative; width: 1100px; height: 340px; margin: 0 auto')}>
                  <div
                    style={css(
                      'position: absolute; left: 20px; top: 14px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; color: #8A93A2',
                    )}
                  >
                    PHASE · MỖI NODE LÀ 1 SESSION
                  </div>
                  {fl.loops.map((lp, i9) => (
                    <Fragment key={i9}>
                      <svg
                        aria-hidden="true"
                        width="1100"
                        height="340"
                        style={css(
                          'position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none',
                        )}
                      >
                        <path
                          d={lp.d}
                          style={css(
                            'fill: none; stroke: #F2B33D; stroke-width: 2; stroke-dasharray: 6 5; stroke-linecap: round',
                          )}
                        ></path>
                      </svg>
                      <span aria-hidden="true" style={css(lp.head)}></span>
                      <span style={css(lp.labelStyle)}>{lp.label}</span>
                    </Fragment>
                  ))}
                  <div
                    style={css(
                      'position: absolute; left: 20px; top: 210px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; color: #8A93A2',
                    )}
                  >
                    BÀN GIAO
                  </div>
                  {fl.edges.map((fe, i10) => (
                    <Fragment key={i10}>
                      <svg
                        aria-hidden="true"
                        width="1100"
                        height="320"
                        style={css(
                          'position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none',
                        )}
                      >
                        <path d={fe.d} style={css(fe.style)}></path>
                        <path d={fe.drop} style={css(fe.dropStyle)}></path>
                      </svg>
                      <span aria-hidden="true" style={css(fe.head)}></span>
                    </Fragment>
                  ))}
                  <button
                    type="button"
                    onClick={fl.start.pick}
                    aria-label={fl.start.aria}
                    style={css(fl.start.style)}
                  >
                    <span style={css(fl.start.capStyle)}>{fl.start.cap}</span>
                    <span style={css(fl.start.labelStyle)}>{fl.start.label}</span>
                  </button>
                  <div style={css(fl.end.style)}>
                    <span style={css('font-size: 10px; font-weight: 700; letter-spacing: 0.08em')}>END</span>
                    <span
                      style={css('font-size: 11px; font-weight: 600; text-align: center; line-height: 1.25')}
                    >
                      {fl.end.label}
                    </span>
                  </div>
                  {fl.nodes.map((nd, i11) => (
                    <Fragment key={i11}>
                      <button
                        type="button"
                        onClick={nd.pick}
                        aria-pressed={nd.pressed}
                        aria-label={nd.aria}
                        style={css(nd.style)}
                      >
                        <span style={css('display: flex; align-items: center; gap: 8px')}>
                          {nd.look ? (
                            <Chibi
                              role={nd.look.role}
                              mood={nd.look.mood}
                              tired={nd.look.tired}
                              size={30}
                              decorative
                            />
                          ) : (
                            <span style={css(nd.avatarStyle)}>
                              <svg
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d={nd.icon}></path>
                              </svg>
                            </span>
                          )}
                          <span style={css('flex: 1; min-width: 0')}>
                            <span style={css('display: block; font-size: 13px; font-weight: 700')}>
                              {nd.name}
                            </span>
                            <span
                              style={css('display: block; font-size: 10px; color: #8A93A2; margin-top: 1px')}
                            >
                              {nd.model}
                            </span>
                          </span>
                          <span style={css(nd.dotStyle)}></span>
                        </span>
                        <span
                          style={css(
                            "display: block; font-size: 10px; font-family: 'JetBrains Mono', monospace; color: #8A93A2; margin-top: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis",
                          )}
                        >
                          {nd.session}
                        </span>
                        <span style={css('display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px')}>
                          <span style={css(nd.pillStyle)}>{nd.statusLabel}</span>
                          {nd.multi && (
                            <>
                              <span
                                style={css(
                                  'font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px; color: #F2B33D; background: rgba(242,179,61,0.14)',
                                )}
                              >
                                ↻ {nd.rounds} lượt · cùng session
                              </span>
                            </>
                          )}
                        </span>
                        <span
                          style={css(
                            "display: flex; justify-content: space-between; font-size: 10px; font-family: 'JetBrains Mono', monospace; color: #A0A8B6; margin-top: 7px",
                          )}
                        >
                          <span>{nd.time}</span>
                          <span>{nd.cost}</span>
                          <span>ctx {nd.ctx}</span>
                        </span>
                      </button>
                    </Fragment>
                  ))}
                  {fl.cards.map((hc, i12) => (
                    <Fragment key={i12}>
                      <div style={css(hc.style)}>
                        <div style={css(hc.labelStyle)}>{hc.label}</div>
                        <div style={css('display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px')}>
                          {hc.files.map((hf, i13) => (
                            <Fragment key={i13}>
                              <span
                                style={css(
                                  "font-size: 10px; font-family: 'JetBrains Mono', monospace; padding: 2px 6px; border-radius: 5px; color: #C9CED8; background: #1E222C; border: 1px solid #2F3542",
                                )}
                              >
                                {hf}
                              </span>
                            </Fragment>
                          ))}
                        </div>
                        {hc.canApprove && (
                          <>
                            <button
                              type="button"
                              onClick={hc.approve}
                              style={css(
                                'margin-top: 8px; width: 100%; height: 30px; border-radius: 7px; background: #F2B33D; border: 0; color: #0B0D11; font: inherit; font-size: 11px; font-weight: 700; cursor: pointer',
                              )}
                            >
                              Mở session để xác nhận
                            </button>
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
                aria-labelledby="events-title"
                style={css(
                  'flex: 2 1 380px; min-width: 0; background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 16px 18px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
                )}
              >
                <h2 id="events-title" style={css('margin: 0 0 12px; font-size: 15px; font-weight: 600')}>
                  Dòng thời gian bàn giao
                </h2>
                <ol
                  style={css(
                    'position: relative; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px',
                  )}
                >
                  <li
                    aria-hidden="true"
                    style={css(
                      'position: absolute; left: 63px; top: 6px; bottom: 6px; width: 2px; border-radius: 2px; background: #2A2F3A',
                    )}
                  ></li>
                  {v.events.map((ev, i14) => (
                    <Fragment key={i14}>
                      <li
                        style={css('position: relative; display: flex; align-items: flex-start; gap: 12px')}
                      >
                        <span
                          style={css(
                            "width: 50px; flex-shrink: 0; font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #8A93A2; padding-top: 1px",
                          )}
                        >
                          {ev.t}
                        </span>
                        <span style={css(ev.dotStyle)}></span>
                        <span style={css('flex: 1; min-width: 0; font-size: 13px; line-height: 1.5')}>
                          <span style={css(ev.whoStyle)}>{ev.who}</span> {ev.text}
                        </span>
                      </li>
                    </Fragment>
                  ))}
                </ol>
              </section>
              <aside
                aria-labelledby="session-title"
                style={css(
                  'flex: 3 1 460px; min-width: 0; background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 14px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
                )}
              >
                <div style={css('display: flex; align-items: center; gap: 12px; flex-wrap: wrap')}>
                  {sel.look ? (
                    <Chibi
                      role={sel.look.role}
                      mood={sel.look.mood}
                      tired={sel.look.tired}
                      size={40}
                      decorative
                    />
                  ) : (
                    <span style={css(sel.avatarStyle)}>
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d={sel.icon}></path>
                      </svg>
                    </span>
                  )}
                  <div style={css('flex: 1; min-width: 0')}>
                    <h2 id="session-title" style={css('margin: 0; font-size: 18px; font-weight: 700')}>
                      Agent {sel.name}
                    </h2>
                    <div
                      style={css(
                        "font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #8A93A2; margin-top: 3px",
                      )}
                    >
                      {sel.session} · {sel.model}
                    </div>
                  </div>
                  <span style={css(sel.pillStyle)}>{sel.statusLabel}</span>
                </div>
                {sel.look?.scene && (
                  <div style={SCENE_BOX}>
                    <ChibiScene
                      activity={sel.look.scene}
                      role={sel.look.role}
                      tired={sel.look.tired}
                      elapsed={sel.look.elapsed}
                      width={300}
                    />
                  </div>
                )}
                {sel.isPending && (
                  <>
                    <div
                      style={css(
                        'padding: 24px; border-radius: 12px; border: 1px dashed #343A47; text-align: center; font-size: 13px; color: #8A93A2',
                      )}
                    >
                      Phase này chưa bắt đầu. Session sẽ được AIDD tạo khi phase trước bàn giao xong.
                    </div>
                  </>
                )}
                {sel.isSkipped && (
                  <>
                    <div
                      style={css(
                        'padding: 24px; border-radius: 12px; border: 1px dashed #343A47; text-align: center; font-size: 13px; color: #8A93A2',
                      )}
                    >
                      Phase này được bỏ qua theo cấu hình team của AIDD cho loại công việc này.
                    </div>
                  </>
                )}
                {sel.hasSession && (
                  <>
                    <div
                      style={css('display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px')}
                    >
                      {sel.metrics.map((m, i15) => (
                        <Fragment key={i15}>
                          <div
                            style={css(
                              'background: #1B1F28; border: 1px solid #2A2F3A; border-radius: 8px; padding: 8px 10px',
                            )}
                          >
                            <div style={css('font-size: 11px; color: #8A93A2')}>{m.label}</div>
                            <div
                              style={css(
                                "font-size: 15px; font-weight: 600; font-family: 'JetBrains Mono', monospace; margin-top: 3px",
                              )}
                            >
                              {m.value}
                            </div>
                          </div>
                        </Fragment>
                      ))}
                    </div>
                    <Tabs
                      label="Chế độ xem"
                      items={TABS}
                      value={v.tab}
                      onChange={v.setTab}
                      listStyle="display: flex; gap: 4px; background: #12141A; border: 1px solid #232731; border-radius: 10px; padding: 4px"
                      tabStyle={tabStyle}
                    />
                    {v.isChat && (
                      <>
                        <div
                          style={css(
                            'height: 340px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; padding-right: 2px',
                          )}
                        >
                          {sel.chat.map((c, i17) => (
                            <Fragment key={i17}>
                              <div style={css(c.style)}>
                                {c.hasLabel && (
                                  <>
                                    <div style={css(c.labelStyle)}>{c.label}</div>
                                  </>
                                )}
                                <div style={css('white-space: pre-line')}>{c.text}</div>
                              </div>
                            </Fragment>
                          ))}
                        </div>
                        <div style={css('display: flex; gap: 8px')}>
                          <label
                            htmlFor="agent-input"
                            style={css(
                              'position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)',
                            )}
                          >
                            Nhắn cho agent
                          </label>
                          <input
                            id="agent-input"
                            type="text"
                            value={v.draft}
                            onChange={(event) => v.onDraft(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') v.send();
                            }}
                            placeholder={sel.placeholder}
                            style={css(
                              'flex: 1; min-width: 0; height: 44px; padding: 0 12px; border-radius: 10px; background: #12141A; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 14px; box-sizing: border-box',
                            )}
                          />
                          <button
                            type="button"
                            onClick={v.send}
                            aria-label="Gửi"
                            style={css(
                              'width: 44px; height: 44px; border-radius: 10px; background: #5B9BFF; border: 0; color: #0B0D11; display: flex; align-items: center; justify-content: center; cursor: pointer',
                            )}
                          >
                            <svg
                              width="18"
                              height="18"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"></path>
                            </svg>
                          </button>
                        </div>
                      </>
                    )}
                    {v.isHandoff && (
                      <>
                        <div
                          style={css(
                            'display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px',
                          )}
                        >
                          <div
                            style={css(
                              'padding: 12px; border-radius: 10px; background: #12141A; border: 1px solid #2A2F3A',
                            )}
                          >
                            <div
                              style={css(
                                'font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2; margin-bottom: 8px',
                              )}
                            >
                              NHẬN TỪ PHASE TRƯỚC · {sel.fromName}
                            </div>
                            {sel.inputs.map((fi, i18) => (
                              <Fragment key={i18}>
                                <div
                                  style={css(
                                    "font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #C9CED8; line-height: 1.8",
                                  )}
                                >
                                  ← {fi}
                                </div>
                              </Fragment>
                            ))}
                          </div>
                          <div
                            style={css(
                              'padding: 12px; border-radius: 10px; background: #12141A; border: 1px solid #2A2F3A',
                            )}
                          >
                            <div
                              style={css(
                                'font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2; margin-bottom: 8px',
                              )}
                            >
                              BÀN GIAO CHO PHASE SAU · {sel.toName}
                            </div>
                            {sel.outputs.map((fo, i19) => (
                              <Fragment key={i19}>
                                <div
                                  style={css(
                                    "font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #C9CED8; line-height: 1.8",
                                  )}
                                >
                                  → {fo}
                                </div>
                              </Fragment>
                            ))}
                          </div>
                        </div>
                        <div style={css('font-size: 11px; color: #8A93A2')}>
                          Theo plugin{' '}
                          <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>
                            {run.plugin}
                          </span>{' '}
                          · file bàn giao do AIDD tạo trong{' '}
                          <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>
                            .planning/{run.key}/
                          </span>{' '}
                          · dashboard chỉ đọc để hiển thị
                        </div>
                      </>
                    )}
                    {v.isInfo && (
                      <>
                        <div style={css('display: flex; flex-direction: column; gap: 6px')}>
                          {sel.info.map((inf, i20) => (
                            <Fragment key={i20}>
                              <div
                                style={css(
                                  'display: flex; gap: 12px; padding: 8px 10px; border-radius: 8px; background: #12141A; border: 1px solid #232731; font-size: 12px',
                                )}
                              >
                                <span style={css('width: 120px; flex-shrink: 0; color: #8A93A2')}>
                                  {inf.k}
                                </span>
                                <span
                                  style={css(
                                    "font-family: 'JetBrains Mono', monospace; color: #E7E9EE; word-break: break-all",
                                  )}
                                >
                                  {inf.v}
                                </span>
                              </div>
                            </Fragment>
                          ))}
                        </div>
                      </>
                    )}
                    <div style={css('display: flex; flex-wrap: wrap; gap: 8px')}>
                      <button
                        type="button"
                        onClick={sel.openSession}
                        style={css(
                          'height: 38px; padding: 0 14px; border-radius: 9px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 13px; cursor: pointer',
                        )}
                      >
                        Mở session
                      </button>
                      {sel.canApprove && (
                        <>
                          <span
                            style={css(
                              'display: inline-flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 9px; font-size: 12px; color: #F2D08A; background: rgba(242,179,61,0.10); border: 1px solid rgba(242,179,61,0.4)',
                            )}
                          >
                            AIDD đang chờ bạn xác nhận bàn giao cho {sel.toName} trong session này
                          </span>
                        </>
                      )}
                      {sel.proposalIn && (
                        <span
                          style={css(
                            'display: inline-flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 9px; font-size: 12px; color: #F2D08A; background: rgba(242,179,61,0.10); border: 1px solid rgba(242,179,61,0.4)',
                          )}
                        >
                          Đề xuất của agent đang chờ bạn duyệt ở {sel.proposalIn}
                        </span>
                      )}
                      {sel.canReview && (
                        <>
                          <button
                            type="button"
                            onClick={sel.review}
                            style={css(
                              'height: 38px; padding: 0 14px; border-radius: 9px; background: #F2B33D; border: 0; color: #0B0D11; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer',
                            )}
                          >
                            Duyệt kết quả
                          </button>
                          <span
                            style={css(
                              'display: inline-flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 9px; font-size: 12px; color: #F2D08A; background: rgba(242,179,61,0.10); border: 1px solid rgba(242,179,61,0.4)',
                            )}
                          >
                            Agent đã xong · xem kết quả rồi duyệt, cần sửa thì nhắn cho agent
                          </span>
                        </>
                      )}
                    </div>
                  </>
                )}
              </aside>
            </div>
          </>
        )}
      </div>
      <JumpNav targets={JUMP_TARGETS} />
    </PageMain>
  );
}
