import { Fragment, type RefObject } from 'react';
import { Chibi } from '../../components/chibi/Chibi';
import { JumpNav, type JumpTarget } from '../../components/JumpNav';
import { PageMain } from '../../components/PageMain';
import { css } from '../../lib/css';
import type { JiraView } from './jira.view';

const JUMP_TARGETS: JumpTarget[] = [
  { id: 'sec-filter', label: 'Bộ lọc', color: '#C9CED8' },
  { id: 'charts-title', label: 'Biểu đồ', color: '#5FD49C' },
  { id: 'tickets-title', label: 'Ticket', color: '#7FB2FF' },
  { id: 'due-title', label: 'Dòng thời gian theo hạn', color: '#F2B33D' },
];

const ELBOW =
  'width: 10px; height: 14px; margin-top: -14px; box-sizing: border-box; border-left: 1.5px solid #3A404D; border-bottom: 1.5px solid #3A404D; border-bottom-left-radius: 5px';
const GHOST_LINK =
  'flex-shrink: 0; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font-size: 12px; font-weight: 500; text-decoration: none';
const KID_BAR = 'display: flex; gap: 2px; width: 96px; height: 6px; flex-shrink: 0';

const SELECT =
  'height: 40px; padding: 0 10px; border-radius: 10px; background: #161920; border: 1px solid #262A33; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 400';
const FIELD =
  'display: flex; flex-direction: column; gap: 6px; font-size: 11px; font-weight: 600; color: #8A93A2';
const LEGEND_DOT = 'width: 8px; height: 8px; border-radius: 50%';
const EXTERNAL_ICON = 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6 M15 3h6v6 M10 14L21 3';
const ASSIGN_ICON = 'M16 18l6-6-6-6 M8 6l-6 6 6 6';

function Svg({
  d,
  size,
  width = 2,
  stroke = 'currentColor',
}: {
  d: string;
  size: number;
  width?: number;
  stroke?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d}></path>
    </svg>
  );
}

/**
 * Markup of design/prototype/Jira.dc.html, generated with scripts/dc-to-jsx.mjs and wired to the view.
 * `closeRef` receives the panel's close button, so the page can move focus into the panel.
 */
