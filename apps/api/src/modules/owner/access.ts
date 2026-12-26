import type { FastifyReply, FastifyRequest } from 'fastify';
import { fromNodeHeaders } from 'better-auth/node';
import { z } from 'zod';
import type { AuthRuntime } from '../auth/auth.js';
import { errorBody } from '../../shared/errors.js';

export function ownerAccess(
  runtime?: AuthRuntime,
  role: 'owner' | 'veterinarian' | 'administrator' | 'cashier' = 'owner',
) {
  return async (request: FastifyRequest, reply: FastifyReply, mutate = false) => {
    const fail = (status: number, code: string, message: string) => {
      reply.code(status).send(errorBody(code, message, request.id));
      return null;
    };
    if (!runtime)
      return fail(503, 'AUTH_UNAVAILABLE', 'El portal necesita conexión con la base de datos.');
    const response = await runtime.auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
      asResponse: true,
    });
    const cookies = response.headers.getSetCookie();
    if (cookies.length) reply.header('set-cookie', cookies);
    const parsed = z
      .object({
        user: z.object({
          id: z.uuid(),
          role: z.string(),
          active: z.boolean(),
          emailVerified: z.boolean(),
        }),
      })
      .safeParse(await response.json());
    if (!parsed.success || !parsed.data.user.active || !parsed.data.user.emailVerified)
      return fail(401, 'UNAUTHENTICATED', 'Inicia sesión con una cuenta verificada.');
    if (parsed.data.user.role !== role)
      return fail(
        403,
        'FORBIDDEN',
        role === 'owner'
          ? 'Este portal está reservado a propietarios.'
          : role === 'administrator'
            ? 'Este acceso está reservado a administración.'
            : role === 'cashier'
              ? 'Este acceso está reservado a caja.'
              : 'Este acceso está reservado a veterinarios.',
      );
    if (mutate) {
      if (
        request.headers.origin !== runtime.config.PUBLIC_ORIGIN ||
        request.headers['x-el-flaco-request'] !== '1'
      )
        return fail(403, 'ORIGIN_REJECTED', 'La solicitud no procede del portal autorizado.');
      if (
        !(await runtime.repository.consumeBudget(
          request.ip,
          request.routeOptions.url ?? request.url,
        ))
      ) {
        reply.header('retry-after', '60');
        return fail(429, 'TOO_MANY_REQUESTS', 'Espera un minuto antes de volver a intentar.');
      }
    }
    return parsed.data.user.id;
  };
}
