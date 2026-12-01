import {
  NOT_STARTED_LABEL,
  OWN_PLUGIN,
  formatPhaseDuration,
  formatUsd,
  runStateOf,
  toIsoDate,
  type ActivePhase,
  type AgentRun,
  type AgentRunsOverview,
  type OverviewAttention,
  type OverviewPhase,
  type OverviewTimelineItem,
  type RunState,
  type TicketAgentStatus,
  type TicketWork,
  type WorkStatus,
} from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { OverviewSources } from '../overview/overview-sources.js';
import type { AgentRunsService } from './agent-runs.service.js';

/** Run types of the dashboard's own agents; they are not work on a ticket. */
export const OWN_TYPES = new Set(['Grade', 'Log', 'Plan', 'Assist']);
const WORK_STATUS: Record<RunState, WorkStatus> = {
  waiting: 'waiting',
  failed: 'failed',
  running: 'running',
  pending: 'idle',
  done: 'done',
};
const MINUTE_MS = 60_000;

/** `3 phút trước`, `2 giờ trước`, `vừa xong`. */
function ago(iso: string | null, now: Date): string {
  if (!iso) return 'hôm nay';
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / MINUTE_MS);
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} giờ trước` : `${Math.floor(hours / 24)} ngày trước`;
}

/** When a phase stopped: its start plus its duration. */
function endOf(run: AgentRun | undefined, phaseIndex: number): string | null {
  const phase = run?.phases[phaseIndex];
  if (!phase?.startedAt) return null;
  return new Date(new Date(phase.startedAt).getTime() + (phase.durationMs ?? 0)).toISOString();
}

function phaseCard(phase: ActivePhase): OverviewPhase {
  const position = `Phase ${phase.phaseIndex + 1}/${phase.phaseCount}`;
  const step =
    phase.status === 'running'
      ? `${position} · đang chạy`
      : phase.status === 'waiting'
        ? phase.next
          ? `Xong · chờ bạn xác nhận bàn giao → ${phase.next}`
          : 'Xong · chờ bạn duyệt kết quả'
        : `Lỗi: ${phase.error ?? 'phase dừng giữa chừng'}`;
  return {
    name: phase.session,
    model: phase.parent ? `${phase.model} · sub-task của ${phase.parent}` : phase.model,
    task: phase.key,
    title: phase.title,
    status: phase.status,
    handoff: phase.status === 'waiting' && phase.next !== null,
    progress: phase.status === 'failed' ? 100 : Math.floor(((phase.phaseIndex + 1) * 100) / phase.phaseCount),
    step,
    time: formatPhaseDuration(phase.durationMs),
    cost: formatUsd(phase.costUsd),
    ctx: phase.contextPercent ? `${phase.contextPercent}%` : '—',
  };
}

/** What the Jira board says about a ticket; null when no agent has touched it yet. */
function ticketWork(ticket: TicketAgentStatus): TicketWork | null {
  if (ticket.subtasks && ticket.status === 'done') {
    // Team Lead is done: the ticket stands where its sub-tasks stand.
    const counts = ticket.subtasks;
    const parts = [
      counts.waiting ? `${counts.waiting} chờ bạn` : '',
      counts.failed ? `${counts.failed} lỗi` : '',
      counts.running ? `${counts.running} đang chạy` : '',
    ].filter(Boolean);
    const worst = (['waiting', 'failed', 'running'] as const).find((state) => counts[state] > 0);
    if (worst) return { status: WORK_STATUS[worst], text: `Team Lead ✓ · ${parts.join(' · ')}` };
    if (counts.pending) return { status: 'idle', text: `Team Lead ✓ · ${counts.pending} chưa chạy` };
    return { status: 'done', text: `Team Lead ✓ · ${counts.done} xong` };
  }
  if (ticket.status === 'pending') {
    // Nothing runs, but a phase may have finished: say so, as Agent & phase does.
    return ticket.label === NOT_STARTED_LABEL ? null : { status: 'idle', text: ticket.label };
  }
  if (ticket.status === 'waiting') {
    return { status: 'waiting', text: ticket.label.replace('Chờ xác nhận bàn giao', 'Chờ bạn xác nhận') };
  }
  if (ticket.status === 'done') {
    return { status: 'done', text: ticket.end ? `Hoàn tất · ${ticket.end}` : 'Hoàn tất' };
  }
  return { status: WORK_STATUS[ticket.status], text: ticket.label };
}

/**
 * Where the user can act on the result of a phase that waits for them: a proposal of the Planner or the
 * Supervisor is dealt with on its own screen, anything else is reviewed on Agent & phase.
 */
function resultLinkOf(run: AgentRun | undefined): string {
  if (run?.plugin !== OWN_PLUGIN) return '/agents';
  return run.key === 'GRADE' ? '/grade' : '/tasks';
}

/** The parts of the Overview that come from "Agent & phase". */
export function agentRunsOverviewPart(
  agentRuns: AgentRunsService,
  clock: Clock,
): Pick<OverviewSources, 'phases' | 'ticketWork' | 'agentTimeline' | 'agentAttention' | 'doneByAgentToday'> {
  // One Overview request asks for several parts in a row; they share one build of the runs.
  let cached: AgentRunsOverview | null = null;
  const current = (): AgentRunsOverview => {
    if (!cached) {
      cached = agentRuns.overview();
      setImmediate(() => (cached = null));
    }
    return cached;
  };
  const ticketRuns = () => current().runs.filter((run) => !OWN_TYPES.has(run.type));

  return {
    phases: () => current().active.map(phaseCard),

    ticketWork: () => {
      const work = new Map<string, TicketWork>();
      for (const ticket of current().tickets) {
        const entry = ticketWork(ticket);
        if (entry) work.set(ticket.key, entry);
      }
      return work;
    },

    // Today's hand-overs from a Team Lead to the sub-tasks it split a ticket into.
    agentTimeline: () => {
      const today = toIsoDate(clock.now());
      const runs = ticketRuns();
      return runs.flatMap((run): OverviewTimelineItem[] => {
        if (!run.lead || !run.doneAt || toIsoDate(new Date(run.doneAt)) !== today) return [];
        const children = runs.filter((child) => child.parent === run.key);
        const files = run.phases[0]?.out ?? [];
        const receiver = children[0]?.phases[0]?.role.name;
        return [
          {
            at: run.doneAt,
            until: null,
            title: `${run.key} · ${run.phases[0]?.role.name ?? 'Team Lead'} rã thành ${children.length + run.manual} sub-task`,
            meta: files.length
              ? `Bàn giao ${files.join(', ')}${receiver ? ` cho ${receiver} của từng sub-task` : ''}`
              : 'Đã rã ticket thành sub-task',
            kind: 'agent',
            action: null,
          },
        ];
      });
    },

    agentAttention: () => {
      const now = clock.now();
      const overview = current();
      const runById = new Map(overview.runs.map((run) => [run.id, run]));
      return overview.active.flatMap((phase): OverviewAttention[] => {
        if (phase.status === 'running') return [];
        const end = endOf(runById.get(phase.runId), phase.phaseIndex);
        const when = ago(end, now);
        const occurrence = `${phase.runId}:${phase.phaseIndex}:${end ?? ''}`;
        return phase.status === 'waiting'
          ? [
              {
                id: `approve:${occurrence}`,
                kind: 'approve',
                when,
                title: phase.next
                  ? `${phase.key} · ${phase.agent} xong, chờ bạn xác nhận bàn giao → ${phase.next}`
                  : `${phase.key} · ${phase.agent} xong, chờ bạn duyệt kết quả`,
                action: phase.next
                  ? { label: 'Mở session', link: '/agents' }
                  : { label: 'Xem kết quả', link: resultLinkOf(runById.get(phase.runId)) },
              },
            ]
          : [
              {
                id: `error:${occurrence}`,
                kind: 'error',
                when,
                title: `${phase.key} · ${phase.agent}: ${phase.error ?? 'phase dừng vì lỗi'}`,
                action: { label: 'Xem session', link: '/agents' },
              },
            ];
      });
    },

    // Tickets whose last phase finished today.
    doneByAgentToday: () => {
      const today = toIsoDate(clock.now());
      return ticketRuns().filter((run) => {
        if (run.lead || runStateOf(run) !== 'done') return false;
        // The day it became done: when it was accepted (approval, close, merge…), not only when the agent stopped.
        const accepted = run.phases.flatMap((phase) => (phase.settledAt ? [phase.settledAt] : [])).sort();
        const last = run.phases.findLastIndex((phase) => phase.startedAt !== null);
        const end = accepted.at(-1) ?? endOf(run, last);
        return end !== null && toIsoDate(new Date(end)) === today;
      }).length;
    },
  };
}
