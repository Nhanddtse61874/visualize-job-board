import type { EffortLevel, LogKeep, ModelName } from '@dev-cockpit/shared';
import { Fragment } from 'react';
import { JumpNav, type JumpTarget } from '../../components/JumpNav';
import { PageMain } from '../../components/PageMain';
import { css } from '../../lib/css';
import type { SettingsView } from './settings.view';

const JUMP_TARGETS: JumpTarget[] = [
  { id: 'flow-title', label: 'Luồng dữ liệu', color: '#5FD49C' },
  { id: 'store-title', label: 'Lưu trữ local', color: '#9CC2FF' },
  { id: 'logcfg-title', label: 'Log theo mục', color: '#9CC2FF' },
  { id: 'plugin-title', label: 'Plugin AIDD theo team', color: '#7FB2FF' },
  { id: 'own-title', label: 'Agent của dashboard', color: '#E89BD8' },
  { id: 'sec-src', label: 'Nguồn dữ liệu', color: '#7FB2FF' },
  { id: 'sec-notify', label: 'Thông báo', color: '#F2B33D' },
];

/** Markup of design/prototype/Settings.dc.html, generated with scripts/dc-to-jsx.mjs and wired to the view. */
export function SettingsContent({ v }: { v: SettingsView }) {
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
      <section
        aria-labelledby="flow-title"
        style={css('background: #12141A; border: 1px solid #262A33; border-radius: 14px; overflow: hidden')}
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
              <span style={css('width: 18px; height: 2px; background: #5B9BFF; border-radius: 2px')}></span>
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
                  style={css('position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none')}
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
              <span style={css("font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #A0A8B6")}>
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
            Log theo mục
          </h2>
          <span style={css('font-size: 12px; color: #8A93A2')}>
            File thả vào{' '}
            <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>logs/inbox/</span>{' '}
            được Scribe phân loại vào đúng mục · Grade đọc mọi mục làm evidence
          </span>
        </div>
        {v.logCfg.map((lc, i3) => (
          <Fragment key={i3}>
            <div style={css(lc.boxStyle)}>
              <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 10px')}>
                <span style={css(lc.chipStyle)}>{lc.name}</span>
                <span
                  style={css(
                    "font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF; word-break: break-all",
                  )}
                >
                  {lc.folder}
                </span>
                <span style={css('flex: 1')}></span>
                <button
                  type="button"
                  onClick={lc.toggleAuto}
                  aria-pressed={lc.autoPressed}
                  style={css(lc.autoStyle)}
                >
                  {lc.autoLabel}
                </button>
                <button
                  type="button"
                  onClick={lc.toggleSum}
                  aria-pressed={lc.sumPressed}
                  style={css(lc.sumStyle)}
                >
                  {lc.sumLabel}
                </button>
                <label
                  style={css('display: flex; align-items: center; gap: 6px; font-size: 11px; color: #8A93A2')}
                >
                  Giữ
                  <select
                    value={lc.keep}
                    onChange={(event) => lc.setKeep(event.target.value as LogKeep)}
                    style={css(
                      'height: 30px; padding: 0 6px; border-radius: 8px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 11px',
                    )}
                  >
                    <option value="Vĩnh viễn">Vĩnh viễn</option>
                    <option value="2 kỳ">2 kỳ</option>
                    <option value="1 năm">1 năm</option>
                    <option value="6 tháng">6 tháng</option>
                  </select>
                </label>
                <button
                  type="button"
                  style={css(
                    'height: 30px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 11px; cursor: pointer',
                  )}
                  onClick={lc.changeFolder}
                >
                  Đổi thư mục
                </button>
              </div>
              <div
                style={css(
                  'display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 4px 16px; font-size: 12px; color: #A0A8B6',
                )}
              >
                <span>
                  Tên file:{' '}
                  <span style={css("font-family: 'JetBrains Mono', monospace; color: #C9CED8")}>
                    {lc.pattern}
                  </span>
                </span>
                <span>
                  Tạo bởi: <span style={css('color: #E7E9EE')}>{lc.by}</span>
                </span>
                <span style={css('grid-column: 1 / -1')}>Nguồn: {lc.src}</span>
              </div>
            </div>
          </Fragment>
        ))}
      </section>
      <section
        aria-labelledby="plugin-title"
        style={css(
          'background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 14px; padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; box-shadow: 0 16px 40px -30px rgba(0,0,0,0.9)',
        )}
      >
        <div
          style={css(
            'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px',
          )}
        >
          <div>
            <h2
              id="plugin-title"
              style={css(
                'margin: 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #8A93A2',
              )}
            >
              Plugin AIDD theo team
            </h2>
            <div style={css('font-size: 12px; color: #A0A8B6; margin-top: 4px; line-height: 1.5')}>
              Dashboard đọc plugin để tạo danh sách agent. Bạn mở session để chỉnh cho chuẩn, dashboard đọc
              lại. Việc chạy phase, bàn giao, chạy lại phase (dùng lại session cũ) do plugin quyết định.
            </div>
          </div>
          <button
            type="button"
            style={css(
              'height: 34px; padding: 0 12px; border-radius: 9px; background: transparent; border: 1px dashed #4A5160; color: #C9CED8; font: inherit; font-size: 12px; cursor: pointer',
            )}
            onClick={v.addTeam}
          >
            + Thêm team
          </button>
        </div>
        {v.teams.map((tm, i4) => (
          <Fragment key={i4}>
            <div
              style={css(
                'padding: 14px; border-radius: 12px; background: #12141A; border: 1px solid #262A33; display: flex; flex-direction: column; gap: 10px',
              )}
            >
              <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 10px')}>
                <span style={css('font-size: 14px; font-weight: 700')}>{tm.name}</span>
                <span
                  style={css(
                    "font-size: 11px; font-family: 'JetBrains Mono', monospace; padding: 2px 8px; border-radius: 6px; color: #9CC2FF; background: rgba(91,155,255,0.12)",
                  )}
                >
                  {tm.plugin}
                </span>
                <span
                  style={css("font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #8A93A2")}
                >
                  {tm.path}
                </span>
                <span style={css('margin-left: auto; font-size: 11px; color: #8A93A2')}>{tm.scan}</span>
                <button
                  type="button"
                  onClick={tm.rescan}
                  style={css(
                    'height: 30px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; cursor: pointer',
                  )}
                >
                  {tm.rescanLabel}
                </button>
                <button
                  type="button"
                  style={css(
                    'height: 30px; padding: 0 10px; border-radius: 8px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer',
                  )}
                  onClick={tm.openSession}
                >
                  Mở session để chỉnh
                </button>
              </div>
              <div style={css('font-size: 11px; color: #8A93A2')}>
                Phase: <span style={css('color: #C9CED8')}>{tm.flow}</span> · repo:{' '}
                <span style={css("font-family: 'JetBrains Mono', monospace; color: #C9CED8")}>{tm.repo}</span>
              </div>
              <div
                style={css(
                  'display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px',
                )}
              >
                {tm.agents.map((ag, i5) => (
                  <Fragment key={i5}>
                    <div style={css(ag.style)}>
                      <div style={css('display: flex; align-items: center; gap: 8px')}>
                        <span style={css(ag.dotStyle)}></span>
                        <span style={css('font-size: 13px; font-weight: 700')}>{ag.name}</span>
                        <span style={css('margin-left: auto; font-size: 11px; color: #A0A8B6')}>
                          {ag.model}
                        </span>
                      </div>
                      <div style={css('font-size: 11px; color: #A0A8B6; margin-top: 4px; line-height: 1.4')}>
                        {ag.role}
                      </div>
                      <div
                        style={css(
                          "font-size: 10px; font-family: 'JetBrains Mono', monospace; color: #6B7385; margin-top: 4px",
                        )}
                      >
                        {ag.file}
                      </div>
                    </div>
                  </Fragment>
                ))}
              </div>
            </div>
          </Fragment>
        ))}
        <div
          style={css(
            'padding: 10px 12px; border-radius: 10px; background: #12141A; border: 1px dashed #343A47; font-size: 12px; color: #A0A8B6; line-height: 1.55',
          )}
        >
          <strong style={css('color: #E7E9EE')}>Nhận diện session → agent:</strong> dựa vào tên agent của
          plugin trong sự kiện SessionStart/SubagentStart của Claude Code hooks và transcript. Tên session
          theo dạng{' '}
          <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>
            &lt;công việc&gt; · &lt;agent&gt;
          </span>
          , ví dụ{' '}
          <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>
            PROJ-142 · Develop
          </span>
          .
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
            Agent của dashboard
          </h2>
          <div style={css('font-size: 12px; color: #A0A8B6; margin-top: 4px')}>
            Không thuộc AIDD · dùng cho grade roles, log họp, plan · mỗi lần chạy là 1 session
          </div>
        </div>
        {v.own.map((ow, i6) => (
          <Fragment key={i6}>
            <div
              style={css(
                'display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 14px 18px; border-top: 1px solid #232731',
              )}
            >
              <span style={css(ow.avatarStyle)}>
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
                  <path d={ow.icon}></path>
                </svg>
              </span>
              <div style={css('flex: 1 1 240px; min-width: 0')}>
                <div style={css('font-size: 14px; font-weight: 700')}>Agent {ow.name}</div>
                <div style={css('font-size: 12px; color: #A0A8B6; margin-top: 3px')}>{ow.role}</div>
              </div>
              <label
                style={css(
                  'display: flex; flex-direction: column; gap: 4px; font-size: 10px; color: #8A93A2',
                )}
              >
                Model
                <select
                  value={ow.model}
                  onChange={(event) => ow.setModel(event.target.value as ModelName)}
                  style={css(
                    'height: 34px; padding: 0 8px; border-radius: 8px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 12px',
                  )}
                >
                  <option value="Fable 5.2">Fable 5.2</option>
                  <option value="Opus 5.5">Opus 5.5</option>
                  <option value="Sonnet 5.5">Sonnet 5.5</option>
                  <option value="Haiku 5.5">Haiku 5.5</option>
                </select>
              </label>
              <label
                style={css(
                  'display: flex; flex-direction: column; gap: 4px; font-size: 10px; color: #8A93A2',
                )}
              >
                Effort
                <select
                  value={ow.effort}
                  onChange={(event) => ow.setEffort(event.target.value as EffortLevel)}
                  style={css(
                    'height: 34px; padding: 0 8px; border-radius: 8px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 12px',
                  )}
                >
                  <option value="low">low</option>
                  <option value="medium">medium</option>
                  <option value="high">high</option>
                  <option value="xhigh">xhigh</option>
                </select>
              </label>
              <button
                type="button"
                aria-pressed={ow.pressed}
                aria-label={ow.toggleLabel}
                onClick={ow.toggle}
                style={css(ow.trackStyle)}
              >
                <span style={css(ow.knobStyle)}></span>
              </button>
            </div>
          </Fragment>
        ))}
      </section>
      {v.groups.map((g, i7) => (
        <Fragment key={i7}>
          <section style={css('display: flex; flex-direction: column; gap: 10px')}>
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
              {g.items.map((m, i8) => (
                <Fragment key={i8}>
                  <div
                    style={css(
                      'display: flex; flex-wrap: wrap; align-items: center; gap: 16px; padding: 14px 20px; border-bottom: 1px solid #232731',
                    )}
                  >
                    <span style={css(m.avatarStyle)}>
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
                        <path d={m.icon}></path>
                      </svg>
                    </span>
                    <div
                      style={css(
                        'flex: 1 1 320px; min-width: 0; display: flex; flex-direction: column; gap: 5px',
                      )}
                    >
                      <div style={css('display: flex; align-items: center; gap: 10px; flex-wrap: wrap')}>
                        <span style={css('font-size: 14px; font-weight: 600')}>{m.name}</span>
                        <span style={css(m.chipStyle)}>{m.chip}</span>
                      </div>
                      <div style={css('font-size: 13px; color: #A0A8B6; line-height: 1.5')}>{m.desc}</div>
                      {m.hasConfig && (
                        <>
                          <div
                            style={css(
                              "align-self: flex-start; font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF; background: #0D0F13; border: 1px solid #232731; border-radius: 6px; padding: 3px 8px",
                            )}
                          >
                            {m.config}
                          </div>
                        </>
                      )}
                      {m.hasWarn && (
                        <>
                          <div style={css('font-size: 12px; color: #F2B33D; line-height: 1.5')}>
                            ⚠ {m.warn}
                          </div>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-pressed={m.pressed}
                      aria-label={m.toggleLabel}
                      onClick={m.toggle}
                      style={css(m.trackStyle)}
                    >
                      <span style={css(m.knobStyle)}></span>
                    </button>
                  </div>
                </Fragment>
              ))}
            </div>
          </section>
        </Fragment>
      ))}
      <JumpNav targets={JUMP_TARGETS} />
    </PageMain>
  );
}
