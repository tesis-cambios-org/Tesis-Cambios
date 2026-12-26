import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  consultationStartSchema,
  consultationSaveSchema,
  consultationFinalizeSchema,
  consultationCorrectionSchema,
  clinicalPublishSchema,
  clinicalVersionSchema,
  examResultInputSchema,
  clinicalNoShowSchema,
  clinicalListQuerySchema,
  clinicalCalendarQuerySchema,
  clinicalSectionSchema,
} from '@el-flaco/contracts';
import type { AuthRuntime } from '../auth/auth.js';
import { ownerAccess } from '../owner/access.js';
import { errorBody } from '../../shared/errors.js';
import { ClinicalRepository, ClinicalError, clinicalMissing } from './repository.js';
import { ClinicalUseCases } from './use-cases.js';
import { ClinicalQueries } from './queries.js';

export async function registerClinicalRoutes(
  app: FastifyInstance,
  options: { runtime?: AuthRuntime },
) {
  const repo = options.runtime ? new ClinicalRepository(options.runtime.pool) : null;
  const use = repo ? new ClinicalUseCases(repo) : null;
  const queries = repo ? new ClinicalQueries(repo) : null;
  const access = ownerAccess(options.runtime, 'veterinarian');
  const owner = ownerAccess(options.runtime);
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ClinicalError)
      return reply.code(error.status).send(errorBody(error.code, error.message, request.id));
    if (error instanceof z.ZodError)
      return reply
        .code(400)
        .send(errorBody('VALIDATION_ERROR', 'Revisa los datos del formulario.', request.id));
    throw error;
  });
  const id = (request: FastifyRequest) => {
    const parsed = z.uuid().safeParse((request.params as { id: string }).id);
    if (!parsed.success) throw clinicalMissing();
    return parsed.data;
  };
  const key = (request: FastifyRequest) => {
    const parsed = z.uuid().safeParse(request.headers['idempotency-key']);
    if (!parsed.success)
      throw new ClinicalError(
        400,
        'IDEMPOTENCY_KEY_REQUIRED',
        'Falta el identificador del intento. Recarga el formulario.',
      );
    return parsed.data;
  };
  for (const endpoint of ['dashboard', 'catalog', 'calendar', 'patients'] as const)
    app.get('/api/v1/veterinarian/clinical/' + endpoint, async (request, reply) => {
      const vet = await access(request, reply);
      if (!vet || !queries) return;
      if (endpoint === 'dashboard') return queries.dashboard(vet);
      if (endpoint === 'catalog') return queries.catalog(vet);
      if (endpoint === 'calendar') {
        const q = clinicalCalendarQuerySchema.parse(request.query);
        return queries.calendar(vet, q.date, q.view);
      }
      const q = clinicalListQuerySchema.parse(request.query);
      return queries.patients(vet, q.page, q.search);
    });
  app.get('/api/v1/veterinarian/clinical/patients/:id', async (request, reply) => {
    const vet = await access(request, reply);
    if (vet && queries) return queries.history(vet, id(request));
  });
  app.get('/api/v1/veterinarian/clinical/consultations/:id', async (request, reply) => {
    const vet = await access(request, reply);
    if (vet && use) return use.get(vet, id(request));
  });
  for (const action of ['start', 'no-show'] as const)
    app.post('/api/v1/veterinarian/clinical/appointments/:id/' + action, async (request, reply) => {
      const vet = await access(request, reply, true);
      if (!vet || !use) return;
      if (action === 'start') {
        const body = consultationStartSchema.parse(request.body);
        return use.start(vet, id(request), body.appointmentVersion, key(request));
      }
      const body = clinicalNoShowSchema.parse(request.body);
      return use.start(vet, id(request), body.appointmentVersion, key(request), body.reason);
    });
  for (const action of ['save', 'finalize', 'correct', 'publish', 'pharmacy', 'results'] as const)
    app.post(
      '/api/v1/veterinarian/clinical/consultations/:id/' + action,
      { bodyLimit: action === 'results' ? 7_100_000 : 1_048_576 },
      async (request, reply) => {
        const vet = await access(request, reply, true);
        if (!vet || !use) return;
        const item = id(request),
          attempt = key(request);
        if (action === 'save')
          return use.save(vet, item, consultationSaveSchema.parse(request.body), attempt);
        if (action === 'finalize')
          return use.save(vet, item, consultationFinalizeSchema.parse(request.body), attempt, true);
        if (action === 'correct')
          return use.save(vet, item, consultationCorrectionSchema.parse(request.body), attempt);
        if (action === 'publish')
          return use.publish(vet, item, clinicalPublishSchema.parse(request.body), attempt);
        if (action === 'pharmacy')
          return use.pharmacy(
            vet,
            item,
            clinicalVersionSchema.parse(request.body).version,
            attempt,
          );
        return use.upload(vet, item, examResultInputSchema.parse(request.body), attempt);
      },
    );
  app.get('/api/v1/owner/clinical/pets/:id/:section', async (request, reply) => {
    const actor = await owner(request, reply);
    if (!actor || !queries) return;
    const section = clinicalSectionSchema.parse((request.params as { section: string }).section);
    return queries.published(actor, id(request), section);
  });
  for (const role of ['owner', 'veterinarian'] as const)
    app.get('/api/v1/' + role + '/clinical/results/:id/file', async (request, reply) => {
      const actor = await (role === 'owner' ? owner : access)(request, reply);
      if (!actor || !use) return;
      const result = await use.download({ id: actor, role }, id(request));
      return reply
        .type(result.content_type)
        .header(
          'Content-Disposition',
          `attachment; filename="resultado${result.content_type === 'application/pdf' ? '.pdf' : '.webp'}"`,
        )
        .header('Content-Security-Policy', "default-src 'none'; sandbox")
        .send(result.data);
    });
}
