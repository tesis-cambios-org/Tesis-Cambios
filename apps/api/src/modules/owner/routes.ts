import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import {
  petInputSchema,
  petUpdateSchema,
  petListQuerySchema,
  profileInputSchema,
  petStatusSchema,
  petPhotoSchema,
  petPhotoDeleteSchema,
  ownerReadSectionSchema,
} from '@el-flaco/contracts';
import type { AuthRuntime } from '../auth/auth.js';
import { errorBody } from '../../shared/errors.js';
import { ownerAccess } from './access.js';
import { OwnerRepository, OwnerError, missing } from './repository.js';
import { OwnerUseCases } from './use-cases.js';

export async function registerOwnerRoutes(
  app: FastifyInstance,
  options: { runtime?: AuthRuntime },
) {
  const access = ownerAccess(options.runtime);
  const repository = options.runtime ? new OwnerRepository(options.runtime.pool) : null;
  const cases = repository ? new OwnerUseCases(repository) : null;
  const prefix = '/api/v1/owner';
  function parse<T>(
    schema: z.ZodType<T>,
    data: unknown,
    request: FastifyRequest,
    reply: FastifyReply,
  ): T | undefined {
    const result = schema.safeParse(data);
    if (result.success) return result.data;
    const body = errorBody('VALIDATION_ERROR', 'Revisa los campos indicados.', request.id);
    body.error.fields = {};
    for (const [field, messages] of Object.entries(z.flattenError(result.error).fieldErrors)) {
      if (Array.isArray(messages)) body.error.fields[field] = messages;
    }
    reply.code(400).send(body);
    return undefined;
  }
  const id = (request: FastifyRequest) => {
    const result = z.uuid().safeParse((request.params as { id?: string }).id);
    if (!result.success) throw missing();
    return result.data;
  };
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof OwnerError)
      return reply.code(error.status).send(errorBody(error.code, error.message, request.id));
    if (error && typeof error === 'object' && 'statusCode' in error && error.statusCode === 413)
      return reply
        .code(413)
        .send(errorBody('IMAGE_TOO_LARGE', 'El archivo supera el tamaño permitido.', request.id));
    // Delegate unexpected errors to the parent handler without exposing internals.
    throw error;
  });
  function route(
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    path: string,
    run: (owner: string, request: FastifyRequest, reply: FastifyReply) => Promise<unknown>,
    bodyLimit?: number,
  ) {
    app.route({
      method,
      url: prefix + path,
      ...(bodyLimit ? { bodyLimit } : {}),
      handler: async (request, reply) => {
        const owner = await access(request, reply, method !== 'GET');
        if (!owner || !repository) return;
        return run(owner, request, reply);
      },
    });
  }
  route('GET', '/profile', (owner) => repository!.getProfile(owner));
  route('PATCH', '/profile', async (owner, request, reply) => {
    const input = parse(profileInputSchema, request.body, request, reply);
    if (input) return repository!.updateProfile(owner, input);
  });
  route('GET', '/summary', (owner) => repository!.summary(owner));
  route('GET', '/pets', async (owner, request, reply) => {
    const query = parse(petListQuerySchema, request.query, request, reply);
    if (query) return repository!.list(owner, query);
  });
  route('POST', '/pets', async (owner, request, reply) => {
    const input = parse(petInputSchema, request.body, request, reply);
    if (!input) return;
    const key = z.uuid().safeParse(request.headers['idempotency-key']);
    if (!key.success)
      throw new OwnerError(
        400,
        'IDEMPOTENCY_KEY_REQUIRED',
        'Falta el identificador del intento de registro. Recarga el formulario.',
      );
    return reply.code(201).send(await repository!.create(owner, input, key.data));
  });
  route(
    'GET',
    '/pets/:id',
    ownerHandler((owner, petId) => repository!.getPet(owner, petId)),
  );
  route('PATCH', '/pets/:id', async (owner, request, reply) => {
    const input = parse(petUpdateSchema, request.body, request, reply);
    if (input) return repository!.update(owner, id(request), input);
  });
  route('POST', '/pets/:id/status', async (owner, request, reply) => {
    const input = parse(petStatusSchema, request.body, request, reply);
    if (input) return repository!.status(owner, id(request), input);
  });
  route('GET', '/pets/:id/photo', async (owner, request, reply) =>
    reply.type('image/webp').send(await repository!.getPhoto(owner, id(request))),
  );
  route(
    'PUT',
    '/pets/:id/photo',
    async (owner, request, reply) => {
      const input = parse(petPhotoSchema, request.body, request, reply);
      if (input) return cases!.uploadPhoto(owner, id(request), input);
    },
    7_100_000,
  );
  route('DELETE', '/pets/:id/photo', async (owner, request, reply) => {
    const input = parse(petPhotoDeleteSchema, request.body, request, reply);
    if (input) return repository!.photo(owner, id(request), input.version, null);
  });
  route('GET', '/notifications', async (owner, request, reply) => {
    const input = parse(
      z
        .object({
          page: z.coerce.number().int().min(1).max(10000).default(1),
          filter: z.enum(['all', 'unread']).default('all'),
        })
        .strict(),
      request.query,
      request,
      reply,
    );
    if (input) return repository!.notifications(owner, input.page, input.filter === 'unread');
  });
  route('POST', '/notifications/read-all', (owner) => repository!.readNotification(owner, null));
  route(
    'POST',
    '/notifications/:id/read',
    ownerHandler((owner, item) => repository!.readNotification(owner, item)),
  );
  route('GET', '/records/:section', async (_owner, request, reply) => {
    const section = ownerReadSectionSchema.safeParse(
      (request.params as { section: string }).section,
    );
    if (!section.success || !['appointments', 'payments'].includes(section.data)) throw missing();
    if (section.data === 'appointments') return reply.redirect('/api/v1/owner/appointments', 308);
    return reply.redirect('/api/v1/owner/commerce/sales', 308);
  });
  route('GET', '/pets/:id/records/:section', async (owner, request, reply) => {
    const section = ownerReadSectionSchema.safeParse(
      (request.params as { section: string }).section,
    );
    if (!section.success || ['appointments', 'payments'].includes(section.data)) throw missing();
    await repository!.getPet(owner, id(request));
    return reply.redirect(`/api/v1/owner/clinical/pets/${id(request)}/${section.data}`, 308);
  });
  function ownerHandler(run: (owner: string, petId: string) => Promise<unknown>) {
    return (owner: string, request: FastifyRequest) => run(owner, id(request));
  }
}
