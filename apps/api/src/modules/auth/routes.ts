import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { fromNodeHeaders } from 'better-auth/node';
import { z } from 'zod';
import {
  registerSchema,
  signInSchema,
  emailRequestSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  roleSchema,
  type Role,
  type Permission,
} from '@el-flaco/contracts';
import { errorBody } from '../../shared/errors.js';
import type { AuthRuntime } from './auth.js';

const permissions: Record<Role, Permission[]> = {
  owner: ['identity:read', 'sessions:manage', 'portal:owner'],
  veterinarian: ['identity:read', 'sessions:manage', 'portal:veterinarian'],
  cashier: ['identity:read', 'sessions:manage', 'portal:cashier'],
  administrator: ['identity:read', 'sessions:manage', 'portal:administrator'],
};
const nativeSession = z.object({
  user: z.object({
    id: z.string(),
    name: z.string(),
    role: roleSchema,
    emailVerified: z.boolean(),
    active: z.boolean(),
  }),
  session: z.object({ id: z.string(), expiresAt: z.iso.datetime() }),
});
const genericMessage =
  'Si la cuenta puede recibir este mensaje, encontrarás un enlace para continuar. Revisa también el correo no deseado.';
function copyCookies(reply: FastifyReply, headers: Headers) {
  const cookies = headers.getSetCookie();
  if (cookies.length) reply.header('set-cookie', cookies);
}
function invalid(
  reply: FastifyReply,
  request: FastifyRequest,
  code: string,
  message: string,
  status = 400,
) {
  return reply.code(status).send(errorBody(code, message, request.id));
}

