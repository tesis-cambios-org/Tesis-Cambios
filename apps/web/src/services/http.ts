import { apiErrorSchema } from '@el-flaco/contracts';
import type { z } from 'zod';

export class ServiceError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ServiceError';
  }
}

export async function getJson<T>(
  url: string,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(8000)])
        : AbortSignal.timeout(8000),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ServiceError(
      'No hay conexión con el servicio. Comprueba que la API esté iniciada y vuelve a intentar.',
      'NETWORK_ERROR',
    );
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = apiErrorSchema.safeParse(payload);
    throw new ServiceError(
      parsed.success
        ? parsed.data.error.message
        : 'El servicio no pudo responder. Inténtalo de nuevo.',
      parsed.success ? parsed.data.error.code : 'HTTP_ERROR',
      parsed.success ? parsed.data.error.requestId : undefined,
    );
  }
  const result = schema.safeParse(payload);
  if (!result.success)
    throw new ServiceError(
      'La respuesta del servicio no tiene el formato esperado.',
      'INVALID_RESPONSE',
    );
  return result.data;
}
