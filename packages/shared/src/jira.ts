/** Priority as the design shows it. */
export type JiraPriority = 'Cao' | 'TB' | 'Thấp';

/** Jira's own grouping of statuses, used to order the board columns. */
export type JiraStatusCategory = 'todo' | 'doing' | 'done';

export interface JiraIssue {
  /** e.g. `PROJ-142` */
  key: string;
  title: string;
  /** Issue type name: Task, Story, Bug, Sub-task… */
  type: string;
  priority: JiraPriority;
  /** Status name as in Jira; the board has one column per status. */
  status: string;
  statusCategory: JiraStatusCategory;
  /** Due date, ISO `yyyy-mm-dd`. */
  due: string | null;
  /** Key of the parent of a sub-task; null for any other issue (the Epic of a story is not kept). */
  parentKey: string | null;
  /** Summary of that parent, as Jira sends it with the sub-task; names a parent that is not in the list. Absent in lists cached before 01/12/2026. */
  parentTitle?: string | null;
  /** ISO timestamp of resolution. */
  resolvedAt: string | null;
  /** Name of the active sprint; null when the team does not use sprints. */
  sprint: string | null;
  url: string;
  /** False for sub-tasks of the user's tickets that are assigned to someone else. */
  mine: boolean;
  /** Display name of the assignee; null when nobody is assigned. Absent in lists cached before 30/11/2026. */
  assignee?: string | null;
  /** ISO timestamp of creation. */
  created?: string | null;
}
