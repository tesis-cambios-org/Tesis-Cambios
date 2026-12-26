import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  commerceQuerySchema,
  cartSchema,
  checkoutSchema,
  cashOpenSchema,
  cashCloseSchema,
  voidSaleSchema,
} from '@el-flaco/contracts';
import type { AuthRuntime } from '../auth/auth.js';
import { ownerAccess } from '../owner/access.js';
import { errorBody } from '../../shared/errors.js';
import {
  InventoryRepository,
  InventoryError,
  type InventoryActor,
} from '../inventory/repository.js';
import { CommerceQueries } from './queries.js';
import { CommerceUseCases } from './use-cases.js';
export async function registerCommerceRoutes(
  app: FastifyInstance,
  options: { runtime?: AuthRuntime },
) {
  const repo = options.runtime ? new InventoryRepository(options.runtime.pool) : null;
  const queries = repo ? new CommerceQueries(repo) : null,
    useCases = repo ? new CommerceUseCases(repo) : null;
  const id = (p: unknown) => z.object({ id: z.uuid() }).parse(p).id;
  const key = (h: Record<string, unknown>) => z.uuid().parse(h['idempotency-key']);
  app.setErrorHandler((e, req, reply) => {
    if (e instanceof InventoryError)
      return reply.code(e.status).send(errorBody(e.code, e.message, req.id));
    if (e instanceof z.ZodError)
      return reply
        .code(400)
        .send(
          errorBody(
            'INVALID_REQUEST',
            'Revisa los importes, cantidades y campos de la solicitud.',
            req.id,
          ),
        );
    throw e;
  });
  for (const role of ['cashier', 'administrator', 'owner'] as const) {
    const access = ownerAccess(options.runtime, role),
      prefix = '/api/v1/' + role + '/commerce';
    app.get(prefix + '/sales', async (req, reply) => {
      const actor = await access(req, reply);
      if (!actor || !queries) return;
      return queries.sales({ id: actor, role }, commerceQuerySchema.parse(req.query));
    });
    app.get(prefix + '/sales/:id', async (req, reply) => {
      const actor = await access(req, reply);
      if (!actor || !queries) return;
      return queries.sale({ id: actor, role }, id(req.params));
    });
    if (role === 'owner') continue;
    for (const scope of ['sessions', 'catalog', 'pending'] as const) {
      if (role === 'administrator' && scope !== 'sessions') continue;
      app.get(prefix + '/' + scope, async (req, reply) => {
        const actor = await access(req, reply);
        if (!actor || !queries) return;
        return queries[scope]({ id: actor, role }, commerceQuerySchema.parse(req.query));
      });
    }
    if (role === 'administrator') {
      app.post(prefix + '/sales/:id/void', async (req, reply) => {
        const actor = await access(req, reply, true);
        if (!actor || !useCases) return;
        return useCases.void(
          { id: actor, role },
          key(req.headers),
          id(req.params),
          voidSaleSchema.parse(req.body).reason,
        );
      });
    } else {
      app.post(prefix + '/sessions', async (req, reply) => {
        const actor = await access(req, reply, true);
        if (!actor || !useCases) return;
        return useCases.open({ id: actor, role }, key(req.headers), cashOpenSchema.parse(req.body));
      });
      app.post(prefix + '/sessions/:id/close', async (req, reply) => {
        const actor = await access(req, reply, true);
        if (!actor || !useCases) return;
        return useCases.close(
          { id: actor, role },
          key(req.headers),
          id(req.params),
          cashCloseSchema.parse(req.body),
        );
      });
      app.post(prefix + '/quote', async (req, reply) => {
        const actor = await access(req, reply, true);
        if (!actor || !useCases) return;
        return useCases.quote({ id: actor, role } as InventoryActor, cartSchema.parse(req.body));
      });
      app.post(prefix + '/sales', async (req, reply) => {
        const actor = await access(req, reply, true);
        if (!actor || !useCases) return;
        return useCases.checkout(
          { id: actor, role },
          key(req.headers),
          checkoutSchema.parse(req.body),
        );
      });
    }
  }
}
