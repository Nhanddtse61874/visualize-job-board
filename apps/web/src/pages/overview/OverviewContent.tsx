import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { JiraSyncButton } from '../../components/JiraSyncButton';
import { Chibi } from '../../components/chibi/Chibi';
import { JumpNav, type JumpTarget } from '../../components/JumpNav';
import { PageMain } from '../../components/PageMain';
import { css } from '../../lib/css';
import type { OverviewView } from './overview.view';

const JUMP_TARGETS: JumpTarget[] = [
  { id: 'sec-kpi', label: 'Chỉ số chính', color: '#C9CED8' },
  { id: 'agents-strip-title', label: 'Phase đang chạy', color: '#7FB2FF' },
  { id: 'timeline-title', label: 'Dòng thời gian hôm nay', color: '#B3A6FF' },
  { id: 'jira-title', label: 'Task Jira', color: '#9CC2FF' },
  { id: 'pr-title', label: 'PR & CI', color: '#5FD49C' },
  { id: 'attention-title', label: 'Cần bạn xử lý', color: '#F2B33D' },
  { id: 'todo-title', label: 'Việc cá nhân', color: '#5FD49C' },
  { id: 'assistant-title', label: 'Trợ lý AI', color: '#7FB2FF' },
];

const USER_BUBBLE =
  'align-self: flex-end; max-width: 88%; background: #23324D; border-radius: 12px 12px 4px 12px; padding: 10px 12px; font-size: 13px; line-height: 1.5';
const ASSISTANT_BUBBLE =
  'align-self: flex-start; max-width: 94%; background: #1B1F28; border: 1px solid #2A2F3A; border-radius: 12px 12px 12px 4px; padding: 12px; font-size: 13px; line-height: 1.55; display: flex; flex-direction: column; gap: 8px';
const MONO = "font-family: 'JetBrains Mono', monospace; color: #9CC2FF";
/** One line shown where a list has nothing yet. */
const EMPTY = 'list-style: none; padding: 10px 0; font-size: 13px; color: #8A93A2';
const EMPTY_ROW = 'list-style: none; padding: 14px 18px; font-size: 13px; color: #8A93A2';

const CHAT_LOG =
  'display: flex; flex-direction: column; gap: 14px; max-height: 460px; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #343A47 transparent; padding-right: 4px';

/**
 * The assistant's conversation. Not in the design, which shows two messages: a real conversation
 * scrolls inside the card, and follows the newest message (also while an answer is filled in).
 */
function ChatLog({ lastKey, children }: { lastKey: string; children: ReactNode }) {
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = log.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [lastKey]);
  return (
    <div ref={log} role="log" aria-label="Cuộc trò chuyện với Trợ lý AI" style={css(CHAT_LOG)}>
      {children}
    </div>
  );
}

