import type { AgentRole, OwnAgentId, TeamAgent } from '@dev-cockpit/shared';
import { roleKindOf, type RoleKind } from './aidd-conventions.js';

/** Colour, icon and task wording of each agent, from ROLE in design/prototype/Agents.dc.html. */
type RoleLook = Pick<AgentRole, 'color' | 'icon' | 'task'>;

const AIDD_ROLES: Record<RoleKind, RoleLook & { name: string }> = {
  lead: {
    name: 'Team Lead',
    color: '#7FB2FF',
    icon: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
    task: 'phân tích requirement và rã task',
  },
  design: {
    name: 'Design',
    color: '#B3A6FF',
    icon: 'M12 19l7-7 3 3-7 7-3-3z M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z M2 2l7.586 7.586 M11 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    task: 'thiết kế giải pháp',
  },
  dev: {
    name: 'Develop',
    color: '#5FD49C',
    icon: 'M16 18l6-6-6-6 M8 6l-6 6 6 6',
    task: 'implement theo design',
  },
  qa: {
    name: 'QA',
    color: '#F2B33D',
    icon: 'M9 3h6 M10 3v6L4 20a1 1 0 0 0 1 1.5h14A1 1 0 0 0 20 20L14 9V3',
    task: 'viết UT, ST và chạy test',
  },
};

const OWN_ROLES: Record<OwnAgentId, RoleLook & { name: string }> = {
  supervisor: {
    name: 'Supervisor',
    color: '#E89BD8',
    icon: 'M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M8.21 13.89L7 23l5-3 5 3-1.21-9.12',
    task: 'đánh giá grade roles',
  },
  planner: {
    name: 'Planner',
    color: '#F5A97F',
    icon: 'M9 2h6v4H9z M9 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3 M9 13h6 M9 17h4',
    task: 'đọc nhật ký và đề xuất cập nhật plan',
  },
  assistant: {
    name: 'Assistant',
    color: '#A0A8B6',
    icon: 'M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z',
    task: 'gợi ý lịch và việc trong ngày',
  },
  scribe: {
    name: 'Scribe',
    color: '#4FD1C5',
    icon: 'M12 20h9 M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z',
    task: 'sửa chính tả, phân loại và tóm tắt log họp',
  },
};

/**
 * A plain Claude Code session given a ticket through "Giao cho agent": no agent of a team, the
 * session works as the plugins and skills installed in Claude Code tell it to.
 */
export function sessionRole(model: string): AgentRole {
  return {
    id: 'claude-code',
    name: 'Claude Code',
    model,
    color: '#5FD49C',
    icon: 'M4 17l6-6-6-6 M12 19h8',
    task: 'làm việc được giao trong repo',
  };
}

/** An agent the design has no look for: neutral colour, the chip icon of the navigation. */
const OTHER_ROLE: Pick<AgentRole, 'color' | 'icon'> = {
  color: '#C9CED8',
  icon: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z M9 9h6v6H9z M9 1v3 M15 1v3 M9 20v3 M15 20v3 M20 9h3 M20 14h3 M1 9h3 M1 14h3',
};

const MAX_TASK = 120;

/** The role of a plugin agent. Name and model are the plugin's; the look follows the agent's kind. */
export function aiddRole(agent: Pick<TeamAgent, 'name' | 'model' | 'role'>): AgentRole {
  const kind = roleKindOf(agent.name);
  if (kind) {
    const look = AIDD_ROLES[kind];
    return {
      id: kind,
      name: agent.name,
      model: agent.model,
      color: look.color,
      icon: look.icon,
      task: look.task,
    };
  }
  const slug = agent.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'agent';
  return {
    id: slug,
    name: agent.name,
    model: agent.model,
    ...OTHER_ROLE,
    task: (agent.role || agent.name).slice(0, MAX_TASK),
  };
}

/** The role of one of the design's four AIDD agents, with the name the design gives it. */
export function designRole(kind: RoleKind, model: string): AgentRole {
  const look = AIDD_ROLES[kind];
  return { id: kind, name: look.name, model, color: look.color, icon: look.icon, task: look.task };
}

export function ownRole(agent: OwnAgentId, model: string): AgentRole {
  const look = OWN_ROLES[agent];
  return { id: agent, name: look.name, model, color: look.color, icon: look.icon, task: look.task };
}
