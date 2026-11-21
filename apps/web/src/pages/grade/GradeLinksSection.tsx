import { Fragment } from 'react';
import { Tabs } from '../../components/Tabs';
import { css } from '../../lib/css';
import type { GradeView } from './grade.view';

const PERIOD_TAB =
  'height:32px;padding:0 12px;border-radius:7px;border:0;font:inherit;font-size:12px;font-weight:600;cursor:pointer;';

/** "Liên kết giữa các topic": the graph, its evidence panel, isolated topics and the sources. */
export function GradeLinksSection({ v }: { v: GradeView }) {
  return (
    <section
      aria-labelledby="link-title"
      style={css('background: #12141A; border: 1px solid #262A33; border-radius: 14px; overflow: hidden')}
    >
      <div
        style={css(
          'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px',
        )}
      >
        <div>
          <h2
            id="link-title"
            style={css(
              'margin: 0; font-size: 16px; font-weight: 600; display: flex; align-items: center; gap: 10px; flex-wrap: wrap',
            )}
          >
            Liên kết giữa các topic{' '}
            <span
              style={css(
                'font-size: 11px; font-weight: 700; padding: 2px 9px; border-radius: 999px; color: #C9CED8; background: #262B36',
              )}
            >
              Chung cho cả 2 mục
            </span>
          </h2>
          <div
            style={css(
              'font-size: 12px; color: #8A93A2; margin-top: 3px; max-width: 760px; line-height: 1.5',
            )}
          >
            Hai topic được nối khi chúng là hai bước liền nhau trong cùng một action thực tế (plan, log,
            note). Mũi tên chỉ thứ tự · bấm chấm tròn trên đường nối để xem bằng chứng.
          </div>
        </div>
        <Tabs
          label="Kỳ"
          items={v.linkPeriods}
          value={v.linkPeriod}
          onChange={v.pickLinkPeriod}
          listStyle="display: flex; gap: 4px; background: #0D0F13; border: 1px solid #232731; border-radius: 10px; padding: 4px"
          tabStyle={(selected) =>
            PERIOD_TAB +
            (selected ? 'background:#262B36;color:#E7E9EE' : 'background:transparent;color:#A0A8B6')
          }
        />
      </div>
      <div style={css('display: flex; flex-wrap: wrap; gap: 8px; padding: 0 18px 14px')}>
        {v.linkStats.map((ls, i30) => (
          <Fragment key={i30}>
            <span
              style={css(
                'display: inline-flex; align-items: center; gap: 6px; min-height: 30px; padding: 4px 12px; border-radius: 999px; background: #161920; border: 1px solid #262A33; font-size: 12px; color: #A0A8B6; box-sizing: border-box',
              )}
            >
              <span style={css(ls.valueStyle)}>{ls.value}</span>
              {ls.label}
            </span>
          </Fragment>
        ))}
      </div>
      <div
        style={css(
          'overflow-x: auto; border-top: 1px solid #232731; background-color: #0D0F13; background-image: radial-gradient(rgba(255,255,255,0.075) 1px, transparent 1.3px); background-size: 22px 22px',
        )}
      >
        <div style={css(v.tg.hostStyle)}>
          {v.tg.labels.map((cl, i31) => (
            <Fragment key={i31}>
              <span style={css(cl.style)}>{cl.text}</span>
            </Fragment>
          ))}
          {v.tg.edges.map((ge, i32) => (
            <Fragment key={i32}>
              <svg
                aria-hidden="true"
                width={v.tg.w}
                height={v.tg.h}
                style={css('position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none')}
              >
                <path d={ge.d} style={css(ge.glow)}></path>
                <path d={ge.d} style={css(ge.style)}></path>
              </svg>
              <span aria-hidden="true" style={css(ge.head)}></span>
            </Fragment>
          ))}
          {v.tg.nodes.map((gn, i33) => (
            <Fragment key={i33}>
              <button
                type="button"
                onClick={gn.pick}
                aria-pressed={gn.pressed}
                aria-label={gn.aria}
                style={css(gn.style)}
              >
                <span
                  style={css('flex: 1; min-width: 0; font-size: 11.5px; font-weight: 600; line-height: 1.25')}
                >
                  <span style={css("font-family: 'JetBrains Mono', monospace; color: #6B7385")}>
                    #{gn.idx}
                  </span>{' '}
                  {gn.name}
                </span>
                <span style={css(gn.degStyle)}>{gn.deg}</span>
              </button>
            </Fragment>
          ))}
          {v.tg.dots.map((gd, i34) => (
            <Fragment key={i34}>
              <button
                type="button"
                onClick={gd.pick}
                aria-pressed={gd.pressed}
                aria-label={gd.aria}
                style={css(gd.style)}
              >
                {gd.label}
              </button>
            </Fragment>
          ))}
        </div>
      </div>
      <div
        style={css(
          'display: flex; flex-wrap: wrap; gap: 16px; padding: 16px 18px; border-top: 1px solid #232731',
        )}
      >
        <div
          style={css(
            'flex: 3 1 460px; min-width: 0; padding: 14px; border-radius: 12px; background: #161920; border: 1px solid #262A33; display: flex; flex-direction: column; gap: 10px',
          )}
        >
          <div>
            <div style={css('font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2')}>
              {v.gp.kicker}
            </div>
            <div style={css('font-size: 15px; font-weight: 700; margin-top: 4px')}>{v.gp.title}</div>
            <div style={css('font-size: 12px; color: #A0A8B6; margin-top: 4px; line-height: 1.5')}>
              {v.gp.sub}
            </div>
          </div>
          {v.gp.isEdge && (
            <>
              {v.gp.evs.map((ev, i35) => (
                <Fragment key={i35}>
                  <div
                    style={css(
                      'padding: 10px 12px; border-radius: 10px; background: #12141A; border: 1px solid #2A2F3A; display: flex; flex-direction: column; gap: 8px',
                    )}
                  >
                    <div style={css('display: flex; align-items: center; gap: 8px; flex-wrap: wrap')}>
                      <span style={css(ev.dotStyle)}></span>
                      <span style={css(ev.badgeStyle)}>{ev.badge}</span>
                      <span style={css('font-size: 13px; font-weight: 600')}>{ev.action}</span>
                      <span
                        style={css(
                          "font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF",
                        )}
                      >
                        {ev.src}
                      </span>
                    </div>
                    <div
                      style={css(
                        'display: grid; grid-template-columns: minmax(0, 1fr) 24px minmax(0, 1fr); gap: 8px; align-items: stretch',
                      )}
                    >
                      <div
                        style={css(
                          'padding: 8px 10px; border-radius: 8px; background: #1B1F28; border: 1px solid #2A2F3A',
                        )}
                      >
                        <div style={css('font-size: 12px; line-height: 1.45')}>{ev.fromText}</div>
                        <div
                          style={css(
                            "font-size: 10px; font-family: 'JetBrains Mono', monospace; color: #8A93A2; margin-top: 5px; word-break: break-all",
                          )}
                        >
                          {ev.fromCite}
                        </div>
                      </div>
                      <div
                        style={css(
                          'display: flex; align-items: center; justify-content: center; color: #5B9BFF; font-weight: 700',
                        )}
                      >
                        →
                      </div>
                      <div
                        style={css(
                          'padding: 8px 10px; border-radius: 8px; background: #1B1F28; border: 1px solid #2A2F3A',
                        )}
                      >
                        <div style={css('font-size: 12px; line-height: 1.45')}>{ev.toText}</div>
                        <div
                          style={css(
                            "font-size: 10px; font-family: 'JetBrains Mono', monospace; color: #8A93A2; margin-top: 5px; word-break: break-all",
                          )}
                        >
                          {ev.toCite}
                        </div>
                      </div>
                    </div>
                  </div>
                </Fragment>
              ))}
            </>
          )}
          {v.gp.isTopic && (
            <>
              {v.gp.links.map((gl, i36) => (
                <Fragment key={i36}>
                  <button
                    type="button"
                    onClick={gl.pick}
                    style={css(
                      'display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border-radius: 9px; background: #12141A; border: 1px solid #2A2F3A; font: inherit; color: #E7E9EE; cursor: pointer; text-align: left',
                    )}
                  >
                    <span style={css('font-size: 14px; font-weight: 700; color: #5B9BFF; width: 16px')}>
                      {gl.dir}
                    </span>
                    <span style={css(gl.otherStyle)}>{gl.other}</span>
                    <span
                      style={css(
                        'margin-left: auto; font-size: 11px; color: #8A93A2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 50%',
                      )}
                    >
                      {gl.via}
                    </span>
                  </button>
                </Fragment>
              ))}
            </>
          )}
        </div>
        <div
          style={css(
            'flex: 2 1 300px; min-width: 0; padding: 14px; border-radius: 12px; background: rgba(255,143,143,0.04); border: 1px dashed rgba(255,143,143,0.35); display: flex; flex-direction: column; gap: 8px',
          )}
        >
          <div style={css('font-size: 12px; font-weight: 700; color: #FF8F8F')}>
            Topic chưa liên kết · {v.isolatedCount}
          </div>
          <div style={css('font-size: 11px; color: #8A93A2; line-height: 1.5')}>
            Chưa có action nào nối topic này với topic khác. Gắn topic vào một bước trong phần nguồn bên dưới
            để tạo liên kết.
          </div>
          <div style={css('display: flex; flex-wrap: wrap; gap: 5px')}>
            {v.isolated.map((iso, i37) => (
              <Fragment key={i37}>
                <span style={css(iso.style)}>{iso.text}</span>
              </Fragment>
            ))}
          </div>
        </div>
      </div>
      <div style={css('border-top: 1px solid #232731')}>
        <button
          type="button"
          onClick={v.toggleSources}
          aria-expanded={v.sourcesExpanded}
          style={css(
            'display: flex; align-items: center; gap: 10px; width: 100%; padding: 14px 18px; background: transparent; border: 0; font: inherit; color: #E7E9EE; cursor: pointer; text-align: left',
          )}
        >
          <span style={css('font-size: 14px; font-weight: 600')}>Nguồn tạo liên kết</span>
          <span style={css('font-size: 12px; color: #8A93A2')}>{v.sourcesInfo}</span>
          <span style={css('margin-left: auto; font-size: 12px; color: #9CC2FF')}>{v.sourcesBtn}</span>
        </button>
        {v.showSources && (
          <>
            <div style={css('display: flex; flex-wrap: wrap; border-top: 1px solid #232731')}>
              <div
                style={css(
                  'flex: 1 1 290px; min-width: 0; padding: 14px; box-sizing: border-box; border-right: 1px solid #232731; display: flex; flex-direction: column; gap: 8px',
                )}
              >
                <div
                  style={css('display: flex; align-items: center; justify-content: space-between; gap: 8px')}
                >
                  <span
                    style={css(
                      'font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #8A93A2',
                    )}
                  >
                    Action trong kỳ
                  </span>
                  <button
                    type="button"
                    onClick={v.toggleAdd}
                    style={css(
                      'height: 30px; padding: 0 10px; border-radius: 8px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer',
                    )}
                  >
                    {v.addBtnLabel}
                  </button>
                </div>
                {v.showAdd && (
                  <>
                    <div
                      style={css(
                        'padding: 10px; border-radius: 12px; background: #0D0F13; border: 1px solid #3A4A66; display: flex; flex-direction: column; gap: 8px',
                      )}
                    >
                      <div style={css('font-size: 12px; color: #A0A8B6')}>
                        Chọn nguồn thực tế · tên và các bước lấy từ nguồn, không nhập tay
                      </div>
                      <div
                        role="tablist"
                        aria-label="Loại nguồn"
                        style={css(
                          'display: flex; gap: 4px; background: #12141A; border: 1px solid #232731; border-radius: 9px; padding: 3px',
                        )}
                      >
                        {v.addTabs.map((at, i38) => (
                          <Fragment key={i38}>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={at.selected}
                              onClick={at.pick}
                              style={css(at.style)}
                            >
                              {at.label}
                            </button>
                          </Fragment>
                        ))}
                      </div>
                      {v.addSources.map((as, i39) => (
                        <Fragment key={i39}>
                          <div
                            style={css(
                              'display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px; background: #161A21; border: 1px solid #2A2F3A',
                            )}
                          >
                            <span style={css('flex: 1; min-width: 0')}>
                              <span style={css('display: flex; align-items: center; gap: 6px')}>
                                <span style={css(as.badgeStyle)}>{as.badge}</span>
                                <span
                                  style={css(
                                    'font-size: 12px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                                  )}
                                >
                                  {as.name}
                                </span>
                              </span>
                              <span
                                style={css(
                                  "display: block; font-size: 10px; font-family: 'JetBrains Mono', monospace; color: #8A93A2; margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis",
                                )}
                              >
                                {as.src} · {as.info}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={as.add}
                              style={css(
                                'height: 28px; padding: 0 10px; border-radius: 7px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 11px; cursor: pointer',
                              )}
                            >
                              Thêm
                            </button>
                          </div>
                        </Fragment>
                      ))}
                      {v.noSources && (
                        <>
                          <div style={css('font-size: 12px; color: #6B7385')}>
                            Không còn nguồn nào chưa dùng ở loại này.
                          </div>
                        </>
                      )}
                    </div>
                  </>
                )}
                {v.actList.map((al, i40) => (
                  <Fragment key={i40}>
                    <button type="button" onClick={al.pick} aria-pressed={al.pressed} style={css(al.style)}>
                      <span style={css('display: flex; align-items: center; gap: 6px')}>
                        <span style={css(al.badgeStyle)}>{al.badge}</span>
                        <span
                          style={css(
                            'font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                          )}
                        >
                          {al.name}
                        </span>
                      </span>
                      <span
                        style={css(
                          "display: block; font-size: 10px; font-family: 'JetBrains Mono', monospace; color: #8A93A2; margin-top: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis",
                        )}
                      >
                        {al.src}
                      </span>
                      <span style={css('display: block; font-size: 11px; color: #A0A8B6; margin-top: 3px')}>
                        {al.info}
                      </span>
                    </button>
                  </Fragment>
                ))}
              </div>
              <div style={css('flex: 3 1 600px; min-width: 0; display: flex; flex-direction: column')}>
                {v.lk.has && (
                  <>
                    <div
                      style={css(
                        'display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 14px 18px',
                      )}
                    >
                      <span style={css(v.lk.badgeStyle)}>{v.lk.badge}</span>
                      <span style={css('font-size: 15px; font-weight: 700')}>{v.lk.name}</span>
                      <span
                        style={css(
                          "font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF",
                        )}
                      >
                        {v.lk.src}
                      </span>
                      <span style={css('font-size: 11px; color: #8A93A2')}>{v.lk.info}</span>
                      <button
                        type="button"
                        onClick={v.lk.remove}
                        style={css(
                          'margin-left: auto; height: 30px; padding: 0 10px; border-radius: 8px; background: transparent; border: 1px solid #5A3A3E; color: #FF8F8F; font: inherit; font-size: 12px; cursor: pointer',
                        )}
                      >
                        Gỡ action
                      </button>
                    </div>
                    <div
                      style={css(
                        'overflow-x: auto; border-top: 1px solid #232731; background-color: #0D0F13; background-image: radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1.3px); background-size: 20px 20px',
                      )}
                    >
                      <div
                        style={css(
                          'display: flex; gap: 40px; padding: 18px 24px 20px; width: max-content; min-width: 100%; box-sizing: border-box',
                        )}
                      >
                        {v.pipe.map((sp, i41) => (
                          <Fragment key={i41}>
                            <div
                              style={css(
                                'position: relative; width: 200px; flex-shrink: 0; display: flex; flex-direction: column',
                              )}
                            >
                              {sp.hasArrow && (
                                <>
                                  <svg
                                    aria-hidden="true"
                                    width="32"
                                    height="12"
                                    viewBox="0 0 32 12"
                                    style={css(
                                      'position: absolute; left: -36px; top: 52px; overflow: visible',
                                    )}
                                  >
                                    <path
                                      d="M 2 6 L 24 6"
                                      style={css(
                                        'fill: none; stroke: #5B9BFF; stroke-width: 2; stroke-linecap: round; stroke-dasharray: 5 5; animation: dcflow 1.2s linear infinite',
                                      )}
                                    ></path>
                                    <path d="M 22 1 L 30 6 L 22 11 Z" style={css('fill: #5B9BFF')}></path>
                                  </svg>
                                </>
                              )}
                              <div style={css(sp.cardStyle)}>
                                <span style={css('display: flex; align-items: center; gap: 8px')}>
                                  <span style={css(sp.phaseStyle)}>{sp.phase}</span>
                                  <span
                                    style={css(
                                      'font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2; text-transform: uppercase',
                                    )}
                                  >
                                    {sp.phaseName}
                                  </span>
                                </span>
                                <span style={css('font-size: 13px; line-height: 1.45; color: #E7E9EE')}>
                                  {sp.text}
                                </span>
                                <span
                                  style={css(
                                    "display: flex; align-items: flex-start; gap: 5px; margin-top: auto; font-size: 10px; line-height: 1.4; font-family: 'JetBrains Mono', monospace; color: #8A93A2",
                                  )}
                                >
                                  <svg
                                    width="11"
                                    height="11"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                    style={css('flex-shrink: 0; margin-top: 1px')}
                                  >
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6"></path>
                                  </svg>
                                  <span style={css('word-break: break-all')}>{sp.cite}</span>
                                </span>
                              </div>
                              <span style={css(sp.connStyle)}></span>
                              {sp.hasTopic && (
                                <>
                                  <button
                                    type="button"
                                    onClick={sp.pick}
                                    aria-label={sp.aria}
                                    style={css(sp.topicStyle)}
                                  >
                                    {sp.topicText}
                                  </button>
                                </>
                              )}
                              {sp.noTopic && (
                                <>
                                  <button
                                    type="button"
                                    onClick={sp.pick}
                                    aria-label={sp.aria}
                                    style={css(
                                      'display: block; width: 100%; min-height: 40px; border-radius: 10px; background: transparent; border: 1px dashed #4A5160; color: #8A93A2; font: inherit; font-size: 12px; cursor: pointer',
                                    )}
                                  >
                                    + Gắn topic
                                  </button>
                                </>
                              )}
                            </div>
                          </Fragment>
                        ))}
                      </div>
                    </div>
                    {v.hasPicker && (
                      <>
                        <div
                          style={css(
                            'padding: 14px 18px; border-top: 1px solid #232731; display: flex; flex-direction: column; gap: 8px; background: #0F1116',
                          )}
                        >
                          <div style={css('display: flex; align-items: center; gap: 10px; flex-wrap: wrap')}>
                            <span style={css('font-size: 12px; font-weight: 600')}>
                              Gắn topic cho bước:{' '}
                              <span style={css('color: #9CC2FF')}>{v.picker.stepText}</span>
                            </span>
                            <span style={css('flex: 1')}></span>
                            <button
                              type="button"
                              onClick={v.picker.clear}
                              style={css(
                                'height: 30px; padding: 0 10px; border-radius: 8px; background: transparent; border: 1px solid #343A47; color: #C9CED8; font: inherit; font-size: 12px; cursor: pointer',
                              )}
                            >
                              Bỏ gắn
                            </button>
                            <button
                              type="button"
                              onClick={v.picker.close}
                              style={css(
                                'height: 30px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; cursor: pointer',
                              )}
                            >
                              Đóng
                            </button>
                          </div>
                          <div
                            style={css(
                              'font-size: 11px; color: #7FB2FF; font-weight: 700; letter-spacing: 0.04em',
                            )}
                          >
                            ORGANIZATION
                          </div>
                          <div style={css('display: flex; flex-wrap: wrap; gap: 5px')}>
                            {v.picker.org.map((pc, i42) => (
                              <Fragment key={i42}>
                                <button type="button" onClick={pc.pick} style={css(pc.style)}>
                                  {pc.text}
                                </button>
                              </Fragment>
                            ))}
                          </div>
                          <div
                            style={css(
                              'font-size: 11px; color: #C9B8FF; font-weight: 700; letter-spacing: 0.04em',
                            )}
                          >
                            PRODUCTION
                          </div>
                          <div style={css('display: flex; flex-wrap: wrap; gap: 5px')}>
                            {v.picker.prod.map((pc, i43) => (
                              <Fragment key={i43}>
                                <button type="button" onClick={pc.pick} style={css(pc.style)}>
                                  {pc.text}
                                </button>
                              </Fragment>
                            ))}
                          </div>
                          <div style={css('font-size: 11px; color: #6B7385')}>
                            Nét đứt = topic đã có action khác. Thường mỗi topic chỉ cần 1 action.
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}
                {v.lk.none && (
                  <>
                    <div
                      style={css('padding: 40px 18px; text-align: center; font-size: 13px; color: #8A93A2')}
                    >
                      Chưa có action nào trong kỳ này. Bấm “+ Thêm từ nguồn” để tạo action từ plan, log hoặc
                      note.
                    </div>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
