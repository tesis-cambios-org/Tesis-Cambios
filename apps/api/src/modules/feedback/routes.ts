import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  feedbackQuerySchema,
  feedbackCreateSchema,
  feedbackActionSchema,
} from '@el-flaco/contracts';
import type { AuthRuntime } from '../auth/auth.js';
import { ownerAccess } from '../owner/access.js';
import { AdminError } from '../administration/repository.js';
import { ClinicalError } from '../clinical/repository.js';
import { errorBody } from '../../shared/errors.js';
import { FeedbackUseCases } from './use-cases.js';
export async function registerFeedbackRoutes(
  app: FastifyInstance,
  options: { runtime?: AuthRuntime },
) {
  const use = options.runtime ? new FeedbackUseCases(options.runtime.pool) : null;
  const id = (params: unknown) => z.object({ id: z.uuid() }).parse(params).id;
  const page = z.object({ page: z.coerce.number().int().min(1).max(10000).default(1) }).strict();
  const key = (headers: Record<string, unknown>) => z.uuid().parse(headers['idempotency-key']);
  app.setErrorHandler((e, req, reply) => {
    if (e instanceof AdminError || e instanceof ClinicalError)
      return reply.code(e.status).send(errorBody(e.code, e.message, req.id));
    if (e instanceof z.ZodError)
      return reply
        .code(400)
        .send(
          errorBody(
            'INVALID_REQUEST',
            'Revisa el código de atención, puntuación y campos de la solicitud.',
            req.id,
          ),
        );
    throw e;
  });
  for (const role of ['owner', 'administrator'] as const) {
    const access = ownerAccess(options.runtime, role),
      root = '/api/v1/' + role + '/feedback';
    app.get(root, async (req, reply) => {
      const actor = await access(req, reply);
      if (actor && use) return use.list({ id: actor, role }, feedbackQuerySchema.parse(req.query));
    });
    app.get(root + '/:id', async (req, reply) => {
      const actor = await access(req, reply);
      if (actor && use) return use.detail({ id: actor, role }, id(req.params));
    });
    app.get(root + '/:id/events', async (req, reply) => {
      const actor = await access(req, reply);
      if (actor && use)
        return use.events({ id: actor, role }, id(req.params), page.parse(req.query).page);
    });
    if (role === 'owner')
      app.post(root, async (req, reply) => {
        const actor = await access(req, reply, true);
        if (actor && use)
          return use.create(actor, key(req.headers), feedbackCreateSchema.parse(req.body));
      });
    else
      app.post(root + '/:id', async (req, reply) => {
        const actor = await access(req, reply, true);
        if (actor && use)
          return use.act(
            actor,
            key(req.headers),
            id(req.params),
            feedbackActionSchema.parse(req.body),
          );
      });
  }
  app.get('/api/v1/public/reviews', async (req, reply) => {
    if (!use)
      return reply
        .code(503)
        .send(
          errorBody('UNAVAILABLE', 'Las opiniones no están disponibles en este momento.', req.id),
        );
    return use.published(page.parse(req.query).page);
  });
}
