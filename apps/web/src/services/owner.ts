import { z } from 'zod';
import {
  petSchema,
  petListSchema,
  ownerProfileSchema,
  ownerSummarySchema,
  notificationListSchema,
  authMessageSchema,
  apiErrorSchema,
} from '@el-flaco/contracts';
import { getJson } from './http';
import { AuthError } from './auth';
const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '') + '/owner';
async function change<T>(
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  method = 'POST',
  key?: string,
) {
  let response: Response;
  try {
    response = await fetch(base + path, {
      method,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-El-Flaco-Request': '1',
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new AuthError(
      'No pudimos conectar. Conservamos tus datos; vuelve a intentar.',
      'NETWORK_ERROR',
    );
  }
  const bodyResponse: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const result = apiErrorSchema.safeParse(bodyResponse);
    throw new AuthError(
      result.success ? result.data.error.message : 'No se pudo completar la acción.',
      result.success ? result.data.error.code : 'HTTP_ERROR',
      result.success ? result.data.error.fields : {},
    );
  }
  const result = schema.safeParse(bodyResponse);
  if (!result.success)
    throw new AuthError(
      'El servicio devolvió una respuesta inesperada. Recarga para comprobar el resultado.',
      'INVALID_RESPONSE',
    );
  return result.data;
}
export const ownerService = {
  profile: (signal?: AbortSignal) => getJson(base + '/profile', ownerProfileSchema, signal),
  updateProfile: (body: unknown) => change('/profile', body, ownerProfileSchema, 'PATCH'),
  summary: (signal?: AbortSignal) => getJson(base + '/summary', ownerSummarySchema, signal),
  pets: (query: string, signal?: AbortSignal) =>
    getJson(base + '/pets?' + query, petListSchema, signal),
  pet: (id: string, signal?: AbortSignal) =>
    getJson(base + '/pets/' + encodeURIComponent(id), petSchema, signal),
  create: (body: unknown, key: string) => change('/pets', body, petSchema, 'POST', key),
  update: (id: string, body: unknown) =>
    change('/pets/' + encodeURIComponent(id), body, petSchema, 'PATCH'),
  status: (id: string, body: unknown) =>
    change('/pets/' + encodeURIComponent(id) + '/status', body, petSchema),
  photoUrl: (id: string, version: number) =>
    `${base}/pets/${encodeURIComponent(id)}/photo?v=${version}`,
  upload: (id: string, body: unknown) =>
    change('/pets/' + encodeURIComponent(id) + '/photo', body, petSchema, 'PUT'),
  removePhoto: (id: string, version: number) =>
    change('/pets/' + encodeURIComponent(id) + '/photo', { version }, petSchema, 'DELETE'),
  notifications: (query: string, signal?: AbortSignal) =>
    getJson(base + '/notifications?' + query, notificationListSchema, signal),
  readNotification: (id: string) =>
    change('/notifications/' + encodeURIComponent(id) + '/read', {}, authMessageSchema),
  readAll: () => change('/notifications/read-all', {}, authMessageSchema),
};
