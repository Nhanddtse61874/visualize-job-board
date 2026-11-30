import type { ModuleId } from '@dev-cockpit/shared';
import { Fragment } from 'react';
import { JumpNav, type JumpTarget } from '../../components/JumpNav';
import { PageMain } from '../../components/PageMain';
import { css, cssRaw } from '../../lib/css';
import { ItemRows, LogBoxes, OwnAgentRows } from './SettingsBlocks';
import type { SettingsView } from './settings.view';

const JUMP_TARGETS: JumpTarget[] = [
  { id: 'mod-title', label: 'Module', color: '#7FB2FF' },
  { id: 'theme-title', label: 'Giao diện', color: '#E89BD8' },
  { id: 'own-title', label: 'Agent dùng chung', color: '#C9CED8' },
  { id: 'store-title', label: 'Lưu trữ local', color: '#9CC2FF' },
  { id: 'sec-shared-src', label: 'Thư mục logs & MCP', color: '#7FB2FF' },
  { id: 'sec-channels', label: 'Kênh thông báo', color: '#F2B33D' },
  { id: 'logcfg-title', label: 'Log dùng chung', color: '#9CC2FF' },
  { id: 'flow-title', label: 'Luồng dữ liệu', color: '#5FD49C' },
];

const GEAR =
  'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z';

