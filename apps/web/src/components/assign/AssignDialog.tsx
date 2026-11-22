import {
  ASSIGN_KINDS,
  EFFORT_LEVELS,
  MODEL_NAMES,
  type AssignDraft,
  type AssignKind,
  type AssignResult,
  type AssignSource,
  type EffortLevel,
  type ModelName,
} from '@dev-cockpit/shared';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api';
import { css } from '../../lib/css';
import {
  buildAssignView,
  initialChoice,
  requestOf,
  type AssignActions,
  type AssignChoice,
  type AssignView,
} from './assign.view';

/** The piece of work the dialog is opened for. */
export interface AssignTarget {
  source: AssignSource;
  ref: string;
}

const LABEL =
  'display: flex; flex-direction: column; gap: 6px; font-size: 12px; font-weight: 600; color: #C9CED8';
const SELECT =
  'height: 40px; padding: 0 10px; border-radius: 9px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 400';
const GROUP =
  'font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #8A93A2';
const SECONDARY =
  'height: 40px; padding: 0 14px; border-radius: 9px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 500; cursor: pointer';
const SVG = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

/** "Giao cho agent": design/prototype/Assign.dc.html, shown over the page it was opened from. */
export function AssignDialog({ target, onClose }: { target: AssignTarget; onClose: () => void }) {
  const [draft, setDraft] = useState<AssignDraft | null>(null);
  const [choice, setChoice] = useState<AssignChoice | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [state, setState] = useState<{
    submitting: boolean;
    error: string | null;
    result: AssignResult | null;
  }>({
    submitting: false,
    error: null,
    result: null,
  });

  useEffect(() => {
    let active = true;
    api
      .get<AssignDraft>(`/api/assign/draft?source=${target.source}&ref=${encodeURIComponent(target.ref)}`)
      .then((loaded) => {
        if (!active) return;
        setDraft(loaded);
        setChoice(initialChoice(loaded));
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : 'Không mở được việc này.');
      });
    return () => {
      active = false;
    };
  }, [target.source, target.ref]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const actions = useMemo<AssignActions>(() => {
    const change = (patch: Partial<AssignChoice>): void =>
      setChoice((current) => (current ? { ...current, ...patch } : current));
    return {
      setKind: (kind) => change({ kind }),
      setTeam: (teamId) => {
        const team = draft?.teams.find((candidate) => candidate.id === teamId);
        change({
          teamId,
          agent: team?.agents[0]?.ref ?? null,
          model: null,
          effort: null,
          repo: team?.repos[0] ?? null,
        });
      },
      // Picking an agent goes back to that agent's own model and effort.
      pickAgent: (agent) => change({ agent, model: null, effort: null }),
      setModel: (model) => change({ model }),
      setEffort: (effort) => change({ effort }),
      setRepo: (repo) => change({ repo }),
      setBranch: (branch) => change({ branch }),
      setSteps: (steps) => change({ steps }),
      setWhen: (when) => change({ when }),
      setPickedTime: (pickedTime) => change({ pickedTime }),
      start: () => {
        const request = draft && choice ? requestOf(draft, choice) : null;
        if (!request) return;
        setState({ submitting: true, error: null, result: null });
        api
          .post<AssignResult>('/api/assign', request)
          .then((result) => setState({ submitting: false, error: null, result }))
          .catch((error: unknown) =>
            setState({
              submitting: false,
              error: error instanceof Error ? error.message : 'Không giao được việc.',
              result: null,
            }),
          );
      },
      close: onClose,
    };
  }, [draft, choice, onClose]);

  const view = draft && choice ? buildAssignView(draft, choice, state, actions) : null;

  return (
    <div
      style={css(
        'position: fixed; inset: 0; z-index: 50; overflow-y: auto; background: rgba(5,6,9,0.72); color: #E7E9EE; font-family: Inter, system-ui, sans-serif; padding: 40px 16px; box-sizing: border-box; display: flex; justify-content: center; align-items: flex-start',
      )}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-title"
        style={css(
          'width: 100%; max-width: 600px; background: linear-gradient(180deg, #171A22 0%, #14161D 100%); border: 1px solid #262A33; border-radius: 16px; box-shadow: 0 24px 60px -20px rgba(0,0,0,0.9); display: flex; flex-direction: column',
        )}
      >
        <div
          style={css(
            'display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 20px; border-bottom: 1px solid #232731',
          )}
        >
          <h2 id="assign-title" style={css('margin: 0; font-size: 16px; font-weight: 600')}>
            Giao cho agent
          </h2>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            style={css(
              'width: 36px; height: 36px; border-radius: 9px; background: #1B1F28; border: 1px solid #2A2F3A; color: #C9CED8; cursor: pointer; display: flex; align-items: center; justify-content: center',
            )}
          >
            <svg width="16" height="16" {...SVG}>
              <path d="M18 6L6 18 M6 6l12 12"></path>
            </svg>
          </button>
        </div>
        {loadError && (
          <p role="alert" style={css('margin: 0; padding: 24px 20px; font-size: 13px; color: #FF8F8F')}>
            {loadError}
          </p>
        )}
        {!view && !loadError && (
          <p style={css('margin: 0; padding: 24px 20px; font-size: 13px; color: #8A93A2')}>Đang tải…</p>
        )}
        {view?.result && <Started result={view.result} onClose={onClose} />}
        {view && !view.result && <Form v={view} />}
      </section>
    </div>
  );
}

