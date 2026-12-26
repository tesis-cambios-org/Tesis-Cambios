import {
  authMessageSchema,
  sessionResponseSchema,
  securitySessionsSchema,
  accessResponseSchema,
  apiErrorSchema,
  type Role,
} from '@el-flaco/contracts';
import { getJson, ServiceError } from './http';
import type { z } from 'zod';

export class AuthError extends ServiceError {
  constructor(
    message: string,
    code: string,
    readonly fields: Record<string, string[]> = {},
    requestId?: string,
  ) {
    super(message, code, requestId);
  }
}
const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
async function mutate<T>(path: string, body: unknown, schema: z.ZodType<T>, method = 'POST') {
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-El-Flaco-Request': '1',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new AuthError(
      'No pudimos conectar con el servidor. Comprueba tu conexión y vuelve a intentar.',
      'NETWORK_ERROR',
    );
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const result = apiErrorSchema.safeParse(data);
    throw new AuthError(
      result.success ? result.data.error.message : 'No pudimos completar la solicitud.',
      result.success ? result.data.error.code : 'HTTP_ERROR',
      result.success ? result.data.error.fields : {},
      result.success ? result.data.error.requestId : undefined,
    );
  }
  const result = schema.safeParse(data);
  if (!result.success)
    throw new AuthError(
      'La respuesta del servicio no tiene el formato esperado.',
      'INVALID_RESPONSE',
    );
  return result.data;
}
export const authService = {
  session: (signal?: AbortSignal) => getJson(`${base}/session`, sessionResponseSchema, signal),
  signIn: (body: unknown) => mutate('/auth/sign-in/email', body, authMessageSchema),
  register: (body: unknown) => mutate('/auth/sign-up/email', body, authMessageSchema),
  signOut: () => mutate('/auth/sign-out', {}, authMessageSchema),
  resend: (email: string) => mutate('/auth/send-verification-email', { email }, authMessageSchema),
  forgot: (email: string) => mutate('/auth/request-password-reset', { email }, authMessageSchema),
  verify: (token: string) => mutate('/auth/verify-email', { token }, authMessageSchema),
  reset: (body: unknown) => mutate('/auth/reset-password', body, authMessageSchema),
  sessions: (signal?: AbortSignal) => getJson(`${base}/sessions`, securitySessionsSchema, signal),
  revoke: (id: string) =>
    mutate(`/sessions/${encodeURIComponent(id)}`, {}, authMessageSchema, 'DELETE'),
  access: (role: Role, signal?: AbortSignal) =>
    getJson(`${base}/access/${role}`, accessResponseSchema, signal),
};
export const roleHome: Record<Role, string> = {
  owner: '/propietario',
  veterinarian: '/veterinario',
  cashier: '/caja',
  administrator: '/administracion',
};
