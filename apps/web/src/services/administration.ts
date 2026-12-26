import { z } from 'zod';
import {
  apiErrorSchema,
  catalogListSchema,
  catalogRecordSchema,
  adminAccountsSchema,
  adminAccountSchema,
  adminPetsSchema,
  adminResultSchema,
  adminScheduleSchema,
  adminAuditSchema,
  staffInvitationsSchema,
  type CatalogKind,
} from '@el-flaco/contracts';
import { getJson } from './http';
import { AuthError } from './auth';
const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
export async function adminChange<T>(
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  key: string,
) {
  let response: Response;
  try {
    response = await fetch(base + path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-El-Flaco-Request': '1',
        'Idempotency-Key': key,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new AuthError(
      'No pudimos conectar. Conserva los datos y reintenta para comprobar el resultado.',
      'NETWORK_ERROR',
    );
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = apiErrorSchema.safeParse(data);
    throw new AuthError(
      error.success ? error.data.error.message : 'No se pudo completar la acción.',
      error.success ? error.data.error.code : 'HTTP_ERROR',
    );
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success)
    throw new AuthError(
      'La respuesta no pudo verificarse. Recarga para comprobar el resultado.',
      'INVALID_RESPONSE',
    );
  return parsed.data;
}
export const adminService = {
  createPet: (body: unknown, key: string) =>
    adminChange('/administrator/pets', body, adminResultSchema, key),
  catalog: (kind: CatalogKind, query: string, signal?: AbortSignal) =>
    getJson(base + '/administrator/catalog/' + kind + '?' + query, catalogListSchema, signal),
  saveCatalog: (id: string | undefined, body: unknown, key: string) =>
    adminChange('/administrator/catalog' + (id ? '/' + id : ''), body, catalogRecordSchema, key),
  accounts: (scope: 'owners' | 'staff', query: string, signal?: AbortSignal) =>
    getJson(base + '/administrator/accounts/' + scope + '?' + query, adminAccountsSchema, signal),
  saveAccount: (id: string, body: unknown, key: string) =>
    adminChange('/administrator/accounts/' + id, body, adminAccountSchema, key),
  pets: (query: string, signal?: AbortSignal) =>
    getJson(base + '/administrator/pets?' + query, adminPetsSchema, signal),
  savePet: (id: string, body: unknown, key: string) =>
    adminChange('/administrator/pets/' + id, body, adminResultSchema, key),
  schedule: (id: string, signal?: AbortSignal) =>
    getJson(base + '/administrator/schedules/' + id, adminScheduleSchema, signal),
  saveSchedule: (id: string, body: unknown, key: string) =>
    adminChange('/administrator/schedules/' + id, body, adminScheduleSchema, key),
  audit: (query: string, signal?: AbortSignal) =>
    getJson(base + '/administrator/audit?' + query, adminAuditSchema, signal),
  invitations: (query: string, signal?: AbortSignal) =>
    getJson(base + '/administrator/invitations?' + query, staffInvitationsSchema, signal),
  invite: (body: unknown, key: string) =>
    adminChange('/administrator/invitations', body, adminResultSchema, key),
  revoke: (id: string, body: unknown, key: string) =>
    adminChange('/administrator/invitations/' + id + '/revoke', body, adminResultSchema, key),
  pending: (signal?: AbortSignal) =>
    getJson(base + '/owner/staff-invitations', staffInvitationsSchema, signal),
  accept: (id: string, key: string) =>
    adminChange(
      '/owner/staff-invitations/' + id + '/accept',
      { accept: true },
      adminResultSchema,
      key,
    ),
};
