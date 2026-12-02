import { Fragment } from 'react';
import { Link } from 'react-router';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { JumpNav } from '../../components/JumpNav';
import { PageMain } from '../../components/PageMain';
import { SortSelect } from '../../components/SortSelect';
import { css } from '../../lib/css';
import type { TasksView } from './tasks.view';

/** Markup of design/prototype/Tasks.dc.html, generated with scripts/dc-to-jsx.mjs and wired to the view. */
export function TasksContent({ v }: { v: TasksView }) {
  return (
    <PageMain>
      <header
        style={css(
          'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px',
        )}
      >
        <div>
          <h1 style={css('margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.02em')}>
            Việc cá nhân &amp; Plan
          </h1>
          <p style={css('margin: 6px 0 0; font-size: 14px; color: #A0A8B6')}>
            Gom task theo group · mỗi task một plan Purpose/Problem-driven + PDCA · session đề xuất, bạn duyệt
          </p>
        </div>
        <div style={css('display: flex; flex-wrap: wrap; gap: 8px')}>
          <span
            style={css(
              'display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 14px; border-radius: 999px; background: rgba(76,195,138,0.10); border: 1px solid rgba(76,195,138,0.35); font-size: 12px; font-weight: 600; color: #5FD49C',
            )}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M22 12H2 M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z M6 16h.01 M10 16h.01"></path>
            </svg>
            Chỉ lưu trên máy · SQLite local
          </span>
          {v.stats.map((sx, i0) => (
            <Fragment key={i0}>
              <span
                style={css(
                  'display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 14px; border-radius: 999px; background: #161920; border: 1px solid #262A33; font-size: 13px; color: #A0A8B6',
                )}
              >
                <span
                  style={css("font-family: 'JetBrains Mono', monospace; font-weight: 700; color: #E7E9EE")}
                >
                  {sx.value}
                </span>
                {sx.label}
              </span>
            </Fragment>
          ))}
        </div>
      </header>
      <div style={css('display: flex; flex-wrap: wrap; gap: 22px; align-items: flex-start')}>
        <section
          aria-labelledby="groups-title"
          style={css('flex: 1 1 320px; min-width: 0; display: flex; flex-direction: column; gap: 14px')}
        >
          <div
            style={css(
              'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px',
            )}
          >
            <h2
              id="groups-title"
              style={css(
                'margin: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #8A93A2',
              )}
            >
              Group &amp; task
            </h2>
            <div style={css('display: flex; align-items: flex-end; gap: 8px')}>
              <SortSelect
                ariaLabel="Sắp xếp task"
                value={v.tsort.value}
                options={v.tsort.options}
                onChange={v.tsort.onChange}
                size="regular"
              />
              <button
                type="button"
                onClick={v.toggleNewGroup}
                style={css(
                  'height: 36px; padding: 0 12px; border-radius: 10px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 6px; cursor: pointer; box-shadow: 0 10px 24px -12px rgba(91,155,255,0.8)',
                )}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 5v14M5 12h14"></path>
                </svg>
                Tạo group
              </button>
            </div>
          </div>
          {v.showNewGroup && (
            <>
              <div
                style={css(
                  'background: linear-gradient(180deg, #1A1E27 0%, #15181F 100%); border: 1px solid #3A4A66; border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 0 0 3px rgba(91,155,255,0.12)',
                )}
              >
                <label htmlFor="new-group" style={css('font-size: 12px; color: #A0A8B6')}>
                  Tên group
                </label>
                <input
                  id="new-group"
                  type="text"
                  value={v.newGroup}
                  onChange={(event) => v.onNewGroup(event.target.value)}
                  placeholder="VD: Phòng Kỹ thuật, Mission Q1…"
                  style={css(
                    'height: 40px; padding: 0 12px; border-radius: 10px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 14px; box-sizing: border-box',
                  )}
                />
                <div style={css('display: flex; gap: 8px; align-items: center; flex-wrap: wrap')}>
                  <label htmlFor="new-group-kind" style={css('font-size: 12px; color: #A0A8B6')}>
                    Loại
                  </label>
                  <select
                    id="new-group-kind"
                    value={v.newGroupKind}
                    onChange={(event) => v.onKind(event.target.value)}
                    style={css(
                      'height: 40px; padding: 0 10px; border-radius: 10px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px',
                    )}
                  >
                    <option value="Department">Department</option>
                    <option value="Mission">Mission</option>
                    <option value="Cá nhân">Cá nhân</option>
                    <option value="Khác">Khác</option>
                  </select>
                  <button
                    type="button"
                    onClick={v.addGroup}
                    style={css(
                      'margin-left: auto; height: 40px; padding: 0 14px; border-radius: 10px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer',
                    )}
                  >
                    Tạo
                  </button>
                </div>
              </div>
            </>
          )}
          {v.groups.map((g, i1) => (
            <Fragment key={i1}>
              <div style={css(g.cardStyle)}>
                <div style={css('display: flex; align-items: center; gap: 12px; padding: 14px 14px 12px')}>
                  <span style={css(g.avatarStyle)}>
                    <svg
                      width="17"
                      height="17"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d={g.icon}></path>
                    </svg>
                  </span>
                  <div style={css('flex: 1; min-width: 0')}>
                    <div
                      title={g.name}
                      style={css(
                        'font-size: 14px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                      )}
                    >
                      {g.name}
                    </div>
                    <div style={css('display: flex; align-items: center; gap: 8px; margin-top: 3px')}>
                      <span style={css(g.kindStyle)}>{g.kind}</span>
                      <span style={css('font-size: 11px; color: #8A93A2')}>{g.count}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={g.toggle}
                    aria-label={g.toggleLabel}
                    aria-expanded={g.expanded}
                    style={css(
                      'width: 36px; height: 36px; border-radius: 9px; background: transparent; border: 1px solid #2A2F3A; color: #A0A8B6; display: flex; align-items: center; justify-content: center; cursor: pointer',
                    )}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d={g.chevron}></path>
                    </svg>
                  </button>
                </div>
                {g.open && (
                  <>
                    <div style={css('display: flex; flex-direction: column; gap: 8px; padding: 0 12px 12px')}>
                      {g.tasks.map((t, i2) => (
                        <Fragment key={i2}>
                          <button
                            type="button"
                            onClick={t.pick}
                            aria-pressed={t.pressed}
                            style={css(t.style)}
                          >
                            <span style={css('display: flex; align-items: center; gap: 8px')}>
                              <span style={css(t.dotStyle)}></span>
                              <span
                                title={t.title}
                                style={css(
                                  'flex: 1; min-width: 0; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                                )}
                              >
                                {t.title}
                              </span>
                              <span
                                style={css(
                                  "font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #8A93A2",
                                )}
                              >
                                {t.due}
                              </span>
                            </span>
                            <span
                              style={css('display: flex; align-items: center; gap: 8px; margin-top: 8px')}
                            >
                              <span style={css(t.planStyle)}>{t.planLabel}</span>
                              <span
                                style={css(
                                  'flex: 1; height: 4px; border-radius: 999px; background: #2A2F3A; overflow: hidden',
                                )}
                              >
                                <span style={css(t.barStyle)}></span>
                              </span>
                              <span
                                style={css(
                                  "font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #A0A8B6",
                                )}
                              >
                                {t.pct}
                              </span>
                            </span>
                          </button>
                        </Fragment>
                      ))}
                      {g.pg.show && (
                        <>
                          <div
                            style={css(
                              'display: flex; align-items: center; justify-content: space-between; gap: 8px',
                            )}
                          >
                            <span style={css('font-size: 11px; color: #8A93A2')}>Task {g.pg.info}</span>
                            <div style={css('display: flex; gap: 4px')}>
                              <button
                                type="button"
                                onClick={g.pg.prev}
                                aria-label="Trang trước"
                                style={css(g.pg.prevStyle)}
                              >
                                ‹
                              </button>
                              {g.pg.pages.map((pp, i3) => (
                                <Fragment key={i3}>
                                  <button
                                    type="button"
                                    onClick={pp.pick}
                                    aria-current={pp.current}
                                    aria-label={`Trang ${pp.label}`}
                                    style={css(pp.style)}
                                  >
                                    {pp.label}
                                  </button>
                                </Fragment>
                              ))}
                              <button
                                type="button"
                                onClick={g.pg.next}
                                aria-label="Trang sau"
                                style={css(g.pg.nextStyle)}
                              >
                                ›
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                      {g.isAdding && (
                        <>
                          <div style={css('display: flex; gap: 8px')}>
                            <label
                              htmlFor="new-task"
                              style={css(
                                'position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)',
                              )}
                            >
                              Tên task mới
                            </label>
                            <input
                              id="new-task"
                              type="text"
                              value={v.newTask}
                              onChange={(event) => v.onNewTask(event.target.value)}
                              placeholder="Tên task…"
                              style={css(
                                'flex: 1; min-width: 0; height: 38px; padding: 0 10px; border-radius: 9px; background: #0D0F13; border: 1px solid #3A4A66; color: #E7E9EE; font: inherit; font-size: 13px; box-sizing: border-box',
                              )}
                            />
                            <button
                              type="button"
                              onClick={g.addTask}
                              style={css(
                                'height: 38px; padding: 0 12px; border-radius: 9px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer',
                              )}
                            >
                              Thêm
                            </button>
                          </div>
                        </>
                      )}
                      {g.notAdding && (
                        <>
                          <button
                            type="button"
                            onClick={g.startAdd}
                            style={css(
                              'height: 36px; border-radius: 9px; background: transparent; border: 1px dashed #343A47; color: #A0A8B6; font: inherit; font-size: 13px; cursor: pointer',
                            )}
                          >
                            + Thêm task vào group
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            </Fragment>
          ))}
        </section>
        <section
          aria-labelledby="plan-title"
          style={css('flex: 2 1 660px; min-width: 0; display: flex; flex-direction: column; gap: 18px')}
        >
          {v.sel.none && (
            <div
              id="plan-title"
              style={css(
                'font-size: 12px; color: #8A93A2; padding: 10px; border-radius: 9px; border: 1px dashed #343A47',
              )}
            >
              {v.emptyText}
            </div>
          )}
          {v.sel.some && (
            <>
              <div
                style={css(
                  'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 18px 20px; display: flex; flex-direction: column; gap: 14px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
                )}
              >
                <div
                  style={css('display: flex; align-items: center; gap: 8px; font-size: 12px; color: #8A93A2')}
                >
                  <span style={css(v.sel.groupDot)}></span>
                  {v.sel.groupName}
                  <span aria-hidden="true">›</span>
                  <span>Task</span>
                </div>
                <div
                  style={css(
                    'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px',
                  )}
                >
                  <h2
                    id="plan-title"
                    style={css('margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.01em')}
                  >
                    {v.sel.title}
                  </h2>
                  {v.sel.hasPlan && (
                    <>
                      <div style={css('display: flex; flex-wrap: wrap; gap: 8px')}>
                        <label
                          className="dc-file"
                          title="Thay khung và vòng PDCA bằng nội dung file .md (vd. bản Xuất .md đã sửa) · tạo một phiên bản mới, hoàn tác được"
                          style={css(
                            'position: relative; height: 38px; padding: 0 14px; border-radius: 10px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 500; display: flex; align-items: center; gap: 6px; cursor: pointer; box-sizing: border-box',
                          )}
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12"></path>
                          </svg>
                          Nhập .md
                          <input
                            type="file"
                            accept=".md,.markdown,.txt"
                            onChange={v.importPlan}
                            aria-label="Nhập .md — chọn file plan"
                            style={css(
                              'position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden',
                            )}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={v.toggleMd}
                          style={css(
                            'height: 38px; padding: 0 14px; border-radius: 10px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 500; display: flex; align-items: center; gap: 6px; cursor: pointer',
                          )}
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5 M12 15V3"></path>
                          </svg>
                          {v.mdButton}
                        </button>
                      </div>
                    </>
                  )}
                </div>
                {v.sel.hasPlan && (
                  <>
                    <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 12px')}>
                      <span
                        style={css(v.tplChip.style)}
                        title="Template được chọn khi tạo plan, không đổi sau khi tạo"
                      >
                        Template · {v.tplChip.label}
                      </span>
                      <span style={css('font-size: 12px; color: #A0A8B6')}>
                        + PDCA · Chu kỳ{' '}
                        <span style={css("font-family: 'JetBrains Mono', monospace; color: #E7E9EE")}>
                          {v.sel.cycle}
                        </span>{' '}
                        · Hạn{' '}
                        <span style={css("font-family: 'JetBrains Mono', monospace; color: #E7E9EE")}>
                          {v.sel.due}
                        </span>
                      </span>
                      <span
                        style={css(
                          'display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: 999px; background: #1B1F28; border: 1px solid #2A2F3A; font-size: 12px; color: #C9CED8',
                        )}
                      >
                        Phiên bản{' '}
                        <span
                          style={css(
                            "font-family: 'JetBrains Mono', monospace; font-weight: 700; color: #E7E9EE",
                          )}
                        >
                          {v.sel.version}
                        </span>
                      </span>
                      <span style={css(v.sessionChip.style)}>
                        <span style={css(v.sessionChip.dot)}></span>
                        {v.sessionChip.label}
                      </span>
                      <Link to="/agents" style={css('font-size: 12px; text-decoration: none')}>
                        Chat trong session →
                      </Link>
                    </div>
                  </>
                )}
              </div>
              {v.importNote.show && (
                <>
                  <div
                    role="alert"
                    style={css(
                      'display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 10px; background: rgba(242,179,61,0.10); border: 1px solid rgba(242,179,61,0.45); font-size: 12px; color: #F2D08A',
                    )}
                  >
                    <span style={css('flex: 1; min-width: 200px')}>⚠ {v.importNote.text}</span>
                    <button
                      type="button"
                      onClick={v.importNote.close}
                      style={css(
                        'height: 32px; padding: 0 12px; border-radius: 8px; background: transparent; border: 1px solid rgba(242,179,61,0.45); color: #F2D08A; font: inherit; font-size: 12px; cursor: pointer',
                      )}
                    >
                      Đóng
                    </button>
                  </div>
                </>
              )}
              {v.showMdPanel && (
                <>
                  <div
                    style={css(
                      'background: #0A0B0E; border: 1px solid #2F3542; border-radius: 14px; overflow: hidden',
                    )}
                  >
                    <div
                      style={css(
                        'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; border-bottom: 1px solid #232731; background: #12141A',
                      )}
                    >
                      <span
                        style={css(
                          "font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF",
                        )}
                      >
                        {v.mdFile}
                      </span>
                      <div style={css('display: flex; gap: 8px')}>
                        <button
                          type="button"
                          style={css(
                            'height: 32px; padding: 0 12px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; cursor: pointer',
                          )}
                          onClick={v.copyMd}
                        >
                          Sao chép
                        </button>
                        <button
                          type="button"
                          style={css(
                            'height: 32px; padding: 0 12px; border-radius: 8px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer',
                          )}
                          onClick={v.downloadMd}
                        >
                          Tải về máy (.md)
                        </button>
                      </div>
                    </div>
                    <pre
                      style={css(
                        "margin: 0; padding: 14px 16px; max-height: 320px; overflow: auto; font-family: 'JetBrains Mono', monospace; font-size: 12px; line-height: 1.6; color: #C9CED8; white-space: pre-wrap",
                      )}
                    >
                      {v.mdText}
                    </pre>
                  </div>
                </>
              )}
              {v.sel.noPlan && (
                <>
                  <div style={css('display: flex; flex-direction: column; gap: 14px')}>
                    <div
                      style={css(
                        'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 18px 20px; display: flex; flex-direction: column; gap: 14px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
                      )}
                    >
                      <div
                        style={css(
                          'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px',
                        )}
                      >
                        <div>
                          <h3 style={css('margin: 0; font-size: 15px; font-weight: 600')}>Việc đơn</h3>
                          <div style={css('font-size: 12px; color: #8A93A2; margin-top: 3px')}>
                            Không cần plan · chỉ theo dõi trạng thái, ghi chú và checklist
                          </div>
                        </div>
                        <div
                          role="radiogroup"
                          aria-label="Trạng thái việc"
                          style={css(
                            'display: flex; gap: 4px; background: #0D0F13; border: 1px solid #232731; border-radius: 10px; padding: 4px',
                          )}
                        >
                          {v.plainTabs.map((pt, i4) => (
                            <Fragment key={i4}>
                              <button
                                type="button"
                                role="radio"
                                aria-checked={pt.checked}
                                onClick={pt.pick}
                                style={css(pt.style)}
                              >
                                {pt.label}
                              </button>
                            </Fragment>
                          ))}
                        </div>
                      </div>
                      <label htmlFor="plain-note" style={css('font-size: 12px; color: #A0A8B6')}>
                        Ghi chú
                      </label>
                      <textarea
                        id="plain-note"
                        value={v.plainNote}
                        onChange={(event) => v.onPlainNote(event.target.value)}
                        rows={3}
                        placeholder="Ghi chú nhanh cho việc này…"
                        style={css(
                          'width: 100%; min-height: 80px; padding: 12px; border-radius: 12px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 14px; line-height: 1.5; resize: vertical; box-sizing: border-box',
                        )}
                      ></textarea>
                      <div>
                        <div style={css('font-size: 12px; color: #A0A8B6; margin-bottom: 8px')}>
                          Checklist{' '}
                          <span style={css("font-family: 'JetBrains Mono', monospace; color: #E7E9EE")}>
                            {v.plainCheckCount}
                          </span>
                        </div>
                        <ul
                          style={css(
                            'list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px',
                          )}
                        >
                          {v.plainChecks.map((ck, i5) => (
                            <Fragment key={i5}>
                              <li
                                style={css(
                                  'display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 9px; background: #1B1F28; border: 1px solid #2A2F3A',
                                )}
                              >
                                <button
                                  type="button"
                                  onClick={ck.toggle}
                                  aria-pressed={ck.pressed}
                                  aria-label={ck.aria}
                                  style={css(ck.boxStyle)}
                                >
                                  {ck.mark}
                                </button>
                                <span style={css(ck.textStyle)}>{ck.text}</span>
                              </li>
                            </Fragment>
                          ))}
                        </ul>
                        <div style={css('display: flex; gap: 8px; margin-top: 8px')}>
                          <input
                            type="text"
                            value={v.checkText}
                            onChange={(event) => v.onCheckText(event.target.value)}
                            aria-label="Mục checklist mới"
                            placeholder="Thêm mục checklist…"
                            style={css(
                              'flex: 1; min-width: 0; height: 38px; padding: 0 10px; border-radius: 9px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; box-sizing: border-box',
                            )}
                          />
                          <button
                            type="button"
                            onClick={v.addCheck}
                            style={css(
                              'height: 38px; padding: 0 12px; border-radius: 9px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 13px; cursor: pointer',
                            )}
                          >
                            Thêm
                          </button>
                        </div>
                      </div>
                    </div>
                    <div
                      style={css(
                        'display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 12px 16px; border-radius: 12px; border: 1px dashed #343A47; background: #12141A',
                      )}
                    >
                      <span
                        style={css(
                          'flex: 1; min-width: 220px; font-size: 13px; color: #A0A8B6; line-height: 1.5',
                        )}
                      >
                        Việc này cần theo dõi lâu dài hoặc đo kết quả? Có thể thêm plan bất cứ lúc nào, không
                        bắt buộc.
                      </span>
                      <button
                        type="button"
                        onClick={v.createPurpose}
                        style={css(
                          'height: 36px; padding: 0 12px; border-radius: 9px; background: transparent; border: 1px solid #343A47; color: #C9CED8; font: inherit; font-size: 12px; cursor: pointer',
                        )}
                      >
                        + Tạo plan theo template Purpose-driven
                      </button>
                      <button
                        type="button"
                        onClick={v.createProblem}
                        style={css(
                          'height: 36px; padding: 0 12px; border-radius: 9px; background: transparent; border: 1px solid #343A47; color: #C9CED8; font: inherit; font-size: 12px; cursor: pointer',
                        )}
                      >
                        + Tạo plan theo template Problem-driven
                      </button>
                      <label
                        className="dc-file"
                        title="Tạo plan từ file .md: bản Xuất .md của Dev Cockpit, hoặc file markdown có mục khung và danh sách việc"
                        style={css(
                          'position: relative; height: 36px; padding: 0 12px; border-radius: 9px; background: transparent; border: 1px solid #343A47; color: #C9CED8; font: inherit; font-size: 12px; cursor: pointer; display: inline-flex; align-items: center; box-sizing: border-box',
                        )}
                      >
                        + Nhập plan có sẵn (.md)
                        <input
                          type="file"
                          accept=".md,.markdown,.txt"
                          onChange={v.importPlan}
                          aria-label="+ Nhập plan có sẵn (.md) — chọn file plan"
                          style={css(
                            'position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden',
                          )}
                        />
                      </label>
                    </div>
                  </div>
                </>
              )}
              {v.sel.hasPlan && (
                <>
                  <div
                    id="sec-frame"
                    style={css(
                      'display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px',
                    )}
                  >
                    {v.frame.map((f, i6) => (
                      <Fragment key={i6}>
                        <div style={css(f.style)}>
                          <div
                            style={css('display: flex; align-items: center; gap: 8px; margin-bottom: 8px')}
                          >
                            <span style={css(f.numStyle)}>{f.num}</span>
                            <span
                              style={css(
                                'font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #A0A8B6',
                              )}
                            >
                              {f.label}
                            </span>
                          </div>
                          {f.isText && (
                            <>
                              <div style={css(f.textStyle)}>{f.text}</div>
                            </>
                          )}
                          {f.isBullets && (
                            <>
                              <ul
                                style={css(
                                  'margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.6; color: #E7E9EE',
                                )}
                              >
                                {f.bullets.map((bl, i7b) => (
                                  <Fragment key={i7b}>
                                    <li>{bl}</li>
                                  </Fragment>
                                ))}
                              </ul>
                            </>
                          )}
                          {f.isList && (
                            <>
                              <ol
                                style={css(
                                  'margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.6; color: #E7E9EE',
                                )}
                              >
                                {f.list.map((li, i7) => (
                                  <Fragment key={i7}>
                                    <li>{li}</li>
                                  </Fragment>
                                ))}
                              </ol>
                            </>
                          )}
                        </div>
                      </Fragment>
                    ))}
                  </div>
                  <div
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
                        <h3 id="sec-pdca" style={css('margin: 0; font-size: 15px; font-weight: 600')}>
                          Vòng PDCA · chu kỳ {v.sel.cycle}
                        </h3>
                        <div style={css('font-size: 12px; color: #8A93A2; margin-top: 3px')}>
                          Bấm vòng tròn để đổi trạng thái · bấm nội dung để sửa · × để xóa · mỗi thay đổi tạo
                          một phiên bản
                        </div>
                      </div>
                      <div style={css('display: flex; align-items: center; gap: 10px')}>
                        <span style={css('font-size: 12px; color: #A0A8B6')}>
                          Tiến độ{' '}
                          <span style={css("font-family: 'JetBrains Mono', monospace; color: #E7E9EE")}>
                            {v.sel.pct}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={v.proposeCycle}
                          style={css(
                            'height: 34px; padding: 0 12px; border-radius: 9px; background: transparent; border: 1px dashed #4A5160; color: #C9CED8; font: inherit; font-size: 12px; cursor: pointer',
                          )}
                        >
                          Mở chu kỳ mới (tùy chọn)
                        </button>
                      </div>
                    </div>
                    {v.itemError.show && (
                      <>
                        <div
                          role="alert"
                          style={css(
                            'display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0 18px 12px; padding: 10px 12px; border-radius: 10px; background: rgba(242,179,61,0.10); border: 1px solid rgba(242,179,61,0.45); font-size: 12px; color: #F2D08A',
                          )}
                        >
                          <span style={css('flex: 1; min-width: 200px')}>⚠ {v.itemError.text}</span>
                          <button
                            type="button"
                            onClick={v.itemError.close}
                            style={css(
                              'height: 32px; padding: 0 12px; border-radius: 8px; background: transparent; border: 1px solid rgba(242,179,61,0.45); color: #F2D08A; font: inherit; font-size: 12px; cursor: pointer',
                            )}
                          >
                            Đóng
                          </button>
                        </div>
                      </>
                    )}
                    <div
                      style={css(
                        'overflow-x: auto; border-top: 1px solid #232731; background-color: #0D0F13; background-image: radial-gradient(rgba(255,255,255,0.075) 1px, transparent 1.3px); background-size: 22px 22px',
                      )}
                    >
                      <div
                        style={css('position: relative; width: 760px; margin: 0 auto; padding: 18px 0 6px')}
                      >
                        <div
                          style={css(
                            'display: grid; grid-template-columns: repeat(4, 164px); column-gap: 32px; padding: 0 6px; align-items: stretch',
                          )}
                        >
                          {v.pdca.map((ph, i8) => (
                            <Fragment key={i8}>
                              <div style={css(ph.cardStyle)}>
                                <div style={css('display: flex; align-items: center; gap: 8px')}>
                                  <span style={css(ph.avatarStyle)}>{ph.letter}</span>
                                  <span style={css('min-width: 0')}>
                                    <span style={css('display: block; font-size: 13px; font-weight: 700')}>
                                      {ph.name}
                                    </span>
                                    <span
                                      style={css(
                                        'display: block; font-size: 10px; color: #8A93A2; margin-top: 1px',
                                      )}
                                    >
                                      {ph.vn}
                                    </span>
                                  </span>
                                </div>
                                <span style={css(ph.chipStyle)}>{ph.state}</span>
                                <ul
                                  style={css(
                                    'list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px',
                                  )}
                                >
                                  {ph.items.map((it, i9) => (
                                    <Fragment key={i9}>
                                      <li style={css(it.rowStyle)}>
                                        {it.isEditing && (
                                          <>
                                            <span
                                              style={css(
                                                'display: flex; flex-direction: column; gap: 6px; width: 100%',
                                              )}
                                            >
                                              <input
                                                type="text"
                                                value={v.editText}
                                                onChange={(event) => v.onEditText(event.target.value)}
                                                aria-label="Sửa nội dung mục"
                                                style={css(
                                                  'width: 100%; height: 32px; padding: 0 8px; border-radius: 7px; background: #0D0F13; border: 1px solid #5B9BFF; color: #E7E9EE; font: inherit; font-size: 12px; box-sizing: border-box',
                                                )}
                                              />
                                              <span style={css('display: flex; gap: 6px')}>
                                                <button
                                                  type="button"
                                                  onClick={v.saveEdit}
                                                  style={css(
                                                    'height: 28px; padding: 0 10px; border-radius: 6px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 11px; font-weight: 600; cursor: pointer',
                                                  )}
                                                >
                                                  Lưu
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={v.cancelEdit}
                                                  style={css(
                                                    'height: 28px; padding: 0 10px; border-radius: 6px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 11px; cursor: pointer',
                                                  )}
                                                >
                                                  Hủy
                                                </button>
                                              </span>
                                            </span>
                                          </>
                                        )}
                                        {it.notEditing && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={it.cycle}
                                              aria-label={it.statusAria}
                                              style={css(it.markStyle)}
                                            >
                                              {it.mark}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={it.edit}
                                              aria-label={it.editAria}
                                              title={it.text}
                                              style={css(it.textStyle)}
                                            >
                                              <span
                                                style={css(
                                                  'display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; overflow-wrap: anywhere',
                                                )}
                                              >
                                                {it.text}
                                              </span>
                                              {it.isNew && (
                                                <>
                                                  {' '}
                                                  <span
                                                    style={css(
                                                      'display: inline-block; margin-top: 3px; font-size: 9px; font-weight: 700; letter-spacing: 0.06em; padding: 1px 5px; border-radius: 4px; background: rgba(91,155,255,0.2); color: #9CC2FF',
                                                    )}
                                                  >
                                                    MỚI
                                                  </span>
                                                </>
                                              )}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={it.remove}
                                              aria-label={it.removeAria}
                                              style={css(
                                                'width: 20px; height: 20px; flex-shrink: 0; border-radius: 5px; background: transparent; border: 0; color: #6B7385; font: inherit; font-size: 14px; line-height: 1; cursor: pointer',
                                              )}
                                            >
                                              ×
                                            </button>
                                          </>
                                        )}
                                      </li>
                                    </Fragment>
                                  ))}
                                </ul>
                                {ph.isAdding && (
                                  <>
                                    <span
                                      style={css(
                                        'margin-top: auto; display: flex; flex-direction: column; gap: 6px',
                                      )}
                                    >
                                      <input
                                        type="text"
                                        value={v.addText}
                                        onChange={(event) => v.onAddText(event.target.value)}
                                        aria-label="Nội dung mục mới"
                                        placeholder="Mục mới…"
                                        style={css(
                                          'width: 100%; height: 32px; padding: 0 8px; border-radius: 7px; background: #0D0F13; border: 1px solid #5B9BFF; color: #E7E9EE; font: inherit; font-size: 12px; box-sizing: border-box',
                                        )}
                                      />
                                      <span style={css('display: flex; gap: 6px')}>
                                        <button
                                          type="button"
                                          onClick={v.saveAdd}
                                          style={css(
                                            'height: 28px; padding: 0 10px; border-radius: 6px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 11px; font-weight: 600; cursor: pointer',
                                          )}
                                        >
                                          Thêm
                                        </button>
                                        <button
                                          type="button"
                                          onClick={v.cancelAdd}
                                          style={css(
                                            'height: 28px; padding: 0 10px; border-radius: 6px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 11px; cursor: pointer',
                                          )}
                                        >
                                          Hủy
                                        </button>
                                      </span>
                                    </span>
                                  </>
                                )}
                                {ph.notAdding && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={ph.startAdd}
                                      style={css(
                                        'margin-top: auto; height: 30px; border-radius: 8px; background: transparent; border: 1px dashed #343A47; color: #8A93A2; font: inherit; font-size: 12px; cursor: pointer',
                                      )}
                                    >
                                      + Thêm mục
                                    </button>
                                  </>
                                )}
                              </div>
                            </Fragment>
                          ))}
                        </div>
                        {v.arrows.map((ar, i10) => (
                          <Fragment key={i10}>
                            <svg
                              aria-hidden="true"
                              width="32"
                              height="12"
                              viewBox="0 0 32 12"
                              style={css(ar.pos)}
                            >
                              <path d="M 2 6 L 24 6" style={css(ar.line)}></path>
                              <path d="M 22 1 L 30 6 L 22 11 Z" style={css(ar.head)}></path>
                            </svg>
                          </Fragment>
                        ))}
                        <svg
                          aria-hidden="true"
                          width="760"
                          height="46"
                          viewBox="0 0 760 46"
                          style={css('display: block; overflow: visible')}
                        >
                          <path
                            d="M 672 4 C 672 30, 662 34, 632 34 L 118 34 C 98 34, 88 30, 88 14"
                            style={css(
                              'fill: none; stroke: #4CC38A; stroke-width: 2; stroke-dasharray: 6 8; stroke-linecap: round; animation: dcflow 1.4s linear infinite; opacity: 0.8',
                            )}
                          ></path>
                          <path
                            d="M 82 16 L 88 6 L 94 16 Z"
                            style={css('fill: #4CC38A; opacity: 0.8')}
                          ></path>
                        </svg>
                        <div
                          style={css(
                            'position: absolute; left: 320px; bottom: 2px; width: 120px; text-align: center; font-size: 11px; color: #5FD49C; background: #0D0F13; padding: 0 6px; box-sizing: border-box',
                          )}
                        >
                          chu kỳ tiếp theo
                        </div>
                      </div>
                    </div>
                  </div>
                  {v.hasProposal && (
                    <>
                      <div
                        style={css(
                          'background: linear-gradient(180deg, rgba(155,140,255,0.10) 0%, rgba(155,140,255,0.03) 100%), #15171E; border: 1px solid rgba(179,166,255,0.55); border-radius: 14px; padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; box-shadow: 0 0 0 3px rgba(155,140,255,0.12), 0 18px 40px -20px rgba(155,140,255,0.45)',
                        )}
                      >
                        <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 10px')}>
                          <span
                            style={css(
                              'width: 34px; height: 34px; border-radius: 10px; display: flex; align-items: center; justify-content: center; color: #C9B8FF; background: rgba(155,140,255,0.16); border: 1px solid rgba(179,166,255,0.45); animation: dcpulsep 1.8s ease-out infinite',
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
                              <path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"></path>
                            </svg>
                          </span>
                          <div style={css('flex: 1; min-width: 200px')}>
                            <div style={css('font-size: 14px; font-weight: 700')}>{v.prop.title}</div>
                            <div style={css('font-size: 12px; color: #A0A8B6; margin-top: 2px')}>
                              {v.prop.sub}
                            </div>
                          </div>
                          <span
                            style={css(
                              'font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 999px; color: #C9B8FF; background: rgba(155,140,255,0.16)',
                            )}
                          >
                            Chờ bạn duyệt
                          </span>
                        </div>
                        {v.prop.stale && (
                          <>
                            <div
                              style={css(
                                'display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 10px; background: rgba(242,179,61,0.10); border: 1px solid rgba(242,179,61,0.45); font-size: 12px; color: #F2D08A',
                              )}
                            >
                              <span style={css('flex: 1; min-width: 200px')}>
                                ⚠ Plan đã thay đổi ({v.prop.baseV} → {v.prop.curV}) sau khi session đề xuất.
                                Nên làm mới để session đọc bản mới nhất.
                              </span>
                              <button
                                type="button"
                                onClick={v.prop.refresh}
                                style={css(
                                  'height: 32px; padding: 0 12px; border-radius: 8px; background: #F2B33D; border: 0; color: #0B0D11; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer',
                                )}
                              >
                                Làm mới đề xuất
                              </button>
                            </div>
                          </>
                        )}
                        <div style={css('display: flex; flex-direction: column; gap: 8px')}>
                          {v.prop.rows.map((r, i11) => (
                            <Fragment key={i11}>
                              <div style={css(r.rowStyle)}>
                                <button
                                  type="button"
                                  onClick={r.toggle}
                                  aria-pressed={r.pressed}
                                  aria-label={r.checkAria}
                                  style={css(r.checkStyle)}
                                >
                                  {r.checkMark}
                                </button>
                                <span style={css(r.kindStyle)}>{r.kindLabel}</span>
                                {r.isAdd && (
                                  <>
                                    <select
                                      value={r.phase}
                                      onChange={(event) => r.onPhase(event.target.value)}
                                      aria-label="Pha PDCA"
                                      style={css(
                                        'height: 34px; padding: 0 6px; border-radius: 8px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 12px',
                                      )}
                                    >
                                      <option value="P">Plan</option>
                                      <option value="D">Do</option>
                                      <option value="C">Check</option>
                                      <option value="A">Act</option>
                                    </select>
                                    <input
                                      type="text"
                                      value={r.text}
                                      onChange={(event) => r.onText(event.target.value)}
                                      aria-label="Nội dung đề xuất"
                                      style={css(
                                        'flex: 1; min-width: 160px; height: 34px; padding: 0 10px; border-radius: 8px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; box-sizing: border-box',
                                      )}
                                    />
                                  </>
                                )}
                                {r.isDone && (
                                  <>
                                    <span
                                      style={css(
                                        'flex: 1; min-width: 160px; font-size: 13px; color: #E7E9EE',
                                      )}
                                    >
                                      {r.text}
                                    </span>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={r.remove}
                                  aria-label="Bỏ dòng đề xuất"
                                  style={css(
                                    'width: 30px; height: 30px; border-radius: 7px; background: transparent; border: 1px solid #2A2F3A; color: #8A93A2; font: inherit; font-size: 15px; cursor: pointer',
                                  )}
                                >
                                  ×
                                </button>
                              </div>
                            </Fragment>
                          ))}
                          {v.prop.hasPhase && (
                            <>
                              <div style={css(v.prop.phaseRowStyle)}>
                                <button
                                  type="button"
                                  onClick={v.prop.togglePhase}
                                  aria-pressed={v.prop.phasePressed}
                                  aria-label="Chọn chuyển pha"
                                  style={css(v.prop.phaseCheckStyle)}
                                >
                                  {v.prop.phaseMark}
                                </button>
                                <span
                                  style={css(
                                    'font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; color: #F2B33D; background: rgba(242,179,61,0.14)',
                                  )}
                                >
                                  Chuyển pha
                                </span>
                                <span style={css('font-size: 13px')}>{v.prop.phaseText}</span>
                              </div>
                            </>
                          )}
                        </div>
                        <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 8px')}>
                          <button
                            type="button"
                            onClick={v.prop.addRow}
                            style={css(
                              'height: 36px; padding: 0 12px; border-radius: 9px; background: transparent; border: 1px dashed #4A5160; color: #C9CED8; font: inherit; font-size: 12px; cursor: pointer',
                            )}
                          >
                            + Thêm dòng
                          </button>
                          <span style={css('flex: 1')}></span>
                          <button
                            type="button"
                            onClick={v.prop.dismiss}
                            style={css(
                              'height: 40px; padding: 0 14px; border-radius: 10px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 500; cursor: pointer',
                            )}
                          >
                            Bỏ đề xuất
                          </button>
                          <button
                            type="button"
                            onClick={v.prop.apply}
                            style={css(
                              'height: 40px; padding: 0 16px; border-radius: 10px; background: #B3A6FF; border: 0; color: #0B0D11; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; box-shadow: 0 10px 24px -12px rgba(179,166,255,0.8)',
                            )}
                          >
                            {v.prop.applyLabel}
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                  <div style={css('display: flex; flex-wrap: wrap; gap: 18px; align-items: flex-start')}>
                    <div
                      style={css(
                        'flex: 3 1 380px; min-width: 0; background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 18px 20px; display: flex; flex-direction: column; gap: 14px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
                      )}
                    >
                      <div
                        style={css(
                          'display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap',
                        )}
                      >
                        <h3 id="sec-log" style={css('margin: 0; font-size: 15px; font-weight: 600')}>
                          Nhật ký hằng ngày
                        </h3>
                        <span style={css('font-size: 12px; color: #8A93A2')}>{v.todayLabel}</span>
                      </div>
                      <label
                        htmlFor="daily-log"
                        style={css(
                          'position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)',
                        )}
                      >
                        Hôm nay bạn đã làm gì cho task này
                      </label>
                      <textarea
                        id="daily-log"
                        value={v.log}
                        onChange={(event) => v.onLog(event.target.value)}
                        rows={3}
                        placeholder="Hôm nay bạn đã làm gì? VD: Xong lazy-load lịch sử ván, p50 còn 1,1s"
                        style={css(
                          'width: 100%; min-height: 88px; padding: 12px; border-radius: 12px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 14px; line-height: 1.5; resize: vertical; box-sizing: border-box',
                        )}
                      ></textarea>
                      <div
                        style={css(
                          'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px',
                        )}
                      >
                        <span
                          style={css('font-size: 12px; color: #8A93A2; max-width: 360px; line-height: 1.5')}
                        >
                          {v.sessionChip.hint}
                        </span>
                        <button type="button" onClick={v.submitLog} style={css(v.submitStyle)}>
                          {v.submitLabel}
                        </button>
                      </div>
                      <div style={css('display: flex; flex-wrap: wrap; align-items: flex-end; gap: 8px')}>
                        <SortSelect
                          ariaLabel="Sắp xếp nhật ký"
                          value={v.lsort.value}
                          options={v.lsort.options}
                          onChange={v.lsort.onChange}
                        />
                        <DateRangeFilter
                          from={v.lrc.from}
                          to={v.lrc.to}
                          quick={v.lrc.quick}
                          onChange={v.lrc.set}
                        />
                        {v.lrc.active && (
                          <>
                            <span style={css('font-size: 11px; color: #9CC2FF; padding-bottom: 8px')}>
                              {v.lrc.info}
                            </span>
                          </>
                        )}
                      </div>
                      {v.lrc.empty && (
                        <>
                          <div
                            style={css(
                              'font-size: 12px; color: #8A93A2; padding: 10px; border-radius: 9px; border: 1px dashed #343A47',
                            )}
                          >
                            Không có mục nào trong khoảng ngày này.
                          </div>
                        </>
                      )}
                      <ol
                        style={css(
                          'list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; gap: 12px',
                        )}
                      >
                        {v.logs.map((lg, i13) => (
                          <Fragment key={i13}>
                            <li style={css('display: flex; gap: 12px')}>
                              <span
                                style={css(
                                  "width: 46px; flex-shrink: 0; font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #A0A8B6; padding-top: 10px",
                                )}
                              >
                                {lg.date}
                              </span>
                              <div
                                style={css(
                                  'flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px',
                                )}
                              >
                                <div
                                  style={css(
                                    'align-self: flex-start; max-width: 100%; background: #23324D; border-radius: 12px 12px 12px 4px; padding: 9px 12px; font-size: 13px; line-height: 1.5; white-space: pre-line',
                                  )}
                                >
                                  {lg.text}
                                </div>
                                {lg.hasBy && (
                                  <div
                                    style={css(
                                      'background: #1B1F28; border: 1px solid #2A2F3A; border-radius: 10px; padding: 9px 12px',
                                    )}
                                  >
                                    <div
                                      style={css(
                                        'display: flex; align-items: center; gap: 6px; font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: #C9B8FF; margin-bottom: 6px',
                                      )}
                                    >
                                      <svg
                                        width="12"
                                        height="12"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        aria-hidden="true"
                                      >
                                        <path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"></path>
                                      </svg>
                                      {lg.by}
                                    </div>
                                    {lg.changes.map((ch, i14) => (
                                      <Fragment key={i14}>
                                        <div
                                          style={css(
                                            "font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #C9CED8; line-height: 1.7",
                                          )}
                                        >
                                          {ch}
                                        </div>
                                      </Fragment>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </li>
                          </Fragment>
                        ))}
                      </ol>
                      {v.lpg.show && (
                        <>
                          <div
                            style={css(
                              'display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 10px; border-top: 1px solid #232731',
                            )}
                          >
                            <span style={css('font-size: 11px; color: #8A93A2')}>Nhật ký {v.lpg.info}</span>
                            <div style={css('display: flex; gap: 4px')}>
                              <button
                                type="button"
                                onClick={v.lpg.prev}
                                aria-label="Trang trước"
                                style={css(v.lpg.prevStyle)}
                              >
                                ‹
                              </button>
                              {v.lpg.pages.map((pp, i15) => (
                                <Fragment key={i15}>
                                  <button
                                    type="button"
                                    onClick={pp.pick}
                                    aria-current={pp.current}
                                    aria-label={`Trang ${pp.label}`}
                                    style={css(pp.style)}
                                  >
                                    {pp.label}
                                  </button>
                                </Fragment>
                              ))}
                              <button
                                type="button"
                                onClick={v.lpg.next}
                                aria-label="Trang sau"
                                style={css(v.lpg.nextStyle)}
                              >
                                ›
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                    <div
                      style={css(
                        'flex: 2 1 260px; min-width: 0; background: #12141A; border: 1px solid #262A33; border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 12px',
                      )}
                    >
                      <div
                        style={css(
                          'display: flex; align-items: center; justify-content: space-between; gap: 10px',
                        )}
                      >
                        <h3 id="sec-history" style={css('margin: 0; font-size: 15px; font-weight: 600')}>
                          Lịch sử phiên bản
                        </h3>
                        <span style={css('font-size: 11px; color: #8A93A2')}>{v.historyCount}</span>
                      </div>
                      <div style={css('display: flex; flex-wrap: wrap; align-items: flex-end; gap: 8px')}>
                        <SortSelect
                          ariaLabel="Sắp xếp phiên bản"
                          value={v.hsort.value}
                          options={v.hsort.options}
                          onChange={v.hsort.onChange}
                        />
                        <DateRangeFilter
                          from={v.hrc.from}
                          to={v.hrc.to}
                          quick={v.hrc.quick}
                          onChange={v.hrc.set}
                        />
                        {v.hrc.active && (
                          <>
                            <span style={css('font-size: 11px; color: #9CC2FF; padding-bottom: 8px')}>
                              {v.hrc.info}
                            </span>
                          </>
                        )}
                      </div>
                      {v.hrc.empty && (
                        <>
                          <div
                            style={css(
                              'font-size: 12px; color: #8A93A2; padding: 10px; border-radius: 9px; border: 1px dashed #343A47',
                            )}
                          >
                            Không có mục nào trong khoảng ngày này.
                          </div>
                        </>
                      )}
                      <ol
                        style={css(
                          'position: relative; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px',
                        )}
                      >
                        <li
                          aria-hidden="true"
                          style={css(
                            'position: absolute; left: 5px; top: 6px; bottom: 6px; width: 2px; border-radius: 2px; background: #2A2F3A',
                          )}
                        ></li>
                        {v.history.map((hv, i17) => (
                          <Fragment key={i17}>
                            <li style={css('position: relative; display: flex; gap: 12px')}>
                              <span style={css(hv.dotStyle)}></span>
                              <div style={css('flex: 1; min-width: 0')}>
                                <div
                                  style={css(
                                    'display: flex; align-items: center; gap: 8px; font-size: 11px; color: #8A93A2',
                                  )}
                                >
                                  <span
                                    style={css(
                                      "font-family: 'JetBrains Mono', monospace; font-weight: 700; color: #E7E9EE",
                                    )}
                                  >
                                    {hv.v}
                                  </span>
                                  <span>{hv.time}</span>
                                  <span style={css(hv.whoStyle)}>{hv.who}</span>
                                </div>
                                <div
                                  style={css(
                                    'font-size: 12px; color: #C9CED8; margin-top: 3px; line-height: 1.45',
                                  )}
                                >
                                  {hv.label}
                                </div>
                                {hv.canUndo && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={v.undo}
                                      style={css(
                                        'margin-top: 6px; height: 28px; padding: 0 10px; border-radius: 7px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 11px; cursor: pointer',
                                      )}
                                    >
                                      ↶ Hoàn tác
                                    </button>
                                  </>
                                )}
                              </div>
                            </li>
                          </Fragment>
                        ))}
                      </ol>
                      {v.hpg.show && (
                        <>
                          <div
                            style={css(
                              'display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 10px; border-top: 1px solid #232731',
                            )}
                          >
                            <span style={css('font-size: 11px; color: #8A93A2')}>{v.hpg.info}</span>
                            <div style={css('display: flex; gap: 4px')}>
                              <button
                                type="button"
                                onClick={v.hpg.prev}
                                aria-label="Trang trước"
                                style={css(v.hpg.prevStyle)}
                              >
                                ‹
                              </button>
                              {v.hpg.pages.map((pp, i18) => (
                                <Fragment key={i18}>
                                  <button
                                    type="button"
                                    onClick={pp.pick}
                                    aria-current={pp.current}
                                    aria-label={`Trang ${pp.label}`}
                                    style={css(pp.style)}
                                  >
                                    {pp.label}
                                  </button>
                                </Fragment>
                              ))}
                              <button
                                type="button"
                                onClick={v.hpg.next}
                                aria-label="Trang sau"
                                style={css(v.hpg.nextStyle)}
                              >
                                ›
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>
      <JumpNav targets={v.jumpTargets} />
    </PageMain>
  );
}
