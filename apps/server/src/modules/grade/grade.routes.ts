import { GRADE_SOURCE_TYPES, gradeCriteriaEditSchema } from '@dev-cockpit/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { GradeError, type GradeService } from './grade.service.js';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
const level = z.string().trim().min(1).max(200);
const score = z.number().int().min(1).max(5).nullable();
const periodId = z.string().regex(/^FY\d{4}_(1st|2nd)$/);
const reqKey = z.string().min(1).max(300);
const logFileName = z.string().min(1).max(200);

const memberParams = z.object({ id });
const topicParams = z.object({ topicId: id });
const scoreParams = z.object({ id, topicId: id });

const addMemberSchema = z.strictObject({ name: z.string().trim().min(1).max(80), track: level, level });
const updateMemberSchema = z
  .strictObject({ track: level.optional(), level: level.optional() })
  .refine((change) => change.track !== undefined || change.level !== undefined, 'Không có gì để đổi');
const windowSchema = z.strictObject({ levels: z.array(level).max(12) });
const scoreSchema = z
  .strictObject({ cur: score.optional(), target: score.optional() })
  .refine((change) => change.cur !== undefined || change.target !== undefined, 'Không có gì để đổi');
const noteSchema = z.strictObject({ text: z.string().max(4000) });
const reqNoteSchema = z.strictObject({ key: reqKey, text: z.string().max(2000) });
const reportTemplateSchema = z.strictObject({ text: z.string().max(20_000) });
const threadSchema = z.strictObject({ key: reqKey, text: z.string().trim().min(1).max(2000) });
const mapSchema = z.strictObject({ key: reqKey });
const saveExtractSchema = z.strictObject({ items: z.array(z.number().int().min(0).max(100)).max(100) });
const sourcesQuery = z.object({ period: periodId });
const addActionSchema = z.strictObject({
  period: periodId,
  type: z.enum(GRADE_SOURCE_TYPES),
  src: logFileName,
});
const stepTopicSchema = z.strictObject({ topic: id.nullable() });

/** Every write answers with the new state of the screen; agent jobs finish later (`grade.changed`). */
export function registerGradeRoutes(app: FastifyInstance, grade: GradeService): void {
  app.get('/api/grade', async () => grade.state());

  app.post('/api/grade/members', async (request) => grade.addMember(addMemberSchema.parse(request.body)));

  app.patch('/api/grade/members/:id', async (request) =>
    grade.updateMember(memberParams.parse(request.params).id, updateMemberSchema.parse(request.body)),
  );

  app.put('/api/grade/members/:id/window', async (request) =>
    grade.setWindow(memberParams.parse(request.params).id, windowSchema.parse(request.body).levels),
  );

  app.put('/api/grade/members/:id/scores/:topicId', async (request) => {
    const params = scoreParams.parse(request.params);
    return grade.setScore(params.id, params.topicId, scoreSchema.parse(request.body));
  });

  app.put('/api/grade/notes/:topicId', async (request) =>
    grade.setNote(topicParams.parse(request.params).topicId, noteSchema.parse(request.body).text),
  );

  // The key holds `|`, so it goes in the body, like the discussion routes.
  app.put('/api/grade/req-notes', async (request) => {
    const { key, text } = reqNoteSchema.parse(request.body);
    return grade.setReqNote(key, text);
  });

  app.put('/api/grade/criteria', async (request) => {
    // The answer is for the editor's user: a body of the wrong shape gets a Vietnamese message, not zod's.
    const parsed = gradeCriteriaEditSchema.safeParse(request.body);
    if (!parsed.success) throw new GradeError('Bộ tiêu chí gửi lên không đúng dạng', 400);
    return grade.saveCriteria(parsed.data);
  });

  app.put('/api/grade/report-template', async (request) =>
    grade.setReportTemplate(reportTemplateSchema.parse(request.body).text),
  );

  app.post('/api/grade/report', async () => grade.exportReport());

  app.post('/api/grade/evaluate', async () => grade.evaluate());

  app.post('/api/grade/proposals/accept-all', async () => grade.acceptAllProposals());

  app.post('/api/grade/proposals/:topicId/accept', async (request) =>
    grade.acceptProposal(topicParams.parse(request.params).topicId),
  );

  app.post('/api/grade/proposals/:topicId/dismiss', async (request) =>
    grade.dismissProposal(topicParams.parse(request.params).topicId),
  );

  app.post('/api/grade/threads', async (request) => {
    const { key, text } = threadSchema.parse(request.body);
    return grade.sendThreadMessage(key, text);
  });

  app.post('/api/grade/threads/map', async (request) => grade.requestMap(mapSchema.parse(request.body).key));

  app.post('/api/grade/members/:id/extract', async (request) =>
    grade.extractOneOnOne(memberParams.parse(request.params).id),
  );

  app.post('/api/grade/members/:id/extract/save', async (request) =>
    grade.saveExtract(memberParams.parse(request.params).id, saveExtractSchema.parse(request.body).items),
  );

  app.delete('/api/grade/members/:id/extract', async (request) =>
    grade.dismissExtract(memberParams.parse(request.params).id),
  );

  app.post('/api/grade/classify-inbox', async () => grade.classifyInbox());

  app.get('/api/grade/sources', async (request) =>
    grade.listSources(sourcesQuery.parse(request.query).period),
  );

  app.post('/api/grade/actions', async (request) => grade.addAction(addActionSchema.parse(request.body)));

  app.delete('/api/grade/actions/:id', async (request) =>
    grade.removeAction(memberParams.parse(request.params).id),
  );

  app.put('/api/grade/steps/:id/topic', async (request) =>
    grade.setStepTopic(memberParams.parse(request.params).id, stepTopicSchema.parse(request.body).topic),
  );
}