/** Markup of design/prototype/Main.dc.html, generated with scripts/dc-to-jsx.mjs and wired to the view. */
export function OverviewContent({ v }: { v: OverviewView }) {
  return (
    <PageMain>
      <header
        style={css(
          'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px',
        )}
      >
        <div>
          <h1 style={css('margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.02em')}>
            Tổng quan hôm nay
          </h1>
          <p style={css('margin: 6px 0 0; font-size: 14px; color: #A0A8B6')}>{v.dateLine}</p>
        </div>
        <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 10px')}>
          <label
            htmlFor="global-search"
            style={css(
              'display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 14px; border-radius: 12px; background: #161920; border: 1px solid #262A33; color: #8A93A2; min-width: 260px; box-sizing: border-box',
            )}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8"></circle>
              <path d="M21 21l-4.3-4.3"></path>
            </svg>
            <input
              id="global-search"
              type="search"
              placeholder="Tìm task, ghi chú, session…"
              value={v.search}
              onChange={(event) => v.setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') v.submitSearch();
              }}
              style={css(
                'flex: 1; background: transparent; border: 0; outline: none; color: #E7E9EE; font: inherit; font-size: 14px',
              )}
            />
          </label>
          <button
            type="button"
            aria-label={v.bellLabel}
            onClick={v.markRead}
            style={css(
              'position: relative; width: 44px; height: 44px; border-radius: 12px; background: #161920; border: 1px solid #262A33; color: #E7E9EE; display: flex; align-items: center; justify-content: center; cursor: pointer',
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
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path>
              <path d="M13.7 21a2 2 0 0 1-3.4 0"></path>
            </svg>
            {v.unread > 0 && (
              <span
                style={css(
                  'position: absolute; top: 6px; right: 6px; min-width: 16px; height: 16px; border-radius: 999px; background: #F2B33D; color: #0E1014; font-size: 10px; font-weight: 700; display: flex; align-items: center; justify-content: center',
                )}
              >
                {v.unread}
              </span>
            )}
          </button>
          <button
            type="button"
            style={css(
              'height: 44px; padding: 0 16px; border-radius: 12px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 14px; font-weight: 600; display: flex; align-items: center; gap: 8px; cursor: pointer; box-shadow: 0 10px 24px -12px rgba(91,155,255,0.8)',
            )}
            onClick={v.focusAssistant}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14"></path>
            </svg>
            Giao việc cho agent
          </button>
        </div>
      </header>
      <section
        id="sec-kpi"
        aria-label="Chỉ số chính"
        style={css('display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px')}
      >
        {v.kpis.map((k, i0) => (
          <Fragment key={i0}>
            <div
              style={css(
                'background: linear-gradient(180deg, #1A1E27 0%, #15181F 100%); border: 1px solid #262A33; border-radius: 14px; padding: 16px; display: flex; gap: 14px; align-items: flex-start; box-shadow: 0 16px 36px -28px rgba(0,0,0,0.9)',
              )}
            >
              <span style={css(k.avatarStyle)}>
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
                  <path d={k.icon}></path>
                </svg>
              </span>
              <div style={css('min-width: 0')}>
                <div style={css('font-size: 12px; color: #A0A8B6')}>{k.label}</div>
                <div
                  style={css(
                    "font-size: 28px; font-weight: 700; letter-spacing: -0.02em; font-family: 'JetBrains Mono', monospace; margin-top: 2px",
                  )}
                >
                  {k.value}
                </div>
                <div style={css(k.subStyle)}>{k.sub}</div>
              </div>
            </div>
          </Fragment>
        ))}
      </section>
      {v.show.agents && (
        <section
          aria-labelledby="agents-strip-title"
          style={css('background: #12141A; border: 1px solid #262A33; border-radius: 14px; overflow: hidden')}
        >
          <div
            style={css(
              'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px',
            )}
          >
            <div style={css('display: flex; align-items: center; gap: 12px')}>
              <h2 id="agents-strip-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                Phase đang chạy
              </h2>
              <span
                style={css(
                  'display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; background: rgba(76,195,138,0.12); color: #5FD49C; font-size: 11px; font-weight: 700; letter-spacing: 0.05em',
                )}
              >
                <span
                  style={css(
                    'display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #5FD49C; animation: dcpulseg 1.6s ease-out infinite',
                  )}
                ></span>
                LIVE
              </span>
            </div>
            <Link to="/agents" style={css('font-size: 14px; font-weight: 500; text-decoration: none')}>
              Mở Agent &amp; phase →
            </Link>
          </div>
          <div
            style={css(
              'border-top: 1px solid #232731; padding: 18px; background-color: #0D0F13; background-image: radial-gradient(rgba(255,255,255,0.075) 1px, transparent 1.3px); background-size: 22px 22px; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px',
            )}
          >
            {v.agents.length === 0 && <div style={css(EMPTY)}>Chưa có phase nào đang chạy.</div>}
            {v.agents.map((a, i1) => (
              <Fragment key={i1}>
                <Link to="/agents" style={css(a.cardStyle)}>
                  <span style={css('display: flex; align-items: center; gap: 10px')}>
                    {a.look ? (
                      <Chibi role={a.look.role} mood={a.look.mood} size={34} decorative />
                    ) : (
                      <span style={css(a.avatarStyle)}>
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d={a.icon}></path>
                        </svg>
                      </span>
                    )}
                    <span style={css('flex: 1; min-width: 0')}>
                      <span style={css('display: block; font-size: 14px; font-weight: 700')}>{a.name}</span>
                      <span style={css('display: block; font-size: 11px; color: #A0A8B6; margin-top: 2px')}>
                        {a.model}
                      </span>
                    </span>
                    <span style={css(a.pillStyle)}>
                      <span style={css(a.dotStyle)}></span>
                      {a.statusLabel}
                    </span>
                  </span>
                  <span
                    style={css(
                      'display: block; font-size: 13px; color: #C9CED8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                    )}
                  >
                    <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>
                      {a.task}
                    </span>{' '}
                    · {a.title}
                  </span>
                  <span
                    style={css(
                      'display: block; font-size: 12px; color: #A0A8B6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                    )}
                  >
                    {a.step}
                  </span>
                  <span
                    style={css(
                      'display: block; height: 5px; border-radius: 999px; background: #2A2F3A; overflow: hidden',
                    )}
                  >
                    <span style={css(a.barStyle)}></span>
                  </span>
                  <span
                    style={css(
                      "display: flex; justify-content: space-between; font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #A0A8B6",
                    )}
                  >
                    <span>{a.time}</span>
                    <span>{a.cost}</span>
                    <span>ctx {a.ctx}</span>
                  </span>
                </Link>
              </Fragment>
            ))}
          </div>
        </section>
      )}
      <div style={css('display: flex; flex-wrap: wrap; gap: 22px; align-items: flex-start')}>
        <div style={css('flex: 2 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 22px')}>
          {v.show.agents && (
            <section
              aria-labelledby="timeline-title"
              style={css(
                'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 18px 20px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
              )}
            >
              <div
                style={css(
                  'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px',
                )}
              >
                <h2 id="timeline-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                  Dòng thời gian hôm nay
                </h2>
                <div
                  style={css('display: flex; gap: 14px; font-size: 12px; color: #A0A8B6; flex-wrap: wrap')}
                >
                  <span style={css('display: flex; align-items: center; gap: 6px')}>
                    <span
                      style={css('width: 8px; height: 8px; border-radius: 50%; background: #B3A6FF')}
                    ></span>
                    Họp Teams
                  </span>
                  <span style={css('display: flex; align-items: center; gap: 6px')}>
                    <span
                      style={css('width: 8px; height: 8px; border-radius: 50%; background: #7FB2FF')}
                    ></span>
                    Tập trung
                  </span>
                  <span style={css('display: flex; align-items: center; gap: 6px')}>
                    <span
                      style={css('width: 8px; height: 8px; border-radius: 50%; background: #5FD49C')}
                    ></span>
                    Agent
                  </span>
                  <span style={css('display: flex; align-items: center; gap: 6px')}>
                    <span
                      style={css('width: 8px; height: 8px; border-radius: 50%; background: #F2B33D')}
                    ></span>
                    Deadline
                  </span>
                </div>
              </div>
              <ol
                style={css(
                  'position: relative; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px',
                )}
              >
                <li
                  aria-hidden="true"
                  style={css(
                    'position: absolute; left: 101px; top: 8px; bottom: 8px; width: 2px; border-radius: 2px; background: linear-gradient(180deg, #2A2F3A 0%, #343A47 50%, #2A2F3A 100%)',
                  )}
                ></li>
                {v.timeline.map((t, i2) => (
                  <Fragment key={i2}>
                    {t.isNow && (
                      <>
                        <li
                          style={css(
                            'position: relative; display: flex; align-items: center; gap: 0; height: 22px',
                          )}
                        >
                          <span
                            style={css(
                              "width: 84px; font-size: 12px; font-weight: 700; color: #FF8F8F; font-family: 'JetBrains Mono', monospace",
                            )}
                          >
                            {v.nowLabel}
                          </span>
                          <span style={css('width: 36px; display: flex; justify-content: center')}>
                            <span
                              style={css(
                                'width: 12px; height: 12px; border-radius: 50%; background: #FF8F8F; animation: dcpulser 1.6s ease-out infinite',
                              )}
                            ></span>
                          </span>
                          <span
                            style={css(
                              'flex: 1; height: 2px; border-radius: 2px; background: linear-gradient(90deg, #FF8F8F 0%, rgba(255,143,143,0) 100%)',
                            )}
                          ></span>
                          <span
                            style={css(
                              'margin-left: 10px; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; color: #FF8F8F',
                            )}
                          >
                            BÂY GIỜ
                          </span>
                        </li>
                      </>
                    )}
                    {t.isItem && (
                      <>
                        <li style={css(t.rowStyle)}>
                          <span
                            style={css(
                              "width: 84px; flex-shrink: 0; font-size: 12px; color: #A0A8B6; font-family: 'JetBrains Mono', monospace; line-height: 1.4",
                            )}
                          >
                            {t.time}
                          </span>
                          <span
                            style={css('width: 36px; flex-shrink: 0; display: flex; justify-content: center')}
                          >
                            <span style={css(t.nodeStyle)}></span>
                          </span>
                          <span style={css(t.cardStyle)}>
                            <span style={css(t.avatarStyle)}>
                              <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d={t.icon}></path>
                              </svg>
                            </span>
                            <span style={css('flex: 1; min-width: 0')}>
                              <span style={css('display: block; font-size: 14px; font-weight: 600')}>
                                {t.title}
                              </span>
                              <span
                                style={css(
                                  'display: block; font-size: 12px; color: #A0A8B6; margin-top: 3px',
                                )}
                              >
                                {t.meta}
                              </span>
                            </span>
                            {t.hasAction && (
                              <>
                                <button type="button" onClick={t.run} style={css(t.actionStyle)}>
                                  {t.action}
                                </button>
                              </>
                            )}
                          </span>
                        </li>
                      </>
                    )}
                  </Fragment>
                ))}
              </ol>
            </section>
          )}
          {v.show.jira && (
            <section
              aria-labelledby="jira-title"
              style={css(
                'background: #12141A; border: 1px solid #262A33; border-radius: 14px; overflow: hidden',
              )}
            >
              <div
                style={css(
                  'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px',
                )}
              >
                <h2 id="jira-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                  Task Jira của tôi
                </h2>
                <span style={css('font-size: 12px; color: #8A93A2')}>
                  Cột theo trạng thái Jira · ticket lớn gom sub-task bên trong ·{' '}
                  {v.sprint && (
                    <>
                      <span title="Chỉ hiện khi team có dùng sprint">{v.sprint} (tham khảo)</span> ·{' '}
                    </>
                  )}
                  JQL: assignee = currentUser()
                </span>
                <Link to="/jira" style={css('font-size: 14px; font-weight: 500; text-decoration: none')}>
                  Mở Jira →
                </Link>
                {v.jiraSync && (
                  <div style={css('display: flex; align-items: center; gap: 10px; margin-left: auto')}>
                    <span style={css('font-size: 12px; color: #8A93A2')}>{v.jiraSync.synced}</span>
                    <JiraSyncButton jira={v.jiraSync.state} />
                  </div>
                )}
                {v.jiraSync?.problem && (
                  <p
                    role="status"
                    style={css('flex-basis: 100%; margin: 0; font-size: 12px; color: #F2B33D')}
                  >
                    {v.jiraSync.problem}
                  </p>
                )}
              </div>
              <div
                style={css(
                  'overflow-x: auto; border-top: 1px solid #232731; background-color: #0D0F13; background-image: radial-gradient(rgba(255,255,255,0.075) 1px, transparent 1.3px); background-size: 22px 22px',
                )}
              >
                <div
                  style={css(
                    'display: grid; grid-template-columns: repeat(3, minmax(220px, 1fr)); gap: 14px; min-width: 700px; padding: 16px; box-sizing: border-box',
                  )}
                >
                  {v.jiraCols.length === 0 && (
                    <div style={css(EMPTY)}>Chưa có ticket nào được giao cho bạn.</div>
                  )}
                  {v.jiraCols.map((col, i3) => (
                    <Fragment key={i3}>
                      <div
                        style={css(
                          'background: rgba(255,255,255,0.018); border: 1px solid rgba(255,255,255,0.05); border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 10px',
                        )}
                      >
                        <div
                          style={css(
                            'display: flex; align-items: center; justify-content: space-between; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; color: #8A93A2',
                          )}
                        >
                          <span>{col.name}</span>
                          <span
                            style={css(
                              "font-family: 'JetBrains Mono', monospace; padding: 1px 8px; border-radius: 999px; background: #1E222C; color: #C9CED8",
                            )}
                          >
                            {col.count}
                          </span>
                        </div>
                        {col.cards.map((c, i4) => (
                          <Fragment key={i4}>
                            <div style={css(c.cardStyle)}>
                              <div
                                style={css(
                                  'display: flex; align-items: center; justify-content: space-between; gap: 8px',
                                )}
                              >
                                <span style={css('display: flex; align-items: center; gap: 6px')}>
                                  <span
                                    style={css(
                                      'width: 14px; height: 14px; border-radius: 4px; background: #2B6FD6; display: inline-flex; align-items: center; justify-content: center',
                                    )}
                                  >
                                    <svg
                                      width="9"
                                      height="9"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="#FFFFFF"
                                      strokeWidth="3.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      aria-hidden="true"
                                    >
                                      <path d="M20 6L9 17l-5-5"></path>
                                    </svg>
                                  </span>
                                  <span
                                    style={css(
                                      "font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF",
                                    )}
                                  >
                                    {c.key}
                                  </span>
                                  <span style={css(c.typeStyle)}>{c.type}</span>
                                </span>
                                <span style={css(c.prioStyle)}>{c.prio}</span>
                              </div>
                              <div style={css('font-size: 13px; line-height: 1.4')}>{c.title}</div>
                              <div style={css('display: flex; align-items: center; gap: 8px')}>
                                <span style={css(c.avatarStyle)}>
                                  <svg
                                    width="11"
                                    height="11"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.4"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <path d={c.icon}></path>
                                  </svg>
                                </span>
                                <span style={css(c.agentTextStyle)}>{c.agent}</span>
                                <span style={css(c.dotStyle)}></span>
                              </div>
                              {c.assign && (
                                <button
                                  type="button"
                                  onClick={c.openAssign}
                                  aria-label={`${c.assign} ${c.key}`}
                                  style={css(
                                    'align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer',
                                  )}
                                >
                                  <svg
                                    width="13"
                                    height="13"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <path d="M16 18l6-6-6-6 M8 6l-6 6 6 6"></path>
                                  </svg>
                                  {c.assign}
                                </button>
                              )}
                              {c.hasSubs && (
                                <>
                                  <div
                                    style={css(
                                      'border-top: 1px solid #2A2F3A; padding-top: 8px; display: flex; flex-direction: column; gap: 4px',
                                    )}
                                  >
                                    <div
                                      style={css(
                                        'display: flex; justify-content: space-between; font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2',
                                      )}
                                    >
                                      <span>SUB-TASK</span>
                                      <span style={css("font-family: 'JetBrains Mono', monospace")}>
                                        {c.subInfo}
                                      </span>
                                    </div>
                                    {c.subs.map((sb, i5) => (
                                      <Fragment key={i5}>
                                        <Link
                                          to="/agents"
                                          style={css(
                                            'display: flex; gap: 8px; align-items: flex-start; padding: 5px 6px; margin: 0 -6px; border-radius: 8px; text-decoration: none; color: #C9CED8',
                                          )}
                                        >
                                          <span style={css('padding-top: 5px; display: flex')}>
                                            <span style={css(sb.dotStyle)}></span>
                                          </span>
                                          <span
                                            style={css(
                                              'flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px',
                                            )}
                                          >
                                            <span
                                              style={css(
                                                'font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                                              )}
                                            >
                                              <span
                                                style={css(
                                                  "font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #9CC2FF",
                                                )}
                                              >
                                                {sb.key}
                                              </span>{' '}
                                              {sb.title}
                                            </span>
                                            <span style={css(sb.agentStyle)}>{sb.agent}</span>
                                          </span>
                                        </Link>
                                      </Fragment>
                                    ))}
                                  </div>
                                </>
                              )}
                            </div>
                          </Fragment>
                        ))}
                      </div>
                    </Fragment>
                  ))}
                </div>
              </div>
            </section>
          )}
          {v.show.git && (
            <section
              aria-labelledby="pr-title"
              style={css(
                'background: #12141A; border: 1px solid #262A33; border-radius: 14px; overflow: hidden',
              )}
            >
              <div
                style={css(
                  'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px',
                )}
              >
                <h2 id="pr-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                  PR &amp; CI
                </h2>
                <span style={css('font-size: 12px; color: #8A93A2')}>
                  Đọc qua GitHub CLI trên máy · repo trên GitHub
                </span>
              </div>
              <div style={css('overflow-x: auto; border-top: 1px solid #232731')}>
                <ul style={css('list-style: none; margin: 0; padding: 0; min-width: 720px')}>
                  {v.prs.length === 0 && <li style={css(EMPTY_ROW)}>Chưa có PR nào.</li>}
                  {v.prs.map((pr, i6) => (
                    <Fragment key={i6}>
                      <li style={css(pr.rowStyle)}>
                        <span
                          style={css(
                            "font-size: 13px; font-weight: 700; font-family: 'JetBrains Mono', monospace; color: #9CC2FF",
                          )}
                        >
                          {pr.no}
                        </span>
                        <div style={css('min-width: 0')}>
                          <div
                            style={css(
                              'font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                            )}
                          >
                            {pr.title}
                          </div>
                          <div
                            style={css(
                              'font-size: 12px; color: #8A93A2; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                            )}
                          >
                            {pr.meta}
                          </div>
                        </div>
                        <span style={css(pr.ciStyle)}>
                          <span style={css(pr.ciDot)}></span>
                          {pr.ci}
                        </span>
                        <span style={css(pr.revStyle)}>{pr.rev}</span>
                        {pr.assign ? (
                          <button
                            type="button"
                            onClick={pr.openAssign}
                            aria-label={`${pr.assign} ${pr.no}`}
                            style={css(
                              'justify-self: end; display: inline-flex; align-items: center; height: 30px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer; white-space: nowrap',
                            )}
                          >
                            {pr.assign}
                          </button>
                        ) : (
                          <span></span>
                        )}
                      </li>
                    </Fragment>
                  ))}
                </ul>
              </div>
            </section>
          )}
        </div>
        <div style={css('flex: 1 1 340px; min-width: 0; display: flex; flex-direction: column; gap: 22px')}>
          <section
            aria-labelledby="attention-title"
            style={css(
              'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 18px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
            )}
          >
            <h2
              id="attention-title"
              style={css(
                'margin: 0 0 14px; font-size: 16px; font-weight: 600; display: flex; align-items: center; gap: 8px',
              )}
            >
              Cần bạn xử lý{' '}
              <span
                style={css(
                  'font-size: 12px; font-weight: 700; padding: 1px 8px; border-radius: 999px; background: rgba(242,179,61,0.15); color: #F2B33D',
                )}
              >
                {v.attentionCount}
              </span>
            </h2>
            <ul
              style={css(
                'list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px',
              )}
            >
              {v.attention.length === 0 && <li style={css(EMPTY)}>Không có gì cần bạn xử lý.</li>}
              {v.attention.map((n, i7) => (
                <Fragment key={i7}>
                  <li style={css(n.cardStyle)}>
                    <button
                      type="button"
                      onClick={n.dismiss}
                      aria-label="Gỡ khỏi danh sách"
                      title="Gỡ khỏi danh sách"
                      style={css(n.avatarStyle)}
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d={n.icon}></path>
                      </svg>
                    </button>
                    <div
                      style={css('flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px')}
                    >
                      <div style={css('display: flex; align-items: center; gap: 8px')}>
                        <span style={css(n.tagStyle)}>{n.tag}</span>
                        <span style={css('font-size: 12px; color: #8A93A2')}>{n.when}</span>
                      </div>
                      <div style={css('font-size: 13px; font-weight: 500; line-height: 1.4')}>{n.title}</div>
                      <div>
                        <button
                          type="button"
                          style={css(
                            'height: 34px; padding: 0 12px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer',
                          )}
                          onClick={n.run}
                        >
                          {n.action}
                        </button>
                      </div>
                    </div>
                  </li>
                </Fragment>
              ))}
            </ul>
          </section>
          {v.show.tasks && (
            <section
              aria-labelledby="todo-title"
              style={css(
                'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 18px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
              )}
            >
              <div
                style={css(
                  'display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 0 0 14px',
                )}
              >
                <h2 id="todo-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                  Việc cá nhân
                </h2>
                <Link to="/tasks" style={css('font-size: 13px; font-weight: 500; text-decoration: none')}>
                  Group &amp; plan →
                </Link>
              </div>
              <div style={css('display: flex; gap: 8px; margin-bottom: 8px')}>
                <label
                  htmlFor="todo-new"
                  style={css(
                    'position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)',
                  )}
                >
                  Thêm việc cần làm
                </label>
                <input
                  id="todo-new"
                  type="text"
                  placeholder="Thêm việc đơn hoặc ghi chú nhanh…"
                  value={v.todoDraft}
                  onChange={(event) => v.setTodoDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') v.addTodo();
                  }}
                  style={css(
                    'flex: 1; min-width: 0; height: 42px; padding: 0 12px; border-radius: 10px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 14px; box-sizing: border-box',
                  )}
                />
                <button
                  type="button"
                  aria-label="Thêm việc"
                  onClick={v.addTodo}
                  style={css(
                    'width: 44px; height: 42px; border-radius: 10px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; display: flex; align-items: center; justify-content: center; cursor: pointer',
                  )}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 5v14M5 12h14"></path>
                  </svg>
                </button>
              </div>
              <ul
                style={css('list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column')}
              >
                {v.todos.length === 0 && <li style={css(EMPTY)}>Chưa có việc nào.</li>}
                {v.todos.map((td, i8) => (
                  <Fragment key={i8}>
                    <li
                      style={css(
                        'display: flex; align-items: flex-start; gap: 10px; padding: 11px 0; border-top: 1px solid #232731',
                      )}
                    >
                      <span style={css(td.boxStyle)} aria-hidden="true">
                        {td.mark}
                      </span>
                      <div style={css('flex: 1; min-width: 0')}>
                        <div style={css(td.textStyle)}>{td.text}</div>
                        <div style={css(td.tagStyle)}>{td.tag}</div>
                      </div>
                    </li>
                  </Fragment>
                ))}
              </ul>
            </section>
          )}
          <section
            aria-labelledby="assistant-title"
            style={css(
              'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 14px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
            )}
          >
            <div style={css('display: flex; align-items: center; gap: 12px')}>
              <span
                style={css(
                  'width: 36px; height: 36px; border-radius: 11px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; color: #7FB2FF; background: rgba(91,155,255,0.14); border: 1px solid rgba(91,155,255,0.38)',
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
                  <path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z M19 17l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"></path>
                </svg>
              </span>
              <div>
                <h2 id="assistant-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                  Trợ lý AI
                </h2>
                <p style={css('margin: 3px 0 0; font-size: 12px; color: #8A93A2')}>
                  Biết task, lịch họp, ghi chú và session của bạn
                </p>
              </div>
            </div>
            <ChatLog lastKey={v.messages.map((m) => `${m.id}:${m.text.length}`).at(-1) ?? ''}>
              {v.messages.map((m) =>
                m.isUser ? (
                  <div key={m.id} style={css(USER_BUBBLE)}>
                    {m.text}
                  </div>
                ) : (
                  <div key={m.id} style={css(ASSISTANT_BUBBLE)}>
                    {m.dispatch ? (
                      <>
                        <div>
                          Mình sẽ tạo session Claude Code trên repo{' '}
                          <span style={css(MONO)}>{m.dispatch.repo}</span>, branch{' '}
                          <span style={css(MONO)}>{m.dispatch.branch}</span>
                          {m.dispatch.startAt ? (
                            <>
                              , bắt đầu lúc <strong>{m.dispatch.startAt}</strong>
                            </>
                          ) : (
                            ', bắt đầu ngay'
                          )}
                          {m.dispatch.note ? ` (${m.dispatch.note})` : ''}.
                        </div>
                        <ol style={css('margin: 0; padding-left: 18px; color: #C9CED8')}>
                          {m.dispatch.steps.map((step, index) => (
                            <li key={index}>{step}</li>
                          ))}
                        </ol>
                        {m.canDecide && (
                          <div style={css('display: flex; gap: 8px; flex-wrap: wrap')}>
                            <button
                              type="button"
                              onClick={m.confirm}
                              style={css(
                                'height: 36px; padding: 0 12px; border-radius: 8px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer',
                              )}
                            >
                              Xác nhận giao việc
                            </button>
                            <button
                              type="button"
                              onClick={m.edit}
                              style={css(
                                'height: 36px; padding: 0 12px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 500; cursor: pointer',
                              )}
                            >
                              Sửa kế hoạch
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <div style={css('white-space: pre-wrap')}>{m.text}</div>
                    )}
                  </div>
                ),
              )}
            </ChatLog>
            <div style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
              {v.chips.map((ch, i9) => (
                <Fragment key={i9}>
                  <button
                    type="button"
                    style={css(
                      'min-height: 32px; padding: 4px 11px; border-radius: 999px; background: #0D0F13; border: 1px solid #2A2F3A; color: #C9CED8; font: inherit; font-size: 12px; cursor: pointer; text-align: left',
                    )}
                    onClick={() => v.ask(ch)}
                  >
                    {ch}
                  </button>
                </Fragment>
              ))}
            </div>
            <div style={css('display: flex; gap: 8px')}>
              <label
                htmlFor="assistant-input"
                style={css(
                  'position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)',
                )}
              >
                Hỏi hoặc giao việc cho trợ lý
              </label>
              <input
                id="assistant-input"
                type="text"
                placeholder="Hỏi hoặc giao việc… ( / để dùng lệnh )"
                value={v.assistantDraft}
                onChange={(event) => v.setAssistantDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') v.sendToAssistant();
                }}
                style={css(
                  'flex: 1; min-width: 0; height: 44px; padding: 0 12px; border-radius: 10px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 14px; box-sizing: border-box',
                )}
              />
              <button
                type="button"
                aria-label="Gửi"
                onClick={v.sendToAssistant}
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
          </section>
        </div>
      </div>
      <JumpNav targets={JUMP_TARGETS.filter((target) => v.shows(target.id))} />
    </PageMain>
  );
}
