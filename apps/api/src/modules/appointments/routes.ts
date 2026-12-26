import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  bookingInputSchema,
  bookingActionSchema,
  bookingAvailabilityQuerySchema,
  bookingListQuerySchema,
  bookingDateSchema,
} from '@el-flaco/contracts';
import type { AuthRuntime } from '../auth/auth.js';
import { ownerAccess } from '../owner/access.js';
import { errorBody } from '../../shared/errors.js';
import { AgendaError, AgendaRepository } from './repository.js';

export async function registerAgendaRoutes(
  app: FastifyInstance,
  options: { runtime?: AuthRuntime },
) {
  const repo = options.runtime
    ? new AgendaRepository(options.runtime.pool, options.runtime.config)
    : null;
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AgendaError)
      return reply.code(error.status).send(errorBody(error.code, error.message, request.id));
    throw error;
  });
  function parse<T>(
    schema: z.ZodType<T>,
    data: unknown,
    request: FastifyRequest,
    reply: FastifyReply,
  ) {
    const parsed = schema.safeParse(data);
    if (parsed.success) return parsed.data;
    const body = errorBody('VALIDATION_ERROR', 'Revisa los campos indicados.', request.id);
    body.error.fields = {};
    for (const [key, values] of Object.entries(z.flattenError(parsed.error).fieldErrors))
      if (Array.isArray(values)) body.error.fields[key] = values;
    reply.code(400).send(body);
    return undefined;
  }
  const itemId = (request: FastifyRequest) => {
    const id = z.uuid().safeParse((request.params as { id?: string }).id);
    if (!id.success)
      throw new AgendaError(404, 'NOT_FOUND', 'No encontramos esta cita en tu cuenta.');
    return id.data;
  };
  const key = (request: FastifyRequest) => {
    const parsed = z.uuid().safeParse(request.headers['idempotency-key']);
    if (!parsed.success)
      throw new AgendaError(
        400,
        'IDEMPOTENCY_KEY_REQUIRED',
        'Falta el identificador de este intento. Recarga el formulario.',
      );
    return parsed.data;
  };
  for (const role of ['owner', 'veterinarian'] as const) {
    const access = ownerAccess(options.runtime, role);
    const prefix = '/api/v1/' + role + '/appointments';
    app.get(prefix, async (request, reply) => {
      const actor = await access(request, reply);
      if (!actor || !repo) return;
      const query = parse(bookingListQuerySchema, request.query, request, reply);
      if (query) return repo.list({ id: actor, role }, query);
    });
    app.get(prefix + '/:id', async (request, reply) => {
      const actor = await access(request, reply);
      if (!actor || !repo) return;
      return repo.get({ id: actor, role }, itemId(request));
    });
    app.get(prefix + '/:id/availability', async (request, reply) => {
      const actor = await access(request, reply);
      if (!actor || !repo) return;
      const query = parse(
        z.object({ date: bookingDateSchema }).strict(),
        request.query,
        request,
        reply,
      );
      if (query) return repo.changeAvailability({ id: actor, role }, itemId(request), query.date);
    });
    app.post(prefix + '/:id/actions', async (request, reply) => {
      const actor = await access(request, reply, true);
      if (!actor || !repo) return;
      const input = parse(bookingActionSchema, request.body, request, reply);
      if (input) return repo.act({ id: actor, role }, itemId(request), input, key(request));
    });
  }
  const access = ownerAccess(options.runtime);
  app.get('/api/v1/owner/booking-catalog', async (request, reply) => {
    const owner = await access(request, reply);
    if (!owner || !repo) return;
    return repo.catalog();
  });
  app.get('/api/v1/owner/availability', async (request, reply) => {
    const owner = await access(request, reply);
    if (!owner || !repo) return;
    const input = parse(bookingAvailabilityQuerySchema, request.query, request, reply);
    if (input) return repo.availability(owner, input);
  });
  app.post('/api/v1/owner/appointments', async (request, reply) => {
    const owner = await access(request, reply, true);
    if (!owner || !repo) return;
    const input = parse(bookingInputSchema, request.body, request, reply);
    if (input) return reply.code(201).send(await repo.create(owner, input, key(request)));
  });
}