export function JiraContent({ v, closeRef }: { v: JiraView; closeRef: RefObject<HTMLButtonElement | null> }) {
  return (
    <PageMain>
      <div style={css('display: flex; flex-wrap: wrap; gap: 22px; align-items: flex-start')}>
        <div style={css('flex: 999 1 640px; min-width: 0; display: flex; flex-direction: column; gap: 22px')}>
          <header
            style={css(
              'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px',
            )}
          >
            <div>
              <h1 style={css('margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.02em')}>
                Jira
              </h1>
              <p style={css('margin: 6px 0 0; font-size: 14px; color: #A0A8B6')}>
                {v.siteLine} ·{' '}
                <span
                  style={css("font-family: 'JetBrains Mono', monospace; font-size: 12px; color: #8A93A2")}
                >
                  JQL: {v.jql}
                </span>
              </p>
            </div>
            {v.searchUrl && (
              <a
                href={v.searchUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={css(
                  'height: 44px; padding: 0 16px; border-radius: 12px; background: #161920; border: 1px solid #262A33; color: #E7E9EE; font-size: 14px; font-weight: 500; text-decoration: none; display: flex; align-items: center; gap: 8px',
                )}
              >
                Mở board trên Jira <Svg d={EXTERNAL_ICON} size={14} />
              </a>
            )}
          </header>

          <section
            id="sec-filter"
            aria-label="Bộ lọc"
            style={css(
              'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 14px 16px; display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px',
            )}
          >
            <div style={css('display: flex; flex-direction: column; gap: 6px')}>
              <span style={css('font-size: 11px; font-weight: 600; color: #8A93A2')}>Phạm vi</span>
              <div
                role="group"
                aria-label="Phạm vi"
                style={css(
                  'display: flex; padding: 3px; border-radius: 10px; background: #0D0F13; border: 1px solid #262A33',
                )}
              >
                <button type="button" onClick={v.pickMine} aria-pressed={v.mineOn} style={css(v.mineStyle)}>
                  Của tôi
                </button>
                <button
                  type="button"
                  onClick={v.pickProject}
                  aria-pressed={v.projectOn}
                  disabled={!v.projectsConfigured}
                  title={v.projectsConfigured ? undefined : 'Thêm JIRA_PROJECT_URLS vào .env'}
                  style={css(v.projectStyle)}
                >
                  Cả project
                </button>
              </div>
              {!v.projectsConfigured && (
                <span style={css('font-size: 11px; color: #8A93A2')}>Thêm JIRA_PROJECT_URLS vào .env</span>
              )}
            </div>
            {v.isProject && (
              <label style={css(FIELD)}>
                Người được giao
                <select value={v.vWho} onChange={v.setWho} style={css(`${SELECT}; min-width: 140px`)}>
                  {v.whoOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label style={css(FIELD)}>
              Loại
              <select value={v.vType} onChange={v.setType} style={css(`${SELECT}; min-width: 120px`)}>
                {v.typeOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label style={css(FIELD)}>
              Ưu tiên
              <select value={v.vPrio} onChange={v.setPrio} style={css(`${SELECT}; min-width: 110px`)}>
                {v.prioOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label style={css(FIELD)}>
              Agent
              <select value={v.vAgent} onChange={v.setAgent} style={css(`${SELECT}; min-width: 130px`)}>
                {v.agentOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label style={css(FIELD)}>
              Hạn
              <select value={v.vDue} onChange={v.setDue} style={css(`${SELECT}; min-width: 130px`)}>
                {v.dueOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="jira-search" style={css(`flex: 1 1 220px; ${FIELD}`)}>
              Tìm
              <span
                style={css(
                  'display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px; border-radius: 10px; background: #161920; border: 1px solid #262A33; box-sizing: border-box',
                )}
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
                  <circle cx="11" cy="11" r="8"></circle>
                  <path d="M21 21l-4.3-4.3"></path>
                </svg>
                <input
                  id="jira-search"
                  type="search"
                  value={v.q}
                  onChange={v.setQ}
                  placeholder="Mã hoặc tiêu đề ticket…"
                  style={css(
                    'flex: 1; min-width: 0; background: transparent; border: 0; outline: none; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 400',
                  )}
                />
              </span>
            </label>
            <div
              style={css(
                'display: flex; align-items: center; gap: 12px; height: 40px; font-size: 12px; color: #A0A8B6',
              )}
            >
              <span>
                Hiện{' '}
                <span style={css("font-family: 'JetBrains Mono', monospace; color: #E7E9EE")}>{v.shown}</span>
                /{v.total} ticket
              </span>
              {v.hasFilter && (
                <button
                  type="button"
                  onClick={v.clearFilter}
                  style={css(
                    'height: 32px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer',
                  )}
                >
                  Xóa lọc
                </button>
              )}
            </div>
          </section>

          <section
            id="sec-kpi"
            aria-label="Chỉ số Jira"
            style={css(
              'display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px',
            )}
          >
            {v.kpis.map((k) => (
              <div
                key={k.label}
                style={css(
                  'background: linear-gradient(180deg, #1A1E27 0%, #15181F 100%); border: 1px solid #262A33; border-radius: 14px; padding: 16px; display: flex; gap: 14px; align-items: flex-start; box-shadow: 0 16px 36px -28px rgba(0,0,0,0.9)',
                )}
              >
                <span style={css(k.avatarStyle)}>
                  <Svg d={k.icon} size={18} />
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
            ))}
          </section>

          <section
            aria-labelledby="charts-title"
            style={css(
              'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 18px 20px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
            )}
          >
            <div
              style={css(
                'display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 16px',
              )}
            >
              <h2 id="charts-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                Biểu đồ
              </h2>
              <span style={css('font-size: 12px; color: #8A93A2')}>
                Tính trên các ticket đang lọc · gồm sub-task
              </span>
            </div>
            <div
              style={css(
                'display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 22px 28px',
              )}
            >
              {v.bars.map((b) => (
                <figure
                  key={b.title}
                  style={css('margin: 0; display: flex; flex-direction: column; gap: 10px')}
                >
                  <figcaption style={css('font-size: 13px; font-weight: 600; color: #C9CED8')}>
                    {b.title}
                  </figcaption>
                  {b.rows.map((r) => (
                    <div
                      key={r.label}
                      title={r.tip}
                      style={css(
                        'display: grid; grid-template-columns: 92px minmax(0, 1fr) 28px; align-items: center; gap: 10px; font-size: 12px',
                      )}
                    >
                      <span
                        style={css(
                          'color: #A0A8B6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                        )}
                      >
                        {r.label}
                      </span>
                      <span
                        style={css(
                          'height: 10px; border-radius: 999px; background: #20242E; overflow: hidden; display: block',
                        )}
                      >
                        <span style={css(r.barStyle)}></span>
                      </span>
                      <span
                        style={css(
                          "font-family: 'JetBrains Mono', monospace; color: #E7E9EE; text-align: right",
                        )}
                      >
                        {r.n}
                      </span>
                    </div>
                  ))}
                </figure>
              ))}
              <figure style={css('margin: 0; display: flex; flex-direction: column; gap: 10px')}>
                <figcaption style={css('font-size: 13px; font-weight: 600; color: #C9CED8')}>
                  Ticket xong · 14 ngày
                </figcaption>
                <div
                  style={css(
                    'height: 104px; display: grid; grid-template-columns: repeat(14, minmax(0, 1fr)); gap: 3px; align-items: end; border-bottom: 1px solid #2A2F3A',
                  )}
                >
                  {v.doneDays.map((d) => (
                    <span
                      key={d.tip}
                      title={d.tip}
                      aria-label={d.tip}
                      role="img"
                      style={css(
                        'height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 3px',
                      )}
                    >
                      <span
                        style={css(
                          "font-size: 10px; font-family: 'JetBrains Mono', monospace; color: #A0A8B6",
                        )}
                      >
                        {d.label}
                      </span>
                      <span style={css(d.barStyle)}></span>
                    </span>
                  ))}
                </div>
                <div
                  style={css(
                    "display: flex; justify-content: space-between; font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #8A93A2",
                  )}
                >
                  <span>{v.doneFrom}</span>
                  <span>{v.doneTo}</span>
                </div>
              </figure>
            </div>
          </section>

          <section
            aria-labelledby="tickets-title"
            style={css(
              'background: #12141A; border: 1px solid #262A33; border-radius: 14px; overflow: hidden',
            )}
          >
            <div
              style={css(
                'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px',
              )}
            >
              <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px')}>
                <h2 id="tickets-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                  Ticket
                </h2>
                <div
                  role="group"
                  aria-label="Cách xem"
                  style={css(
                    'display: flex; padding: 3px; border-radius: 10px; background: #0D0F13; border: 1px solid #262A33',
                  )}
                >
                  <button type="button" onClick={v.pickList} aria-pressed={v.listOn} style={css(v.listStyle)}>
                    Danh sách
                  </button>
                  <button
                    type="button"
                    onClick={v.pickBoard}
                    aria-pressed={v.boardOn}
                    style={css(v.boardStyle)}
                  >
                    Bảng
                  </button>
                </div>
              </div>
              <span style={css('font-size: 12px; color: #8A93A2')}>{v.viewHint}</span>
            </div>

            {v.isList && (
              <>
                <div
                  style={css(
                    'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 14px; padding: 10px 18px; border-top: 1px solid #232731',
                  )}
                >
                  <div
                    style={css('display: flex; gap: 14px; font-size: 12px; color: #A0A8B6; flex-wrap: wrap')}
                  >
                    <span style={css('display: flex; align-items: center; gap: 6px')}>
                      <span style={css(`${LEGEND_DOT}; background: #5FD49C`)}></span>Xong
                    </span>
                    <span style={css('display: flex; align-items: center; gap: 6px')}>
                      <span style={css(`${LEGEND_DOT}; background: #7FB2FF`)}></span>Đang chạy
                    </span>
                    <span style={css('display: flex; align-items: center; gap: 6px')}>
                      <span style={css(`${LEGEND_DOT}; background: #F2B33D`)}></span>Chờ bạn
                    </span>
                    <span style={css('display: flex; align-items: center; gap: 6px')}>
                      <span style={css(`${LEGEND_DOT}; background: #FF8F8F`)}></span>Lỗi
                    </span>
                    <span style={css('display: flex; align-items: center; gap: 6px')}>
                      <span
                        style={css(`${LEGEND_DOT}; box-sizing: border-box; border: 1.5px dashed #6B7280`)}
                      ></span>
                      Chưa tới
                    </span>
                  </div>
                  {v.canFoldAll && (
                    <button
                      type="button"
                      onClick={v.foldAll}
                      style={css(
                        'height: 32px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer',
                      )}
                    >
                      {v.foldAllLabel}
                    </button>
                  )}
                </div>
                <ul style={css('list-style: none; margin: 0; padding: 0; border-top: 1px solid #232731')}>
                  {v.treeEmpty && (
                    <li style={css('padding: 16px 18px; font-size: 13px; color: #8A93A2')}>{v.emptyLine}</li>
                  )}
                  {v.tree.map((t) => (
                    <li key={t.key} style={css(t.rowStyle)}>
                      <span
                        style={css('width: 28px; flex-shrink: 0; display: flex; justify-content: center')}
                      >
                        {t.canToggle && (
                          <button
                            type="button"
                            onClick={t.toggle}
                            aria-expanded={t.expanded}
                            aria-label={t.toggleLabel}
                            style={css(
                              'width: 28px; height: 28px; border-radius: 8px; background: transparent; border: 1px solid #2A2F3A; color: #A0A8B6; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0',
                            )}
                          >
                            <Svg d={t.chevron} size={14} width={2.2} />
                          </button>
                        )}
                        {t.isChild && <span aria-hidden="true" style={css(ELBOW)}></span>}
                      </span>
                      {t.ghost ? (
                        <>
                          <span
                            style={css(
                              'flex: 1 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 4px',
                            )}
                          >
                            <span style={css('display: flex; align-items: center; gap: 8px; min-width: 0')}>
                              <span
                                style={css(
                                  "font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF; flex-shrink: 0",
                                )}
                              >
                                {t.key}
                              </span>
                              <span
                                style={css(
                                  'font-size: 13px; font-weight: 500; color: #A0A8B6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                                )}
                              >
                                {t.title}
                              </span>
                            </span>
                            <span style={css('font-size: 12px; color: #8A93A2')}>{t.ghostNote}</span>
                          </span>
                          <a
                            href={t.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={t.linkLabel}
                            style={css(GHOST_LINK)}
                          >
                            Mở trong Jira <Svg d={EXTERNAL_ICON} size={13} />
                          </a>
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={t.open} style={css(t.mainStyle)}>
                            <span style={css('display: flex; align-items: center; gap: 8px; min-width: 0')}>
                              <span
                                style={css(
                                  "font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF; flex-shrink: 0",
                                )}
                              >
                                {t.key}
                              </span>
                              <span style={css(t.typeStyle)}>{t.type}</span>
                              <span style={css(t.prioStyle)}>{t.prio}</span>
                              <span
                                style={css(
                                  'font-size: 13px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                                )}
                              >
                                {t.title}
                              </span>
                            </span>
                            <span
                              style={css(
                                'display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; font-size: 12px; color: #A0A8B6',
                              )}
                            >
                              <span>{t.status}</span>
                              <span>{t.who}</span>
                              <span style={css(t.dueStyle)}>{t.dueText}</span>
                              {t.hasKids && (
                                <span style={css('display: inline-flex; align-items: center; gap: 6px')}>
                                  <span aria-hidden="true" style={css(KID_BAR)}>
                                    {t.kidSegs.map((g) => (
                                      <span key={g.key} title={g.tip} style={css(g.style)}></span>
                                    ))}
                                  </span>
                                  {t.kidsInfo}
                                </span>
                              )}
                            </span>
                          </button>
                          <span
                            style={css(
                              'flex: 1 1 320px; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px',
                            )}
                          >
                            {t.noRun && <span style={css('font-size: 12px; color: #8A93A2')}>{t.agent}</span>}
                            {t.phases.map((p, index) => (
                              <Fragment key={index}>
                                {p.notFirst && <Svg d="M5 12h14 M13 6l6 6-6 6" size={14} stroke="#4A5160" />}
                                <button type="button" onClick={p.open} title={p.tip} style={css(p.style)}>
                                  {p.look ? (
                                    <Chibi
                                      role={p.look.role}
                                      mood={p.look.mood}
                                      tired={p.look.tired}
                                      size={22}
                                      decorative
                                    />
                                  ) : (
                                    <span style={css(p.dotStyle)}></span>
                                  )}
                                  {p.name}
                                  <span
                                    style={css(
                                      "font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #A0A8B6",
                                    )}
                                  >
                                    {p.meta}
                                  </span>
                                </button>
                              </Fragment>
                            ))}
                          </span>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}

            {v.isBoard && (
              <>
                {v.boardEmpty && (
                  <p
                    style={css(
                      'margin: 0; padding: 16px 18px; font-size: 13px; color: #8A93A2; border-top: 1px solid #232731',
                    )}
                  >
                    {v.emptyLine}
                  </p>
                )}
                <div
                  style={css(
                    'overflow-x: auto; border-top: 1px solid #232731; background-color: #0D0F13; background-image: radial-gradient(rgba(255,255,255,0.075) 1px, transparent 1.3px); background-size: 22px 22px',
                  )}
                >
                  <div
                    style={css(
                      'display: grid; grid-template-columns: repeat(4, minmax(220px, 1fr)); gap: 14px; min-width: 940px; padding: 16px; box-sizing: border-box',
                    )}
                  >
                    {v.cols.map((col) => (
                      <div
                        key={col.name}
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
                        {col.cards.map((c) => (
                          <div key={c.key} style={css(c.cardStyle)}>
                            {c.isChild && (
                              <div
                                style={css(
                                  'font-size: 11px; color: #8A93A2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                                )}
                              >
                                {c.parentLine}
                              </div>
                            )}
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
                                  <Svg d="M20 6L9 17l-5-5" size={9} width={3.5} stroke="#FFFFFF" />
                                </span>
                                <button
                                  type="button"
                                  onClick={c.open}
                                  style={css(
                                    "padding: 0; background: transparent; border: 0; cursor: pointer; font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF",
                                  )}
                                >
                                  {c.key}
                                </button>
                                <span style={css(c.typeStyle)}>{c.type}</span>
                              </span>
                              <span style={css(c.prioStyle)}>{c.prio}</span>
                            </div>
                            <div style={css('font-size: 13px; line-height: 1.4')}>{c.title}</div>
                            <div style={css('display: flex; align-items: center; gap: 8px')}>
                              <span style={css(c.avatarStyle)}>
                                <Svg d={c.icon} size={11} width={2.4} />
                              </span>
                              <span style={css(c.agentTextStyle)}>{c.agent}</span>
                              <span style={css(c.dotStyle)}></span>
                            </div>
                            {c.hasAssign && (
                              <button
                                type="button"
                                onClick={c.openAssign}
                                aria-label={`${c.assign} ${c.key}`}
                                style={css(
                                  'align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer',
                                )}
                              >
                                <Svg d={ASSIGN_ICON} size={13} />
                                {c.assign}
                              </button>
                            )}
                            {c.hasKids && (
                              <div
                                style={css(
                                  'border-top: 1px solid #2A2F3A; padding-top: 8px; display: flex; align-items: center; gap: 8px',
                                )}
                              >
                                <span
                                  style={css(
                                    'font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2',
                                  )}
                                >
                                  SUB-TASK
                                </span>
                                <span
                                  aria-hidden="true"
                                  style={css('flex: 1; min-width: 0; display: flex; gap: 2px; height: 6px')}
                                >
                                  {c.kidSegs.map((g) => (
                                    <span key={g.key} title={g.tip} style={css(g.style)}></span>
                                  ))}
                                </span>
                                <span
                                  style={css(
                                    "font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #A0A8B6",
                                  )}
                                >
                                  {c.kidsInfo}
                                </span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </section>

          <section
            aria-labelledby="due-title"
            style={css(
              'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 18px 20px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
            )}
          >
            <div
              style={css(
                'display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 14px',
              )}
            >
              <h2 id="due-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                Dòng thời gian theo hạn
              </h2>
              <span style={css('font-size: 12px; color: #8A93A2')}>
                7 ngày trước → 14 ngày tới · màu theo trạng thái agent · viền đỏ là quá hạn
              </span>
            </div>
            <div
              style={css(
                'overflow-x: auto; border: 1px solid #232731; border-radius: 12px; background: #0D0F13',
              )}
            >
              <div
                style={css(
                  'display: grid; grid-template-columns: repeat(22, minmax(64px, 1fr)); min-width: 1408px',
                )}
              >
                {v.days.map((d) => (
                  <div key={d.dm} style={css(d.colStyle)}>
                    <div style={css(d.headStyle)}>
                      <span>{d.wd}</span>
                      <span style={css("font-family: 'JetBrains Mono', monospace")}>{d.dm}</span>
                    </div>
                    <div
                      style={css(
                        'display: flex; flex-direction: column; gap: 4px; padding: 6px 4px 10px; min-height: 92px',
                      )}
                    >
                      {d.items.map((c) => (
                        <button key={c.key} type="button" onClick={c.open} title={c.tip} style={css(c.style)}>
                          {c.key}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div
              style={css(
                'margin-top: 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; color: #A0A8B6',
              )}
            >
              <span style={css('margin-right: 4px')}>Chưa có hạn · {v.noDueCount}</span>
              {v.noDue.map((c) => (
                <button key={c.key} type="button" onClick={c.open} title={c.tip} style={css(c.style)}>
                  {c.key}
                </button>
              ))}
            </div>
          </section>
        </div>

        {v.sel && (
          <aside
            className="dc-aside"
            aria-labelledby="detail-title"
            style={css(
              'flex: 1 1 380px; max-width: 460px; min-width: 0; background: linear-gradient(180deg, #171A22 0%, #13151B 100%); border: 1px solid #2A2F3A; border-radius: 14px; box-shadow: 0 20px 50px -24px rgba(0,0,0,0.9); display: flex; flex-direction: column',
            )}
          >
            <div
              style={css(
                'padding: 16px 18px; border-bottom: 1px solid #232731; display: flex; flex-direction: column; gap: 10px',
              )}
            >
              <div style={css('display: flex; align-items: center; gap: 8px')}>
                <span
                  style={css("font-size: 13px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}
                >
                  {v.sel.key}
                </span>
                <span style={css(v.sel.typeStyle)}>{v.sel.type}</span>
                <span style={css(v.sel.prioStyle)}>{v.sel.prio}</span>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={v.closeSel}
                  aria-label="Đóng chi tiết ticket"
                  style={css(
                    'margin-left: auto; width: 36px; height: 36px; border-radius: 10px; background: #1E222C; border: 1px solid #2A2F3A; color: #C9CED8; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0',
                  )}
                >
                  <Svg d="M18 6L6 18 M6 6l12 12" size={16} />
                </button>
              </div>
              <h2
                id="detail-title"
                style={css('margin: 0; font-size: 18px; font-weight: 600; line-height: 1.35')}
              >
                {v.sel.title}
              </h2>
              <div style={css('display: flex; flex-wrap: wrap; gap: 8px')}>
                {v.sel.hasAssign && (
                  <button
                    type="button"
                    onClick={v.sel.openAssign}
                    style={css(
                      'display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 12px; border-radius: 10px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer',
                    )}
                  >
                    <Svg d={ASSIGN_ICON} size={14} width={2.2} />
                    {v.sel.assign}
                  </button>
                )}
                <a
                  href={v.sel.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={css(
                    'display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 12px; border-radius: 10px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font-size: 13px; font-weight: 500; text-decoration: none',
                  )}
                >
                  Mở trong Jira <Svg d={EXTERNAL_ICON} size={13} />
                </a>
              </div>
            </div>
            <dl
              style={css(
                'margin: 0; padding: 14px 18px; display: grid; grid-template-columns: 112px minmax(0, 1fr); gap: 8px 12px; font-size: 13px; border-bottom: 1px solid #232731',
              )}
            >
              {v.sel.facts.map((f) => (
                <Fragment key={f.k}>
                  <dt style={css('color: #8A93A2')}>{f.k}</dt>
                  <dd style={css(f.style)}>{f.v}</dd>
                </Fragment>
              ))}
            </dl>
            <div
              style={css(
                'padding: 14px 18px; border-bottom: 1px solid #232731; display: flex; flex-direction: column; gap: 8px',
              )}
            >
              <h3
                style={css(
                  'margin: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2',
                )}
              >
                MÔ TẢ
              </h3>
              <p
                style={css(
                  'margin: 0; font-size: 13px; line-height: 1.55; color: #C9CED8; white-space: pre-line',
                )}
              >
                {v.sel.desc}
              </p>
            </div>
            {v.sel.hasSubs && (
              <div
                style={css(
                  'padding: 14px 18px; border-bottom: 1px solid #232731; display: flex; flex-direction: column; gap: 6px',
                )}
              >
                <h3
                  style={css(
                    'margin: 0 0 2px; font-size: 12px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2',
                  )}
                >
                  SUB-TASK · {v.sel.subInfo}
                </h3>
                {v.sel.subs.map((sb) => (
                  <button
                    key={sb.key}
                    type="button"
                    onClick={sb.open}
                    style={css(
                      'display: flex; align-items: center; gap: 8px; padding: 6px 8px; margin: 0 -8px; border-radius: 8px; background: transparent; border: 0; text-align: left; font: inherit; color: #C9CED8; cursor: pointer',
                    )}
                  >
                    <span style={css(sb.dotStyle)}></span>
                    <span
                      style={css("font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #9CC2FF")}
                    >
                      {sb.key}
                    </span>
                    <span
                      style={css(
                        'flex: 1; min-width: 0; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                      )}
                    >
                      {sb.title}
                    </span>
                    <span style={css(sb.agentStyle)}>{sb.agent}</span>
                  </button>
                ))}
              </div>
            )}
            <div style={css('padding: 14px 18px 18px; display: flex; flex-direction: column; gap: 10px')}>
              <h3
                style={css(
                  'margin: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2',
                )}
              >
                AGENT
              </h3>
              {v.sel.noRun && (
                <p style={css('margin: 0; font-size: 13px; color: #8A93A2')}>
                  Chưa có lần chạy agent nào cho ticket này.
                </p>
              )}
              {v.sel.runs.map((r, runIndex) => (
                <div
                  key={runIndex}
                  style={css(
                    'border: 1px solid #2A2F3A; border-radius: 12px; background: #12141A; overflow: hidden',
                  )}
                >
                  <div
                    style={css(
                      'padding: 9px 12px; display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: #A0A8B6; border-bottom: 1px solid #232731',
                    )}
                  >
                    <span>{r.head}</span>
                    <span style={css("font-family: 'JetBrains Mono', monospace")}>{r.total}</span>
                  </div>
                  {r.phases.map((p, phaseIndex) => (
                    <div
                      key={phaseIndex}
                      style={css(
                        'padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; border-top: 1px solid #1E222B',
                      )}
                    >
                      <div style={css('display: flex; align-items: center; gap: 8px')}>
                        {p.look ? (
                          <Chibi
                            role={p.look.role}
                            mood={p.look.mood}
                            tired={p.look.tired}
                            size={30}
                            decorative
                          />
                        ) : (
                          <span style={css(p.dotStyle)}></span>
                        )}
                        <span style={css('font-size: 13px; font-weight: 600')}>{p.name}</span>
                        <span style={css('font-size: 12px; color: #A0A8B6')}>{p.model}</span>
                        <span style={css(p.pillStyle)}>{p.label}</span>
                      </div>
                      <div
                        style={css(
                          "display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #A0A8B6",
                        )}
                      >
                        <span>{p.time}</span>
                        <span>{p.tokens}</span>
                        <span>{p.cost}</span>
                      </div>
                      {p.hasError && <div style={css('font-size: 12px; color: #FF8F8F')}>{p.error}</div>}
                      {p.canOpen && (
                        <button
                          type="button"
                          onClick={p.openSession}
                          style={css(
                            'align-self: flex-start; display: inline-flex; align-items: center; height: 30px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer',
                          )}
                        >
                          Mở session
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>
      <JumpNav targets={JUMP_TARGETS} />
    </PageMain>
  );
}
