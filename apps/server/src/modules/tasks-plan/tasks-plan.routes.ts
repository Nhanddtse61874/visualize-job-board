import {
  GROUP_KINDS,
  PDCA_PHASES,
  PLAN_IMPORT_MAX_CHARS,
  PLAN_ITEM_MAX_CHARS,
  PLAN_TEMPLATES,
  TASK_STATUSES,
} from '@dev-cockpit/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { TasksPlanService } from './tasks-plan.service.js';

const id = z.string().min(1).max(100);
const taskParams = z.object({ taskId: id });
const itemParams = z.object({ taskId: id, itemId: id });
const checkParams = z.object({ taskId: id, checkId: id });
const groupParams = z.object({ groupId: id });

const line = (max: number) => z.string().trim().min(1).max(max);
const phase = z.enum(PDCA_PHASES);

const groupSchema = z.strictObject({ name: line(120), kind: z.enum(GROUP_KINDS) });
const taskSchema = z.strictObject({ title: line(200) });
const taskPatchSchema = z.strictObject({
  status: z.enum(TASK_STATUSES).optional(),
  note: z.string().max(10_000).optional(),
  due: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});
const checkSchema = z.strictObject({ text: line(300) });
const checkPatchSchema = z.strictObject({ done: z.boolean() });
const planSchema = z.strictObject({ template: z.enum(PLAN_TEMPLATES) });
const importSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  // Its size is checked by the service, which can say so in words.
  content: z.string(),
});
const itemText = z
  .string()
  .trim()
  .min(1, 'Nội dung mục đang trống')
  .max(PLAN_ITEM_MAX_CHARS, 'Mục dài tối đa 3.000 ký tự');
const itemSchema = z.strictObject({ phase, text: itemText });
const itemPatchSchema = z.strictObject({ text: itemText });
const logSchema = z.strictObject({ text: line(10_000) });
const proposalSchema = z.strictObject({
  id,
  rows: z
    .array(
      z.strictObject({
        rid: id,
        kind: z.enum(['add', 'done', 'frame']),
        phase,
        text: z.string().max(3000),
        include: z.boolean(),
        refId: z.string().max(100).nullable(),
        value: z.string().max(5000).nullable(),
      }),
    )
    .max(100),
  includePhase: z.boolean(),
});

export function registerTasksPlanRoutes(app: FastifyInstance, tasks: TasksPlanService): void {
  app.get('/api/tasks', async () => tasks.board());

  app.post('/api/task-groups', async (request) => {
    const { name, kind } = groupSchema.parse(request.body);
    return tasks.createGroup(name, kind);
  });

  app.post('/api/task-groups/:groupId/tasks', async (request) => {
    const { groupId } = groupParams.parse(request.params);
    return tasks.addTask(groupId, taskSchema.parse(request.body).title);
  });

  app.patch('/api/tasks/:taskId', async (request) => {
    const { taskId } = taskParams.parse(request.params);
    return tasks.updateTask(taskId, taskPatchSchema.parse(request.body));
  });

  app.post('/api/tasks/:taskId/checks', async (request) => {
    const { taskId } = taskParams.parse(request.params);
    return tasks.addCheck(taskId, checkSchema.parse(request.body).text);
  });

  app.patch('/api/tasks/:taskId/checks/:checkId', async (request) => {
    const { taskId, checkId } = checkParams.parse(request.params);
    return tasks.setCheck(taskId, checkId, checkPatchSchema.parse(request.body).done);
  });

  app.post('/api/tasks/:taskId/plan', async (request) => {
    const { taskId } = taskParams.parse(request.params);
    return tasks.createPlan(taskId, planSchema.parse(request.body).template);
  });

  app.post(
    '/api/tasks/:taskId/plan/import',
    // JSON escapes can make the body several times the size of the text.
    { bodyLimit: 6 * PLAN_IMPORT_MAX_CHARS + 1024 },
    async (request) => {
      const { taskId } = taskParams.parse(request.params);
      const { name, content } = importSchema.parse(request.body);
      return tasks.importPlan(taskId, name, content);
    },
  );

  app.post('/api/tasks/:taskId/plan/items', async (request) => {
    const { taskId } = taskParams.parse(request.params);
    const body = itemSchema.parse(request.body);
    return tasks.addItem(taskId, body.phase, body.text);
  });

  app.patch('/api/tasks/:taskId/plan/items/:itemId', async (request) => {
    const { taskId, itemId } = itemParams.parse(request.params);
    return tasks.editItem(taskId, itemId, itemPatchSchema.parse(request.body).text);
  });

  app.post('/api/tasks/:taskId/plan/items/:itemId/cycle', async (request) => {
    const { taskId, itemId } = itemParams.parse(request.params);
    return tasks.cycleItem(taskId, itemId);
  });

  app.delete('/api/tasks/:taskId/plan/items/:itemId', async (request) => {
    const { taskId, itemId } = itemParams.parse(request.params);
    return tasks.removeItem(taskId, itemId);
  });

  app.post('/api/tasks/:taskId/plan/undo', async (request) => {
    const { taskId } = taskParams.parse(request.params);
    return tasks.undo(taskId);
  });

  app.post('/api/tasks/:taskId/plan/cycle-proposal', async (request) => {
    const { taskId } = taskParams.parse(request.params);
    return tasks.proposeCycle(taskId);
  });

  app.post('/api/tasks/:taskId/logs', async (request) => {
    const { taskId } = taskParams.parse(request.params);
    return tasks.submitLog(taskId, logSchema.parse(request.body).text);
  });

  app.put('/api/tasks/:taskId/proposal', async (request) => {
    const { taskId } = taskParams.parse(request.params);
    const { id: proposalId, ...draft } = proposalSchema.parse(request.body);
    return tasks.updateProposal(taskId, draft, proposalId);
  });

  app.post('/api/tasks/:taskId/proposal/refresh', async (request) => {
    const { taskId } = taskParams.parse(request.params);
    return tasks.refreshProposal(taskId);
  });

  app.post('/api/tasks/:taskId/proposal/apply', async (request) => {
    const { taskId } = taskParams.parse(request.params);
    const { id: proposalId, ...draft } = proposalSchema.parse(request.body);
    return tasks.applyProposal(taskId, draft, proposalId);
  });

  app.delete('/api/tasks/:taskId/proposal', async (request) => {
    const { taskId } = taskParams.parse(request.params);
    return tasks.dismissProposal(taskId);
  });
}
