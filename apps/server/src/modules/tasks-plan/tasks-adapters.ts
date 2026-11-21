import {
  PHASE_NAMES,
  formatDayMonth,
  slugify,
  toIsoDate,
  type OverviewTodo,
  type TaskStatus,
} from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { McpSources } from '../mcp-server/mcp-server.js';
import type { OverviewSources } from '../overview/overview-sources.js';
import type { TasksPlanService, TodoItem } from './tasks-plan.service.js';

/** Group that receives tasks added from the Overview when the user has no group yet. */
const DEFAULT_GROUP = { name: 'Việc cá nhân', kind: 'Cá nhân' } as const;
const STATUS_LABEL: Record<TaskStatus, string> = { todo: 'Chưa làm', active: 'Đang làm', done: 'Xong' };

const isoDay = (date: Date): string => toIsoDate(date);

function tagOf(item: TodoItem): string {
  if (item.kind === 'pdca') {
    return `${item.taskTitle} · PDCA ${item.phase ? PHASE_NAMES[item.phase].name : ''}`.trimEnd();
  }
  if (item.kind === 'check') {
    return item.done
      ? `${item.taskTitle} · đã xong`
      : `${item.taskTitle} · checklist ${item.checks?.done ?? 0}/${item.checks?.total ?? 0}`;
  }
  if (item.done) return `${item.groupName} · đã xong`;
  return `${item.due ? `Hạn ${formatDayMonth(item.due)} · ` : ''}${item.groupName} · việc đơn`;
}

/** The parts of the Overview that come from "Việc cá nhân & Plan". */
export function tasksOverviewPart(
  tasks: TasksPlanService,
  clock: Clock,
): Pick<OverviewSources, 'todos' | 'taskCounts' | 'addTask'> {
  const allTasks = () => tasks.board().groups.flatMap((group) => group.tasks);
  const changedToday = (updatedAt: string, today: string) => isoDay(new Date(updatedAt)) === today;

  return {
    todos: () => {
      const now = clock.now();
      const today = isoDay(now);
      const tomorrow = isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
      const updatedAt = new Map(allTasks().map((task) => [task.id, task.updatedAt]));
      const items = tasks
        .todoList()
        // Finished lines stay for the day they were finished, then leave the list.
        .filter((item) => !item.done || changedToday(updatedAt.get(item.taskId) ?? '', today))
        .map((item): OverviewTodo => ({
          text: item.text,
          tag: tagOf(item),
          done: item.done,
          hot: item.kind === 'task' && !item.done && item.due !== null && item.due <= tomorrow,
        }));
      return [...items.filter((item) => !item.done), ...items.filter((item) => item.done)];
    },

    taskCounts: () => {
      const today = isoDay(clock.now());
      const all = allTasks();
      const open = all.filter((task) => task.st !== 'done');
      const dues = open.flatMap((task) => (task.due ? [task.due] : [])).sort();
      const nearest = dues[0];
      return {
        open: open.length,
        groups: tasks.counts().groups,
        nearestDue: nearest
          ? `${dues.filter((due) => due === nearest).length} việc hạn ${formatDayMonth(nearest)}`
          : null,
        doneToday: all.filter((task) => task.st === 'done' && changedToday(task.updatedAt, today)).length,
      };
    },

    addTask: (text) => {
      const groups = tasks.board().groups;
      const group = groups.find((candidate) => candidate.kind === DEFAULT_GROUP.kind) ?? groups[0];
      const groupId = group?.id ?? tasks.createGroup(DEFAULT_GROUP.name, DEFAULT_GROUP.kind).id;
      tasks.addTask(groupId, text);
    },
  };
}

/** Personal tasks and plans for the dashboard's MCP tools. */
export function tasksMcpSources(tasks: TasksPlanService): McpSources {
  return {
    personalTasks: () =>
      tasks.listTasks().map((task) => ({
        title: task.title,
        group: task.groupName,
        status: STATUS_LABEL[task.status],
        due: task.due,
        hasPlan: task.plan !== null,
      })),
    planMarkdown: (title) => {
      const wanted = slugify(title);
      const withPlan = tasks.listTasks().filter((task) => task.plan !== null);
      const task =
        withPlan.find((candidate) => candidate.title === title) ??
        withPlan.find((candidate) => slugify(candidate.title) === wanted);
      return task ? tasks.getPlan(task.id).markdown : null;
    },
  };
}