/** Markup of design/prototype/Settings.dc.html, generated with scripts/dc-to-jsx.mjs and wired to the view. */
export function SettingsContent({
  v,
  onOpenModule,
}: {
  v: SettingsView;
  onOpenModule?: (id: ModuleId) => void;
}) {
  return (
    <PageMain>
      <header
        style={css(
          'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px',
        )}
      >
        <div>
          <h1 style={css('margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.02em')}>
            Module &amp; cài đặt
          </h1>
          <p style={css('margin: 6px 0 0; font-size: 14px; color: #A0A8B6')}>
            Toàn bộ chạy trên máy bạn · dữ liệu chỉ lưu local · chỉ gọi Claude qua gói công ty
          </p>
        </div>
        <span
          style={css(
            'display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 14px; border-radius: 999px; background: rgba(76,195,138,0.10); border: 1px solid rgba(76,195,138,0.35); font-size: 12px; font-weight: 600; color: #5FD49C',
          )}
        >
          <span
            style={css(
              'width: 7px; height: 7px; border-radius: 50%; background: #5FD49C; animation: dcpulseg 1.6s ease-out infinite',
            )}
          ></span>
          Local · {v.address}
        </span>
      </header>
      <section aria-labelledby="mod-title" style={css('display: flex; flex-direction: column; gap: 14px')}>
        <div
          style={css(
            'display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px',
          )}
        >
          <h2 id="mod-title" style={css('margin: 0; font-size: 16px; font-weight: 700')}>
            Module
          </h2>
          <p style={css('margin: 0; font-size: 12px; color: #8A93A2')}>
            {v.modCount} · Tổng quan và Module &amp; cài đặt luôn bật
          </p>
        </div>
        <div
          style={css(
            'display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 14px',
          )}
        >
          {v.modules.map((md) => (
            <article key={md.id} aria-labelledby={md.titleId} style={css(md.cardStyle)}>
              <div style={css('display: flex; align-items: flex-start; gap: 12px')}>
                <span style={css(md.avatarStyle)}>
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d={md.icon}></path>
                  </svg>
                </span>
                <div style={css('flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px')}>
                  <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 8px')}>
                    <h3 id={md.titleId} style={css('margin: 0; font-size: 15px; font-weight: 700')}>
                      {md.name}
                    </h3>
                    <span style={css(md.chipStyle)}>{md.chip}</span>
                  </div>
                  <p style={css('margin: 0; font-size: 13px; line-height: 1.5; color: #A0A8B6')}>{md.desc}</p>
                </div>
              </div>
              <p style={css(md.summaryStyle)}>{md.summary}</p>
              <div
                style={css(
                  'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-top: auto',
                )}
              >
                <button
                  type="button"
                  role="switch"
                  aria-checked={md.checked}
                  aria-label={md.switchLabel}
                  onClick={md.toggle}
                  style={css(
                    'display: inline-flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 4px; background: none; border: none; color: inherit; font: inherit; cursor: pointer',
                  )}
                >
                  <span style={css(md.trackStyle)}>
                    <span style={css(md.knobStyle)}></span>
                  </span>
                  <span style={css('font-size: 13px; font-weight: 600; color: #A0A8B6')}>
                    {md.switchText}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenModule?.(md.id)}
                  aria-label={md.settingsLabel}
                  style={css(
                    'display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 16px; border-radius: 8px; border: 1px solid #262A33; background: #0D0F13; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer',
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
                    <path d={GEAR}></path>
                  </svg>
                  Cài đặt
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section aria-labelledby="shared-title" style={css('display: flex; flex-direction: column; gap: 14px')}>
        <div
          style={css(
            'display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px',
          )}
        >
          <h2 id="shared-title" style={css('margin: 0; font-size: 16px; font-weight: 700')}>
            Dùng chung
          </h2>
          <p style={css('margin: 0; font-size: 12px; color: #8A93A2')}>
            Không thuộc riêng module nào · cài đặt riêng của module nằm trong nút Cài đặt của module đó
          </p>
        </div>
        <div
          style={css(
            'display: grid; grid-template-columns: repeat(auto-fit, minmax(min(440px, 100%), 1fr)); gap: 14px; align-items: start',
          )}
        >
          <section
            aria-labelledby="theme-title"
            style={css(
              'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
            )}
          >
            <div>
              <h2
                id="theme-title"
                style={css(
                  'margin: 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #8A93A2',
                )}
              >
                Giao diện
              </h2>
              <div style={css('font-size: 12px; color: #A0A8B6; margin-top: 4px')}>
                Chọn cách hiển thị cho cả dashboard. Nội dung và bố cục giữ nguyên.
              </div>
            </div>
            <div style={css('display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px')}>
              {v.themes.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  aria-pressed={th.pressed}
                  onClick={th.pick}
                  style={css(th.tileStyle)}
                >
                  <span style={cssRaw(th.previewStyle)}>
                    <span style={cssRaw(th.pvNav)}></span>
                    <span
                      style={css('display: flex; flex-direction: column; gap: 6px; flex: 1; padding: 8px')}
                    >
                      <span style={cssRaw(th.pvBar)}></span>
                      <span style={css('display: flex; gap: 6px')}>
                        <span style={cssRaw(th.pvCard)}></span>
                        <span style={cssRaw(th.pvCard)}></span>
                      </span>
                      <span style={cssRaw(th.pvWide)}></span>
                    </span>
                  </span>
                  <span
                    style={css(
                      'display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%',
                    )}
                  >
                    <span style={css('font-size: 14px; font-weight: 700')}>{th.label}</span>
                    <span style={css(th.stateStyle)}>{th.state}</span>
                  </span>
                  <span style={css('font-size: 12px; color: #A0A8B6')}>{th.note}</span>
                </button>
              ))}
            </div>
          </section>
          <section
            aria-labelledby="own-title"
            style={css(
              'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; overflow: hidden; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
            )}
          >
            <div style={css('padding: 16px 18px 10px')}>
              <h2
                id="own-title"
                style={css(
                  'margin: 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #8A93A2',
                )}
              >
                Agent dùng chung
              </h2>
              <div style={css('font-size: 12px; color: #A0A8B6; margin-top: 4px')}>
                Agent riêng của từng module (Supervisor, Scribe, Planner) nằm trong popup Cài đặt của module
                đó.
              </div>
            </div>
            <OwnAgentRows rows={v.sharedOwn} />
          </section>
          <section
            aria-labelledby="store-title"
            style={css(
              'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 16px 18px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
            )}
          >
            <h2
              id="store-title"
              style={css(
                'margin: 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #8A93A2',
              )}
            >
              Lưu trữ local
            </h2>
            {v.storage.map((sg, i2) => (
              <Fragment key={i2}>
                <div
                  style={css(
                    'display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px; background: #12141A; border: 1px solid #232731',
                  )}
                >
                  <span style={css(sg.iconStyle)}>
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
                      <path d={sg.icon}></path>
                    </svg>
                  </span>
                  <div style={css('flex: 1 1 260px; min-width: 0')}>
                    <div style={css('font-size: 13px; font-weight: 600')}>{sg.name}</div>
                    <div
                      style={css(
                        "font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF; margin-top: 3px; word-break: break-all",
                      )}
                    >
                      {sg.path}
                    </div>
                    <div style={css('font-size: 11px; color: #8A93A2; margin-top: 3px')}>{sg.note}</div>
                  </div>
                  <span
                    style={css("font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #A0A8B6")}
                  >
                    {sg.size}
                  </span>
                  <button
                    type="button"
                    style={css(
                      'height: 32px; padding: 0 12px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; cursor: pointer',
                    )}
                    onClick={sg.changeFolder}
                  >
                    Đổi thư mục
                  </button>
                </div>
              </Fragment>
            ))}
          </section>
          {v.sharedGroups.map((g) => (
            <section key={g.anchor} style={css('display: flex; flex-direction: column; gap: 10px')}>
              <h2
                id={g.anchor}
                style={css(
                  'margin: 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #8A93A2',
                )}
              >
                {g.title}
              </h2>
              <div
                style={css(
                  'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; overflow: hidden; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
                )}
              >
                <ItemRows items={g.items} />
              </div>
            </section>
          ))}
          <section
            aria-labelledby="logcfg-title"
            style={css(
              'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 16px 18px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
            )}
          >
            <div
              style={css(
                'display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px',
              )}
            >
              <h2
                id="logcfg-title"
                style={css(
                  'margin: 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #8A93A2',
                )}
              >
                Log dùng chung
              </h2>
              <span style={css('font-size: 12px; color: #8A93A2')}>
                Log của từng module nằm trong popup Cài đặt của module đó
              </span>
            </div>
            <LogBoxes logs={v.sharedLogs} />
          </section>
          <section
            aria-labelledby="flow-title"
            style={css(
              'grid-column: 1 / -1; background: #12141A; border: 1px solid #262A33; border-radius: 14px; overflow: hidden',
            )}
          >
            <div
              style={css(
                'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 18px',
              )}
            >
              <h2 id="flow-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
                Luồng dữ liệu
              </h2>
              <div style={css('display: flex; gap: 14px; font-size: 12px; color: #A0A8B6')}>
                <span style={css('display: flex; align-items: center; gap: 6px')}>
                  <span
                    style={css('width: 18px; height: 2px; background: #5B9BFF; border-radius: 2px')}
                  ></span>
                  Đang chạy
                </span>
                <span style={css('display: flex; align-items: center; gap: 6px')}>
                  <span style={css('width: 18px; height: 0; border-top: 2px dashed #4A5160')}></span>Đang tắt
                </span>
                <span>Bấm node để bật/tắt</span>
              </div>
            </div>
            <div
              style={css(
                'overflow-x: auto; border-top: 1px solid #232731; background-color: #0D0F13; background-image: radial-gradient(rgba(255,255,255,0.075) 1px, transparent 1.3px); background-size: 22px 22px',
              )}
            >
              <div style={css('position: relative; width: 920px; height: 470px; margin: 0 auto')}>
                <div
                  style={css(
                    'position: absolute; left: 32px; top: 22px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; color: #8A93A2',
                  )}
                >
                  NGUỒN (LOCAL)
                </div>
                <div
                  style={css(
                    'position: absolute; left: 350px; top: 22px; width: 220px; text-align: center; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; color: #8A93A2',
                  )}
                >
                  TRUNG TÂM
                </div>
                <div
                  style={css(
                    'position: absolute; left: 688px; top: 22px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; color: #8A93A2',
                  )}
                >
                  ĐẦU RA
                </div>
                {v.flow.edges.map((e, i0) => (
                  <Fragment key={i0}>
                    <svg
                      aria-hidden="true"
                      width="920"
                      height="470"
                      style={css(
                        'position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none',
                      )}
                    >
                      <path d={e.d} style={css(e.glow)}></path>
                      <path d={e.d} style={css(e.style)}></path>
                    </svg>
                    <span aria-hidden="true" style={css(e.head)}></span>
                  </Fragment>
                ))}
                {v.flow.nodes.map((nd, i1) => (
                  <Fragment key={i1}>
                    <button
                      type="button"
                      onClick={nd.toggle}
                      aria-pressed={nd.pressed}
                      aria-label={nd.aria}
                      style={css(nd.style)}
                    >
                      <span style={css(nd.avatarStyle)}>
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
                          <path d={nd.icon}></path>
                        </svg>
                      </span>
                      <span style={css('flex: 1; min-width: 0')}>
                        <span
                          style={css(
                            'display: block; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis',
                          )}
                        >
                          {nd.name}
                        </span>
                        <span style={css(nd.subStyle)}>{nd.sub}</span>
                      </span>
                      <span style={css(nd.dotStyle)}></span>
                    </button>
                  </Fragment>
                ))}
                <div
                  style={css(
                    'position: absolute; left: 350px; top: 166px; width: 220px; height: 150px; box-sizing: border-box; padding: 14px 16px; border-radius: 16px; background: linear-gradient(180deg, #1F2A26 0%, #181D1F 100%); border: 1px solid rgba(76,195,138,0.55); box-shadow: 0 0 0 3px rgba(76,195,138,0.14), 0 16px 36px -14px rgba(76,195,138,0.45)',
                  )}
                >
                  <div style={css('display: flex; align-items: center; gap: 10px')}>
                    <span
                      style={css(
                        'width: 40px; height: 40px; border-radius: 12px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; color: #5FD49C; background: rgba(76,195,138,0.14); border: 1px solid rgba(76,195,138,0.4)',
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
                        <path d="M23 4v6h-6 M1 20v-6h6 M3.51 9a9 9 0 0 1 14.85-3.36L23 10 M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
                      </svg>
                    </span>
                    <div>
                      <div style={css('font-size: 14px; font-weight: 700')}>Local Sync Agent</div>
                      <div
                        style={css(
                          "font-size: 11px; color: #A0A8B6; font-family: 'JetBrains Mono', monospace; margin-top: 2px",
                        )}
                      >
                        {v.address}
                      </div>
                    </div>
                  </div>
                  <div
                    style={css(
                      'display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 14px; padding-top: 12px; border-top: 1px solid #2A2F3A',
                    )}
                  >
                    <div>
                      <div style={css('font-size: 10px; color: #8A93A2')}>Nguồn bật</div>
                      <div
                        style={css(
                          "font-size: 13px; font-weight: 600; font-family: 'JetBrains Mono', monospace; margin-top: 2px",
                        )}
                      >
                        {v.flow.srcOn}
                      </div>
                    </div>
                    <div>
                      <div style={css('font-size: 10px; color: #8A93A2')}>Đầu ra bật</div>
                      <div
                        style={css(
                          "font-size: 13px; font-weight: 600; font-family: 'JetBrains Mono', monospace; margin-top: 2px",
                        )}
                      >
                        {v.flow.outOn}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </section>
      <JumpNav targets={JUMP_TARGETS} />
    </PageMain>
  );
}
