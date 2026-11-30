import type { EffortLevel, LogKeep, ModelName } from '@dev-cockpit/shared';
import { Chibi } from '../../components/chibi/Chibi';
import { css, cssRaw } from '../../lib/css';
import type { SettingsView } from './settings.view';

/*
 * The repeated blocks of design/prototype/Settings.dc.html. The page shows the shared part of each,
 * the settings popup of a module shows the part that belongs to that module.
 */

type OwnRow = SettingsView['own'][number];
type Item = SettingsView['items'][number];
type LogBox = SettingsView['logCfg'][number];
type TeamView = SettingsView['teams'][number];

function Glyph({ d, size }: { d: string; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d}></path>
    </svg>
  );
}

type Mascot = SettingsView['modules'][number]['mascot'];

/** The picture of a module: its character in the Chibi theme, else its icon. */
export function ModuleAvatar({
  mascot,
  avatarStyle,
  icon,
}: {
  mascot: Mascot;
  avatarStyle: string;
  icon: string;
}) {
  if (mascot) {
    return (
      <span style={cssRaw(mascot.boxStyle)}>
        <Chibi role={mascot.role} mood={mascot.mood} size={mascot.size} decorative />
      </span>
    );
  }
  return (
    <span style={css(avatarStyle)}>
      <Glyph d={icon} size={20} />
    </span>
  );
}

/** "Agent {name}" rows with model, effort and the on/off switch. */
export function OwnAgentRows({ rows }: { rows: OwnRow[] }) {
  return rows.map((ow) => (
    <div
      key={ow.id}
      style={css(
        'display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 14px 18px; border-top: 1px solid #232731',
      )}
    >
      {ow.look ? (
        <Chibi role={ow.look.role} mood={ow.look.mood} size={48} decorative />
      ) : (
        <span style={css(ow.avatarStyle)}>
          <Glyph d={ow.icon} size={17} />
        </span>
      )}
      <div style={css('flex: 1 1 240px; min-width: 0')}>
        <div style={css('font-size: 14px; font-weight: 700')}>Agent {ow.name}</div>
        <div style={css('font-size: 12px; color: #A0A8B6; margin-top: 3px')}>{ow.role}</div>
      </div>
      <label style={css('display: flex; flex-direction: column; gap: 4px; font-size: 10px; color: #8A93A2')}>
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
      <label style={css('display: flex; flex-direction: column; gap: 4px; font-size: 10px; color: #8A93A2')}>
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
  ));
}

/** Rows of data sources and notification rules, each with its switch. */
export function ItemRows({ items }: { items: Item[] }) {
  return items.map((m) => (
    <div
      key={m.id}
      style={css(
        'display: flex; flex-wrap: wrap; align-items: center; gap: 16px; padding: 14px 20px; border-bottom: 1px solid #232731',
      )}
    >
      <span style={css(m.avatarStyle)}>
        <Glyph d={m.icon} size={18} />
      </span>
      <div style={css('flex: 1 1 320px; min-width: 0; display: flex; flex-direction: column; gap: 5px')}>
        <div style={css('display: flex; align-items: center; gap: 10px; flex-wrap: wrap')}>
          <span style={css('font-size: 14px; font-weight: 600')}>{m.name}</span>
          <span style={css(m.chipStyle)}>{m.chip}</span>
        </div>
        <div style={css('font-size: 13px; color: #A0A8B6; line-height: 1.5')}>{m.desc}</div>
        {m.hasConfig && (
          <div
            style={css(
              "align-self: flex-start; font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF; background: #0D0F13; border: 1px solid #232731; border-radius: 6px; padding: 3px 8px",
            )}
          >
            {m.config}
          </div>
        )}
        {m.hasWarn && <div style={css('font-size: 12px; color: #F2B33D; line-height: 1.5')}>⚠ {m.warn}</div>}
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
  ));
}

/** One box per log category: folder, options, naming rule. */
export function LogBoxes({ logs }: { logs: LogBox[] }) {
  return logs.map((lc) => (
    <div key={lc.id} style={css(lc.boxStyle)}>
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
        <button type="button" onClick={lc.toggleAuto} aria-pressed={lc.autoPressed} style={css(lc.autoStyle)}>
          {lc.autoLabel}
        </button>
        <button type="button" onClick={lc.toggleSum} aria-pressed={lc.sumPressed} style={css(lc.sumStyle)}>
          {lc.sumLabel}
        </button>
        <label style={css('display: flex; align-items: center; gap: 6px; font-size: 11px; color: #8A93A2')}>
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
          <span style={css("font-family: 'JetBrains Mono', monospace; color: #C9CED8")}>{lc.pattern}</span>
        </span>
        <span>
          Tạo bởi: <span style={css('color: #E7E9EE')}>{lc.by}</span>
        </span>
        <span style={css('grid-column: 1 / -1')}>Nguồn: {lc.src}</span>
      </div>
    </div>
  ));
}

/** "Plugin AIDD theo team": the teams, their agents and the session naming note. */
export function TeamsBlock({ teams, addTeam }: { teams: TeamView[]; addTeam: () => void }) {
  return (
    <div style={css('display: flex; flex-direction: column; gap: 12px')}>
      <div
        style={css(
          'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px',
        )}
      >
        <div>
          <div
            style={css(
              'font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #8A93A2',
            )}
          >
            Plugin AIDD theo team
          </div>
          <div style={css('font-size: 12px; color: #A0A8B6; margin-top: 4px; line-height: 1.5')}>
            Dashboard đọc plugin để tạo danh sách agent. Bạn mở session để chỉnh cho chuẩn, dashboard đọc lại.
            Việc chạy phase, bàn giao, chạy lại phase (dùng lại session cũ) do plugin quyết định.
          </div>
        </div>
        <button
          type="button"
          style={css(
            'height: 34px; padding: 0 12px; border-radius: 9px; background: transparent; border: 1px dashed #4A5160; color: #C9CED8; font: inherit; font-size: 12px; cursor: pointer',
          )}
          onClick={addTeam}
        >
          + Thêm team
        </button>
      </div>
      {teams.map((tm) => (
        <div
          key={tm.id}
          style={css(
            'padding: 14px; border-radius: 12px; background: #0D0F13; border: 1px solid #262A33; display: flex; flex-direction: column; gap: 10px',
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
            <span style={css("font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #8A93A2")}>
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
            {tm.agents.map((ag, i) => (
              <div key={i} style={css(ag.style)}>
                <div style={css('display: flex; align-items: center; gap: 8px')}>
                  <span style={css(ag.dotStyle)}></span>
                  <span style={css('font-size: 13px; font-weight: 700')}>{ag.name}</span>
                  <span style={css('margin-left: auto; font-size: 11px; color: #A0A8B6')}>{ag.model}</span>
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
            ))}
          </div>
        </div>
      ))}
      <div
        style={css(
          'padding: 10px 12px; border-radius: 10px; background: #0D0F13; border: 1px dashed #343A47; font-size: 12px; color: #A0A8B6; line-height: 1.55',
        )}
      >
        <strong style={css('color: #E7E9EE')}>Nhận diện session → agent:</strong> dựa vào tên agent của plugin
        trong sự kiện SessionStart/SubagentStart của Claude Code hooks và transcript. Tên session theo dạng{' '}
        <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>
          &lt;công việc&gt; · &lt;agent&gt;
        </span>
        , ví dụ{' '}
        <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>
          PROJ-142 · Develop
        </span>
        .
      </div>
    </div>
  );
}