function Started({ result, onClose }: { result: AssignResult; onClose: () => void }) {
  return (
    <div style={css('padding: 24px 20px; display: flex; flex-direction: column; gap: 14px')}>
      <div
        role="status"
        style={css(
          'display: flex; gap: 12px; align-items: flex-start; padding: 14px; border-radius: 12px; background: rgba(95,212,156,0.08); border: 1px solid rgba(95,212,156,0.35)',
        )}
      >
        <span
          style={css(
            'width: 32px; height: 32px; border-radius: 10px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; color: #5FD49C; background: rgba(95,212,156,0.14); border: 1px solid rgba(95,212,156,0.38)',
          )}
        >
          <svg width="16" height="16" {...SVG}>
            <path d="M20 6L9 17l-5-5"></path>
          </svg>
        </span>
        <div style={css('display: flex; flex-direction: column; gap: 4px')}>
          <div style={css('font-size: 14px; font-weight: 600')}>{result.title}</div>
          <div style={css('font-size: 12px; color: #A0A8B6')}>{result.meta}</div>
        </div>
      </div>
      <div style={css('display: flex; flex-wrap: wrap; gap: 8px')}>
        <Link
          to="/agents"
          style={css(
            'height: 40px; padding: 0 14px; border-radius: 9px; background: #5B9BFF; color: #0B0D11; font-size: 13px; font-weight: 600; text-decoration: none; display: inline-flex; align-items: center',
          )}
        >
          Xem ở Agent &amp; phase
        </Link>
        <button type="button" onClick={onClose} style={css(SECONDARY)}>
          Đóng
        </button>
      </div>
    </div>
  );
}

function AgentCard({
  agent,
}: {
  agent: AssignView['teamAgents'][number] | (AssignView['ownAgents'][number] & { suggested?: boolean });
}) {
  return (
    <button type="button" aria-pressed={agent.pressed} onClick={agent.pick} style={css(agent.style)}>
      <span style={css(agent.avatarStyle)}>
        <svg width="15" height="15" {...SVG}>
          <path d={agent.icon}></path>
        </svg>
      </span>
      <span
        style={css(
          'flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; text-align: left',
        )}
      >
        <span style={css('font-size: 13px; font-weight: 600; color: #E7E9EE')}>
          {agent.name} <span style={css('font-weight: 400; color: #8A93A2')}>· {agent.model}</span>
        </span>
        <span style={css('font-size: 12px; color: #A0A8B6')}>{agent.does}</span>
      </span>
      {agent.suggested && (
        <span
          style={css(
            'font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px; color: #7FB2FF; background: rgba(127,178,255,0.14)',
          )}
        >
          Gợi ý
        </span>
      )}
    </button>
  );
}

