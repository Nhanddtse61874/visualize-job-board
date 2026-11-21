import type { AgentRunsOverview } from '@dev-cockpit/shared';
import { useResource } from '../../lib/use-resource';

const EMPTY: AgentRunsOverview = {
  runs: [],
  roster: [],
  today: { tokens: 0, costUsd: 0 },
  summary: { openRuns: 0, runningPhases: 0, waitingHandoffs: 0, failedPhases: 0 },
  active: [],
  tickets: [],
};

function isOverview(value: unknown): value is AgentRunsOverview {
  const candidate = value as Partial<AgentRunsOverview> | null;
  return (
    typeof candidate === 'object' &&
    candidate !== null &&
    Array.isArray(candidate.runs) &&
    Array.isArray(candidate.roster) &&
    typeof candidate.summary === 'object' &&
    typeof candidate.today === 'object'
  );
}

/** The runs of "Agent & phase", kept current by the server. null until the first answer arrives. */
export function useAgentRuns(): AgentRunsOverview | null {
  const { data } = useResource('/api/agent-runs', 'agent-runs.changed');
  if (data === null) return null;
  // An answer of another shape means "nothing to show", never a broken screen.
  return isOverview(data) ? data : EMPTY;
}

/** The number next to "Agent & phase" in the navigation; null (no badge) while nothing is running or it is not known. */
export function useRunningPhases(): number | null {
  const { data } = useResource('/api/agent-runs', 'agent-runs.changed');
  const running = isOverview(data) ? data.summary.runningPhases : 0;
  return running > 0 ? running : null;
}
