import { z } from 'zod';
import {
  bookingSchema,
  bookingCatalogSchema,
  bookingListSchema,
  bookingAvailabilitySchema,
  apiErrorSchema,
  type BookingAction,
  type BookingInput,
} from '@el-flaco/contracts';
import { getJson } from './http';
import { AuthError } from './auth';
const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
async function change(path: string, body: unknown, key: string) {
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
      'No pudimos conectar. Reintenta con los mismos datos para comprobar el resultado.',
      'NETWORK_ERROR',
    );
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = apiErrorSchema.safeParse(data);
    throw new AuthError(
      parsed.success ? parsed.data.error.message : 'No se pudo completar la acción.',
      parsed.success ? parsed.data.error.code : 'HTTP_ERROR',
      parsed.success ? parsed.data.error.fields : {},
    );
  }
  const parsed = bookingSchema.safeParse(data);
  if (!parsed.success)
    throw new AuthError(
      'La respuesta no tiene el formato esperado. Recarga para comprobar el resultado.',
      'INVALID_RESPONSE',
    );
  return parsed.data;
}
export const appointmentService = {
  catalog: (signal?: AbortSignal) =>
    getJson(base + '/owner/booking-catalog', bookingCatalogSchema, signal),
  availability: (query: string, signal?: AbortSignal) =>
    getJson(base + '/owner/availability?' + query, bookingAvailabilitySchema, signal),
  list: (role: 'owner' | 'veterinarian', query: string, signal?: AbortSignal) =>
    getJson(base + '/' + role + '/appointments?' + query, bookingListSchema, signal),
  get: (role: 'owner' | 'veterinarian', id: string, signal?: AbortSignal) =>
    getJson(base + '/' + role + '/appointments/' + encodeURIComponent(id), bookingSchema, signal),
  changeAvailability: (
    role: 'owner' | 'veterinarian',
    id: string,
    date: string,
    signal?: AbortSignal,
  ) =>
    getJson(
      base +
        '/' +
        role +
        '/appointments/' +
        encodeURIComponent(id) +
        '/availability?' +
        new URLSearchParams({ date }),
      bookingAvailabilitySchema,
      signal,
    ),
  create: (input: BookingInput, key: string) => change('/owner/appointments', input, key),
  act: (role: 'owner' | 'veterinarian', id: string, input: BookingAction, key: string) =>
    change('/' + role + '/appointments/' + encodeURIComponent(id) + '/actions', input, key),
};
export type BookingCatalog = z.infer<typeof bookingCatalogSchema>;