function Form({ v }: { v: AssignView }) {
  const a = v.actions;
  return (
    <>
      <div style={css('padding: 18px 20px; display: flex; flex-direction: column; gap: 18px')}>
        <div
          style={css(
            'display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border-radius: 12px; background: #1B1F28; border: 1px solid #2A2F3A',
          )}
        >
          <div style={css('display: flex; align-items: center; gap: 8px; flex-wrap: wrap')}>
            <span style={css(v.task.chipStyle)}>{v.task.chip}</span>
            <span style={css("font-size: 13px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>
              {v.task.key}
            </span>
          </div>
          <div style={css('font-size: 14px; font-weight: 600; line-height: 1.4')}>{v.task.title}</div>
          <div style={css('font-size: 12px; color: #8A93A2')}>{v.task.meta}</div>
        </div>

        <label style={css(LABEL)}>
          Việc cần làm
          <select
            value={v.kind}
            onChange={(event) => a.setKind(event.target.value as AssignKind)}
            style={css(SELECT)}
          >
            {ASSIGN_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {kind}
              </option>
            ))}
          </select>
        </label>

        <fieldset
          style={css('border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px')}
        >
          <legend
            style={css('padding: 0; margin-bottom: 8px; font-size: 12px; font-weight: 600; color: #C9CED8')}
          >
            Agent
          </legend>
          <div
            style={css(
              'display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap',
            )}
          >
            <span style={css(GROUP)}>Team AIDD · đọc và ghi repo</span>
            {v.hasTeams && (
              <label
                style={css('display: flex; align-items: center; gap: 8px; font-size: 12px; color: #A0A8B6')}
              >
                Team
                <select
                  value={v.teamId}
                  onChange={(event) => a.setTeam(event.target.value)}
                  style={css(
                    'height: 32px; padding: 0 8px; border-radius: 8px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 12px',
                  )}
                >
                  {v.teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {!v.hasTeams && (
            <p style={css('margin: 0; font-size: 12px; line-height: 1.5; color: #8A93A2')}>
              Chưa có team nào. Thêm plugin AIDD của team ở{' '}
              <Link to="/settings#plugin-title">Module &amp; cài đặt</Link> để giao việc viết code.
            </p>
          )}
          {v.teamAgents.map((agent) => (
            <AgentCard key={agent.key} agent={agent} />
          ))}
          <span style={css(`margin-top: 6px; ${GROUP}`)}>Agent của dashboard · chỉ đọc</span>
          {v.ownAgents.map((agent) => (
            <AgentCard key={agent.key} agent={agent} />
          ))}
        </fieldset>

        <div style={css('display: flex; flex-wrap: wrap; gap: 12px')}>
          <label style={css(`flex: 1 1 180px; ${LABEL}`)}>
            Model
            <select
              value={v.model}
              onChange={(event) => a.setModel(event.target.value as ModelName)}
              style={css(SELECT)}
            >
              {MODEL_NAMES.map((model) => (
                <option key={model} value={model}>
                  {model}
                </option>
              ))}
            </select>
          </label>
          <label style={css(`flex: 1 1 140px; ${LABEL}`)}>
            Effort
            <select
              value={v.effort}
              onChange={(event) => a.setEffort(event.target.value as EffortLevel)}
              style={css(SELECT)}
            >
              {EFFORT_LEVELS.map((effort) => (
                <option key={effort} value={effort}>
                  {effort}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div style={css('margin-top: -10px; font-size: 12px; color: #8A93A2')}>{v.modelNote}</div>

        {v.writes && (
          <div style={css('display: flex; flex-wrap: wrap; gap: 12px')}>
            <label style={css(`flex: 1 1 180px; ${LABEL}`)}>
              Repo
              <select value={v.repo} onChange={(event) => a.setRepo(event.target.value)} style={css(SELECT)}>
                {v.repos.map((repo) => (
                  <option key={repo} value={repo}>
                    {repo}
                  </option>
                ))}
              </select>
            </label>
            <label style={css(`flex: 2 1 240px; ${LABEL}`)}>
              Branch
              <input
                type="text"
                value={v.branch}
                onChange={(event) => a.setBranch(event.target.value)}
                style={css(
                  "height: 40px; padding: 0 10px; border-radius: 9px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font-family: 'JetBrains Mono', monospace; font-size: 12px; box-sizing: border-box",
                )}
              />
            </label>
          </div>
        )}
        {v.noRepo && (
          <p role="status" style={css('margin: 0; font-size: 12px; color: #F2B33D')}>
            Không tìm thấy repo của team này trong Workspace AIDD.
          </p>
        )}
        {v.readsOnly && (
          <div
            style={css(
              'padding: 10px 12px; border-radius: 10px; background: #12141A; border: 1px solid #262A33; font-size: 12px; color: #A0A8B6',
            )}
          >
            Agent chỉ đọc thư mục{' '}
            <span style={css("font-family: 'JetBrains Mono', monospace; color: #C9CED8")}>logs/</span> và nội
            dung của việc này; không ghi file, không chạy lệnh.
          </div>
        )}

        <label style={css(LABEL)}>
          Hướng dẫn cho agent
          <textarea
            rows={5}
            value={v.steps}
            onChange={(event) => a.setSteps(event.target.value)}
            style={css(
              'padding: 10px 12px; border-radius: 9px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 400; line-height: 1.55; resize: vertical; white-space: pre-line',
            )}
          />
        </label>

        <fieldset style={css('border: 0; margin: 0; padding: 0')}>
          <legend
            style={css('padding: 0; margin-bottom: 8px; font-size: 12px; font-weight: 600; color: #C9CED8')}
          >
            Bắt đầu
          </legend>
          <div style={css('display: flex; flex-wrap: wrap; gap: 8px; align-items: center')}>
            {v.whens.map((when) => (
              <button
                key={when.id}
                type="button"
                aria-pressed={when.pressed}
                onClick={when.pick}
                style={css(when.style)}
              >
                {when.label}
              </button>
            ))}
            {v.picking && (
              <input
                type="time"
                aria-label="Giờ bắt đầu"
                value={v.pickedTime}
                onChange={(event) => a.setPickedTime(event.target.value)}
                style={css(
                  'height: 36px; padding: 0 10px; border-radius: 9px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; color-scheme: dark',
                )}
              />
            )}
          </div>
        </fieldset>
      </div>
      <div
        style={css(
          'padding: 16px 20px; border-top: 1px solid #232731; display: flex; flex-direction: column; gap: 10px',
        )}
      >
        <div style={css('font-size: 12px; line-height: 1.5; color: #8A93A2')}>{v.runNote}</div>
        {v.error && (
          <p role="alert" style={css('margin: 0; font-size: 12px; color: #FF8F8F')}>
            {v.error}
          </p>
        )}
        <div style={css('display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end')}>
          <button type="button" onClick={a.close} style={css(SECONDARY)}>
            Huỷ
          </button>
          <button
            type="button"
            onClick={a.start}
            disabled={!v.canStart}
            style={css(
              `height: 40px; padding: 0 16px; border-radius: 9px; background: #5B9BFF; border: 0; color: #0B0D11; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer${v.canStart ? '' : '; opacity: 0.5; cursor: default'}`,
            )}
          >
            {v.startLabel}
          </button>
        </div>
      </div>
    </>
  );
}
