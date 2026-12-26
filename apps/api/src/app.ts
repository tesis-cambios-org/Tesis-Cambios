import Fastify from 'fastify';
import { randomUUID } from 'node:crypto';
import { registerHealthRoutes } from './modules/health/routes.js';
import { errorBody } from './shared/errors.js';
import { registerAuthRoutes } from './modules/auth/routes.js';
import type { AuthRuntime } from './modules/auth/auth.js';
import { registerOwnerRoutes } from './modules/owner/routes.js';
import { registerAgendaRoutes } from './modules/appointments/routes.js';
import { registerClinicalRoutes } from './modules/clinical/routes.js';
import { registerAdminRoutes } from './modules/administration/routes.js';
import { registerInventoryRoutes } from './modules/inventory/routes.js';
import { registerCommerceRoutes } from './modules/commerce/routes.js';
import { registerReportingRoutes } from './modules/reporting/routes.js';
import { registerFeedbackRoutes } from './modules/feedback/routes.js';
import { registerContentRoutes } from './modules/content/routes.js';

export function createApp(
  options: {
    mode?: 'development' | 'test' | 'production';
    logger?: boolean | { level: string };
    auth?: AuthRuntime;
  } = {},
) {
  const app = Fastify({
    logger: options.logger ?? false,
    genReqId: () => randomUUID(),
    bodyLimit: 1_048_576,
  });
  app.addHook('onSend', async (_request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Cache-Control', 'no-store');
  });
  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send(errorBody('NOT_FOUND', 'Este recurso no está disponible.', request.id));
  });
  app.setErrorHandler((error, request, reply) => {
    const statusCode =
      error && typeof error === 'object' && 'statusCode' in error ? error.statusCode : 500;
    const status =
      typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500 ? statusCode : 500;
    if (status === 500) request.log.error({ err: error }, 'Error de solicitud');
    reply
      .code(status)
      .send(
        errorBody(
          status === 500 ? 'INTERNAL_ERROR' : 'INVALID_REQUEST',
          status === 500
            ? 'No pudimos completar la solicitud. Inténtalo de nuevo.'
            : 'Revisa los datos de la solicitud.',
          request.id,
        ),
      );
  });
  app.register(registerHealthRoutes, {
    mode: options.mode ?? 'development',
    pool: options.auth?.pool,
  });
  app.register(registerAuthRoutes, { runtime: options.auth });
  app.register(registerOwnerRoutes, { runtime: options.auth });
  app.register(registerAgendaRoutes, { runtime: options.auth });
  app.register(registerClinicalRoutes, { runtime: options.auth });
  app.register(registerAdminRoutes, { runtime: options.auth });
  app.register(registerInventoryRoutes, { runtime: options.auth });
  app.register(registerCommerceRoutes, { runtime: options.auth });
  app.register(registerReportingRoutes, { runtime: options.auth });
  app.register(registerFeedbackRoutes, { runtime: options.auth });
  app.register(registerContentRoutes, { runtime: options.auth });
  if (options.auth) app.addHook('onClose', async () => options.auth?.pool.end());
  return app;
}
