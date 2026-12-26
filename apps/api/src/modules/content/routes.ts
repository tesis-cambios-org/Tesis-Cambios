import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  contentKeySchema,
  contentSaveSchema,
  contentPublishSchema,
  contentWithdrawSchema,
  contentRecordSchema,
  contentListSchema,
  publishedContentSchema,
} from '@el-flaco/contracts';
import type { AuthRuntime } from '../auth/auth.js';
import { ownerAccess } from '../owner/access.js';
import { AdminRepository, AdminError, conflict, missing } from '../administration/repository.js';
import { errorBody } from '../../shared/errors.js';
const dto = (r: Record<string, unknown>) =>
  contentRecordSchema.parse({ ...r, publishedVersion: r.published_version ?? null });
export async function registerContentRoutes(
  app: FastifyInstance,
  options: { runtime?: AuthRuntime },
) {
  const runtime = options.runtime,
    access = ownerAccess(runtime, 'administrator'),
    repo = runtime ? new AdminRepository(runtime.pool) : null;
  app.setErrorHandler((e, req, reply) => {
    if (e instanceof AdminError)
      return reply.code(e.status).send(errorBody(e.code, e.message, req.id));
    if (e instanceof z.ZodError)
      return reply
        .code(400)
        .send(
          errorBody(
            'INVALID_REQUEST',
            'Revisa el contenido y confirma su validación antes de publicar.',
            req.id,
          ),
        );
    throw e;
  });
  app.get('/api/v1/administrator/content', async (req, reply) => {
    const actor = await access(req, reply);
    if (!actor || !repo) return;
    return repo.read(actor, async (c) => {
      const rows = (await c.query('SELECT * FROM public_content')).rows;
      return contentListSchema.parse({
        items: contentKeySchema.options.map((key) => {
          const r = rows.find((r) => r.key === key);
          return r
            ? dto(r)
            : { key, version: 0, draft: null, published: null, publishedVersion: null };
        }),
      });
    });
  });
  app.post('/api/v1/administrator/content/:key', async (req, reply) => {
    const actor = await access(req, reply, true);
    if (!actor || !repo) return;
    const key = contentKeySchema.parse((req.params as { key: string }).key),
      input = contentSaveSchema.parse(req.body),
      requestKey = z.uuid().parse(req.headers['idempotency-key']);
    if (input.value.key !== key) throw conflict('El tipo de contenido no coincide.');
    return repo.mutation(actor, requestKey, 'content-save', { key, ...input }, [], async (c) => {
      const old = (await c.query('SELECT * FROM public_content WHERE key=$1', [key])).rows[0];
      if ((old?.version ?? 0) !== input.version) throw conflict();
      const id = old?.id ?? randomUUID();
      const row = (
        await c.query(
          'INSERT INTO public_content(key,id,version,draft) VALUES($1,$2,1,$3) ON CONFLICT(key) DO UPDATE SET version=public_content.version+1,draft=EXCLUDED.draft RETURNING *',
          [key, id, JSON.stringify(input.value)],
        )
      ).rows[0];
      await repo.audit(c, actor, 'content', id, input.reason, old ?? null, row, 'save');
      return dto(row);
    });
  });
  for (const action of ['publish', 'withdraw'] as const)
    app.post('/api/v1/administrator/content/:key/' + action, async (req, reply) => {
      const actor = await access(req, reply, true);
      if (!actor || !repo) return;
      const key = contentKeySchema.parse((req.params as { key: string }).key),
        input =
          action === 'publish'
            ? contentPublishSchema.parse(req.body)
            : contentWithdrawSchema.parse(req.body),
        requestKey = z.uuid().parse(req.headers['idempotency-key']);
      return repo.mutation(
        actor,
        requestKey,
        'content-' + action,
        { key, ...input },
        [],
        async (c) => {
          const old = (await c.query('SELECT * FROM public_content WHERE key=$1', [key])).rows[0];
          if (!old) throw missing();
          if (old.version !== input.version) throw conflict();
          const row = (
            await c.query(
              action === 'publish'
                ? 'UPDATE public_content SET version=version+1,published=draft,published_version=version WHERE key=$1 RETURNING *'
                : 'UPDATE public_content SET version=version+1,published=NULL,published_version=NULL WHERE key=$1 RETURNING *',
              [key],
            )
          ).rows[0];
          await repo.audit(c, actor, 'content', old.id, input.reason, old, row, action);
          return dto(row);
        },
      );
    });
  app.get('/api/v1/public/content', async (req, reply) => {
    if (!runtime)
      return reply.code(503).send(errorBody('UNAVAILABLE', 'Contenido no disponible.', req.id));
    return publishedContentSchema.parse({
      items: (
        await runtime.pool.query(
          'SELECT published FROM public_content WHERE published IS NOT NULL ORDER BY key',
        )
      ).rows.map((r) => r.published),
    });
  });
}