export async function registerAuthRoutes(app: FastifyInstance, options: { runtime?: AuthRuntime }) {
  const runtime = options.runtime;
  async function available(request: FastifyRequest, reply: FastifyReply) {
    if (!runtime)
      return invalid(
        reply,
        request,
        'AUTH_UNAVAILABLE',
        'El acceso necesita configuración de base de datos y correo.',
        503,
      );
  }
  async function mutation(request: FastifyRequest, reply: FastifyReply) {
    if (!runtime) return available(request, reply);
    if (
      request.headers.origin !== runtime.config.PUBLIC_ORIGIN ||
      request.headers['x-el-flaco-request'] !== '1'
    )
      return invalid(
        reply,
        request,
        'ORIGIN_REJECTED',
        'La solicitud no procede del portal autorizado.',
        403,
      );
    if (
      !(await runtime.repository.consumeBudget(request.ip, request.routeOptions.url ?? request.url))
    ) {
      reply.header('retry-after', '60');
      return invalid(
        reply,
        request,
        'TOO_MANY_REQUESTS',
        'Has realizado varios intentos. Espera un minuto y vuelve a intentar.',
        429,
      );
    }
  }
  async function session(request: FastifyRequest, reply: FastifyReply) {
    if (!runtime) return null;
    const response = await runtime.auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
      asResponse: true,
    });
    copyCookies(reply, response.headers);
    const parsed = nativeSession.safeParse(await response.json());
    if (!parsed.success || !parsed.data.user.active || !parsed.data.user.emailVerified) return null;
    return parsed.data;
  }
  async function requireSession(request: FastifyRequest, reply: FastifyReply) {
    const current = await session(request, reply);
    if (!current) {
      invalid(
        reply,
        request,
        'UNAUTHENTICATED',
        'Inicia sesión con una cuenta verificada para continuar.',
        401,
      );
      return null;
    }
    return current;
  }
  app.get('/api/v1/session', { preHandler: available }, async (request, reply) => {
    const current = await session(request, reply);
    const emailDelivery = runtime?.config.MAIL_TRANSPORT === 'smtp' ? 'smtp' : 'local';
    if (!current) return { status: 'anonymous', emailDelivery };
    return {
      status: 'authenticated',
      user: {
        id: current.user.id,
        displayName: current.user.name,
        role: current.user.role,
        emailVerified: current.user.emailVerified,
      },
      permissions: permissions[current.user.role],
      expiresAt: current.session.expiresAt,
      emailDelivery,
    };
  });
  app.get<{ Params: { role: string } }>(
    '/api/v1/access/:role',
    { preHandler: available },
    async (request, reply) => {
      const current = await requireSession(request, reply);
      if (!current) return;
      const role = roleSchema.safeParse(request.params.role);
      if (!role.success)
        return invalid(reply, request, 'NOT_FOUND', 'Este espacio no está disponible.', 404);
      if (!permissions[current.user.role].includes(`portal:${role.data}`))
        return invalid(
          reply,
          request,
          'FORBIDDEN',
          'Tu cuenta no tiene permiso para entrar a este espacio.',
          403,
        );
      return {
        role: role.data,
        message: 'Identidad, verificación y permiso comprobados en el servidor.',
      };
    },
  );
  app.get('/api/v1/sessions', { preHandler: available }, async (request, reply) => {
    const current = await requireSession(request, reply);
    if (!current || !runtime) return;
    const result = await runtime.pool.query<{
      id: string;
      createdAt: Date;
      expiresAt: Date;
      userAgent: string | null;
    }>(
      'SELECT id,"createdAt","expiresAt","userAgent" FROM auth_session WHERE "userId"=$1 AND "expiresAt">now() ORDER BY "createdAt" DESC LIMIT 100',
      [current.user.id],
    );
    return {
      sessions: result.rows.map((row) => ({
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
        device: (row.userAgent ?? 'Dispositivo sin identificar').slice(0, 180),
        current: row.id === current.session.id,
      })),
    };
  });
  app.delete<{ Params: { id: string } }>(
    '/api/v1/sessions/:id',
    { preHandler: mutation },
    async (request, reply) => {
      const current = await requireSession(request, reply);
      if (!current || !runtime) return;
      if (request.params.id === current.session.id)
        return invalid(
          reply,
          request,
          'CURRENT_SESSION',
          'Usa Cerrar sesión para salir de este dispositivo.',
        );
      const result = await runtime.pool.query(
        'DELETE FROM auth_session WHERE id::text=$1 AND "userId"=$2 RETURNING id',
        [request.params.id, current.user.id],
      );
      if (!result.rowCount)
        return invalid(
          reply,
          request,
          'NOT_FOUND',
          'No encontramos una sesión de tu cuenta con ese identificador.',
          404,
        );
      await runtime.repository.audit('session_revoked', current.user.id);
      return { message: 'La sesión del otro dispositivo se cerró.' };
    },
  );
  app.post('/api/v1/auth/verify-email', { preHandler: mutation }, async (request, reply) => {
    if (!runtime) return;
    const input = verifyEmailSchema.safeParse(request.body);
    if (!input.success)
      return invalid(
        reply,
        request,
        'INVALID_TOKEN',
        'El enlace no es válido. Solicita uno nuevo.',
      );
    if (!(await runtime.repository.verifyEmail(input.data.token)))
      return invalid(
        reply,
        request,
        'INVALID_TOKEN',
        'El enlace caducó, ya se utilizó o no es válido. Solicita uno nuevo.',
      );
    return { message: 'Tu correo está verificado. Ya puedes iniciar sesión.' };
  });
  const schemas: Record<string, z.ZodType> = {
    '/sign-up/email': registerSchema,
    '/sign-in/email': signInSchema,
    '/request-password-reset': emailRequestSchema,
    '/send-verification-email': emailRequestSchema,
    '/reset-password': resetPasswordSchema,
    '/sign-out': z.object({}).strict(),
  };
  app.post<{ Params: { '*': string } }>(
    '/api/v1/auth/*',
    { preHandler: mutation },
    async (request, reply) => {
      if (!runtime) return;
      const path = `/${request.params['*']}`;
      const schema = schemas[path];
      if (!schema)
        return invalid(reply, request, 'NOT_FOUND', 'Este recurso no está disponible.', 404);
      const input = schema.safeParse(request.body ?? {});
      if (!input.success) {
        const body = errorBody('VALIDATION_ERROR', 'Revisa los campos indicados.', request.id);
        body.error.fields = z.flattenError(input.error).fieldErrors;
        return reply.code(400).send(body);
      }
      let body = input.data as Record<string, unknown>;
      if (path === '/sign-up/email') {
        const registration = registerSchema.parse(input.data);
        body = {
          ...registration,
          name: `${registration.firstName} ${registration.lastName}`,
          callbackURL: `${runtime.config.PUBLIC_ORIGIN}/verificar-correo`,
        };
        delete body.acceptTerms;
      }
      if (path === '/request-password-reset')
        body = { ...body, redirectTo: `${runtime.config.PUBLIC_ORIGIN}/restablecer-contrasena` };
      if (path === '/send-verification-email')
        body = { ...body, callbackURL: `${runtime.config.PUBLIC_ORIGIN}/verificar-correo` };
      const headers = fromNodeHeaders(request.headers);
      headers.set('x-el-flaco-client-ip', request.ip);
      headers.set('content-type', 'application/json');
      const result = await runtime.auth.handler(
        new Request(`${runtime.config.PUBLIC_ORIGIN}/api/v1/auth${path}`, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        }),
      );
      copyCookies(reply, result.headers);
      if (result.status === 429) {
        reply.header('retry-after', result.headers.get('retry-after') ?? '60');
        return invalid(
          reply,
          request,
          'TOO_MANY_REQUESTS',
          'Has realizado varios intentos. Espera un minuto y vuelve a intentar.',
          429,
        );
      }
      if (!result.ok) {
        const problem = (await result.json().catch(() => null)) as { code?: string } | null;
        const code = problem?.code;
        const message =
          code === 'EMAIL_NOT_VERIFIED'
            ? 'Verifica tu correo antes de iniciar sesión.'
            : path === '/sign-in/email'
              ? 'No pudimos iniciar sesión con esos datos.'
              : path === '/reset-password'
                ? 'El enlace caducó, ya se utilizó o no es válido. Solicita uno nuevo.'
                : 'No pudimos completar la solicitud. Vuelve a intentar.';
        return invalid(
          reply,
          request,
          code ?? 'AUTH_ERROR',
          message,
          result.status >= 500 ? 503 : result.status,
        );
      }
      if (path === '/sign-out') return { message: 'La sesión se cerró en este dispositivo.' };
      if (path === '/reset-password')
        return {
          message:
            'Contraseña actualizada. Se cerraron las sesiones anteriores. Inicia sesión de nuevo.',
        };
      if (path === '/sign-in/email') return { message: 'Sesión iniciada.' };
      // Same public response for existing/non-existing accounts; no user or token leaks.
      return { message: genericMessage };
    },
  );
}
