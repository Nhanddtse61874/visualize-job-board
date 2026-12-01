import { DEFAULT_MEETING_SORT, MEETING_FILTERS, MEETING_SORTS } from '@dev-cockpit/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { MeetingsService } from './meetings.service.js';
import { MAX_TRANSCRIPT_BYTES } from './transcript-file.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const paramsSchema = z.object({ id: z.string().min(1).max(200) });
const listQuerySchema = z.object({
  filter: z.enum(MEETING_FILTERS).default('all'),
  q: z.string().max(200).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  sort: z.enum(MEETING_SORTS).default(DEFAULT_MEETING_SORT),
  page: z.coerce.number().int().min(0).max(100_000).optional(),
  size: z.coerce.number().int().min(1).max(100).default(8),
});
const weekQuerySchema = z.object({ start: isoDate });

/** Base64 length of the largest file accepted. */
const MAX_UPLOAD_CHARS = Math.ceil(MAX_TRANSCRIPT_BYTES / 3) * 4;
const uploadSchema = z.strictObject({
  /** Shown next to the log; never used as a path. */
  name: z.string().min(1).max(255),
  /** The file, base64-encoded. */
  content: z
    .string()
    .min(1)
    .max(MAX_UPLOAD_CHARS)
    .regex(/^[A-Za-z0-9+/]*={0,2}$/),
});
const noteSchema = z.strictObject({ text: z.string().trim().min(1).max(20_000) });

export function registerMeetingsRoutes(app: FastifyInstance, meetings: MeetingsService): void {
  app.get('/api/meetings/overview', async () => meetings.overview());

  app.get('/api/meetings', async (request) => meetings.list(listQuerySchema.parse(request.query)));

  app.get('/api/meetings/week', async (request) => meetings.week(weekQuerySchema.parse(request.query).start));

  app.get('/api/meetings/today', async () => meetings.today());

  app.post('/api/meetings/fetch-all', async () => ({ started: meetings.fetchAll() }));

  app.get('/api/meetings/:id', async (request) => meetings.detail(paramsSchema.parse(request.params).id));

  app.post('/api/meetings/:id/fetch', async (request) =>
    meetings.fetch(paramsSchema.parse(request.params).id),
  );

  app.post('/api/meetings/:id/upload', { bodyLimit: MAX_UPLOAD_CHARS + 2048 }, async (request) => {
    const { id } = paramsSchema.parse(request.params);
    const { name, content } = uploadSchema.parse(request.body);
    return meetings.upload(id, name, Buffer.from(content, 'base64'));
  });

  app.post('/api/meetings/:id/skip', async (request) => meetings.skip(paramsSchema.parse(request.params).id));

  app.post('/api/meetings/:id/note', async (request) => {
    const { id } = paramsSchema.parse(request.params);
    return meetings.saveNote(id, noteSchema.parse(request.body).text);
  });

  app.post('/api/meetings/:id/reopen', async (request) =>
    meetings.reopen(paramsSchema.parse(request.params).id),
  );
}
