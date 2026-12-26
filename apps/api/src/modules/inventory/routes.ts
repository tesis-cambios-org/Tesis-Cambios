import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  inventoryQuerySchema,
  inventoryReceiptSchema,
  inventoryAdjustmentSchema,
  inventoryLotStatusSchema,
  inventoryReversalSchema,
  consumptionCreateSchema,
  consumptionActionSchema,
} from '@el-flaco/contracts';
import type { AuthRuntime } from '../auth/auth.js';
import { ownerAccess } from '../owner/access.js';
import { errorBody } from '../../shared/errors.js';
import { InventoryRepository, InventoryError, type InventoryActor } from './repository.js';
import { InventoryQueries } from './queries.js';
import { InventoryUseCases } from './use-cases.js';
export async function registerInventoryRoutes(
  app: FastifyInstance,
  options: { runtime?: AuthRuntime },
) {
  const runtime = options.runtime,
    repo = runtime ? new InventoryRepository(runtime.pool) : null;
  const queries = repo ? new InventoryQueries(repo) : null,
    useCases = repo ? new InventoryUseCases(repo) : null;
  const id = (params: unknown) => z.object({ id: z.uuid() }).parse(params).id;
  const key = (headers: Record<string, unknown>) => z.uuid().parse(headers['idempotency-key']);
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof InventoryError)
      return reply.code(error.status).send(errorBody(error.code, error.message, request.id));
    if (error instanceof z.ZodError)
      return reply
        .code(400)
        .send(
          errorBody(
            'INVALID_REQUEST',
            'Revisa las cantidades, fechas y campos de la solicitud.',
            request.id,
          ),
        );
    throw error;
  });
  for (const role of ['administrator', 'veterinarian', 'cashier'] as const) {
    const access = ownerAccess(runtime, role),
      prefix = '/api/v1/' + role + '/inventory';
    for (const scope of ['products', 'lots', 'operations', 'consumptions', 'pharmacy'] as const) {
      if (scope === 'operations' && role !== 'administrator') continue;
      if (scope === 'consumptions' && role !== 'veterinarian') continue;
      if (scope === 'pharmacy' && role === 'administrator') continue;
      app.get(prefix + '/' + scope, async (req, reply) => {
        const actorId = await access(req, reply);
        if (!actorId || !queries) return;
        return queries[scope]({ id: actorId, role }, inventoryQuerySchema.parse(req.query));
      });
    }
    if (role === 'administrator') {
      app.post(prefix + '/receipts', async (req, reply) => {
        const actorId = await access(req, reply, true);
        if (!actorId || !useCases) return;
        return useCases.receipt(
          { id: actorId, role },
          key(req.headers),
          inventoryReceiptSchema.parse(req.body),
        );
      });
      for (const action of ['adjust', 'status'] as const)
        app.post(prefix + '/lots/:id/' + action, async (req, reply) => {
          const actorId = await access(req, reply, true);
          if (!actorId || !useCases) return;
          const actor: InventoryActor = { id: actorId, role };
          return action === 'adjust'
            ? useCases.adjust(
                actor,
                key(req.headers),
                id(req.params),
                inventoryAdjustmentSchema.parse(req.body),
              )
            : useCases.lotStatus(
                actor,
                key(req.headers),
                id(req.params),
                inventoryLotStatusSchema.parse(req.body),
              );
        });
      app.post(prefix + '/operations/:id/reverse', async (req, reply) => {
        const actorId = await access(req, reply, true);
        if (!actorId || !useCases) return;
        return useCases.reverse(
          { id: actorId, role },
          key(req.headers),
          id(req.params),
          inventoryReversalSchema.parse(req.body).reason,
        );
      });
    }
    if (role === 'veterinarian') {
      app.post(prefix + '/consumptions', async (req, reply) => {
        const actorId = await access(req, reply, true);
        if (!actorId || !useCases) return;
        return useCases.createConsumption(
          { id: actorId, role },
          key(req.headers),
          consumptionCreateSchema.parse(req.body),
        );
      });
      app.post(prefix + '/consumptions/:id', async (req, reply) => {
        const actorId = await access(req, reply, true);
        if (!actorId || !useCases) return;
        return useCases.actConsumption(
          { id: actorId, role },
          key(req.headers),
          id(req.params),
          consumptionActionSchema.parse(req.body),
        );
      });
    }
  }
}
