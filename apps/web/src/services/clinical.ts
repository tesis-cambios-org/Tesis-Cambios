import { z } from 'zod';
import {
  apiErrorSchema,
  consultationSchema,
  clinicalCatalogSchema,
  clinicalDashboardSchema,
  clinicalCalendarSchema,
  clinicalPatientsSchema,
  clinicalHistorySchema,
  publishedClinicalSchema,
} from '@el-flaco/contracts';
import { getJson } from './http';
import { AuthError } from './auth';
const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
const prefix = '/veterinarian/clinical';
export async function clinicalChange<T>(
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  key: string,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(base + prefix + path, {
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
  return schema.parse(data);
}
export const clinicalService = {
  dashboard: (signal?: AbortSignal) =>
    getJson(base + prefix + '/dashboard', clinicalDashboardSchema, signal),
  catalog: (signal?: AbortSignal) =>
    getJson(base + prefix + '/catalog', clinicalCatalogSchema, signal),
  calendar: (date: string, view: string, signal?: AbortSignal) =>
    getJson(
      base + prefix + '/calendar?' + new URLSearchParams({ date, view }),
      clinicalCalendarSchema,
      signal,
    ),
  patients: (query: string, signal?: AbortSignal) =>
    getJson(base + prefix + '/patients?' + query, clinicalPatientsSchema, signal),
  history: (id: string, signal?: AbortSignal) =>
    getJson(base + prefix + '/patients/' + encodeURIComponent(id), clinicalHistorySchema, signal),
  get: (id: string, signal?: AbortSignal) =>
    getJson(base + prefix + '/consultations/' + encodeURIComponent(id), consultationSchema, signal),
  change: (id: string, action: string, body: unknown, key: string) =>
    clinicalChange(
      '/consultations/' + encodeURIComponent(id) + '/' + action,
      body,
      consultationSchema,
      key,
    ),
  start: (id: string, version: number, key: string) =>
    clinicalChange(
      '/appointments/' + encodeURIComponent(id) + '/start',
      { appointmentVersion: version },
      consultationSchema,
      key,
    ),
  noShow: (id: string, version: number, reason: string, key: string) =>
    clinicalChange(
      '/appointments/' + encodeURIComponent(id) + '/no-show',
      { appointmentVersion: version, reason },
      z.object({ id: z.uuid(), status: z.literal('no_show') }),
      key,
    ),
  published: (pet: string, section: string, signal?: AbortSignal) =>
    getJson(
      base + '/owner/clinical/pets/' + encodeURIComponent(pet) + '/' + encodeURIComponent(section),
      publishedClinicalSchema,
      signal,
    ),
  file: (role: 'owner' | 'veterinarian', id: string) =>
    base + '/' + role + '/clinical/results/' + encodeURIComponent(id) + '/file',
};
