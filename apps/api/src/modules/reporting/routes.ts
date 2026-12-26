import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { reportQuerySchema } from '@el-flaco/contracts';
import type { AuthRuntime } from '../auth/auth.js';
import { ownerAccess } from '../owner/access.js';
import { AdminRepository, AdminError } from '../administration/repository.js';
import { errorBody } from '../../shared/errors.js';
import { ReportingQueries } from './queries.js';

export async function registerReportingRoutes(
  app: FastifyInstance,
  options: { runtime?: AuthRuntime },
) {
  const runtime = options.runtime,
    access = ownerAccess(runtime, 'administrator');
  const use = runtime ? new ReportingQueries(new AdminRepository(runtime.pool)) : null;
  app.setErrorHandler((e, req, reply) => {
    if (e instanceof AdminError)
      return reply.code(e.status).send(errorBody(e.code, e.message, req.id));
    if (e instanceof z.ZodError)
      return reply
        .code(400)
        .send(
          errorBody(
            'INVALID_REQUEST',
            'Revisa fechas y filtros: máximo 366 días por reporte.',
            req.id,
          ),
        );
    throw e;
  });
  app.get('/api/v1/administrator/reports/filters', async (req, reply) => {
    const actor = await access(req, reply);
    if (actor && use) return use.filters(actor);
  });
  app.get('/api/v1/administrator/reports', async (req, reply) => {
    const actor = await access(req, reply);
    if (actor && use) return use.report(actor, reportQuerySchema.parse(req.query));
  });
}
