import { z } from 'zod';
export * from './auth.js';
export * from './owner.js';
export * from './appointments.js';
export * from './clinical.js';
export * from './administration.js';

export const roleSchema = z.enum(['owner', 'veterinarian', 'cashier', 'administrator']);
export type Role = z.infer<typeof roleSchema>;

export const appointmentStatusSchema = z.enum([
  'pending',
  'confirmed',
  'rejected',
  'rescheduling_pending',
  'in_consultation',
  'completed',
  'cancelled',
  'no_show',
]);
export const urgencySchema = z.enum(['low', 'normal', 'high', 'emergency']);
export const paymentStatusSchema = z.enum(['pending', 'paid', 'not_applicable']);

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
    fields: z.record(z.string(), z.array(z.string())).optional(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const healthSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('el-flaco-api'),
  phase: z.union([
    z.literal(1),
    z.literal(3),
    z.literal(4),
    z.literal(5),
    z.literal(6),
    z.literal(7),
    z.literal(8),
    z.literal(9),
    z.literal(10),
    z.literal(11),
  ]),
  mode: z.enum(['development', 'test', 'production', 'demonstration']),
  dependencies: z.object({ database: z.enum(['not_configured', 'ready', 'unavailable']) }),
});
export type Health = z.infer<typeof healthSchema>;

// Contratos preparatorios; no implican endpoints ni autenticación implementados.
export interface SessionUser {
  id: string;
  displayName: string;
  role: Role;
  emailVerified: boolean;
}
export interface PageResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}
export type SessionState =
  | { status: 'unavailable' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; user: SessionUser };

export const demonstrationFormSchema = z.object({
  petName: z
    .string()
    .trim()
    .min(2, 'Escribe al menos 2 caracteres.')
    .max(80, 'Usa hasta 80 caracteres.'),
  species: z.enum(['dog', 'cat', 'rabbit', 'bird', 'hamster', 'guinea_pig', 'tortoise', 'other'], {
    error: 'Selecciona una especie.',
  }),
});
export * from './inventory.js';
export * from './money.js';
export * from './commerce.js';
export * from './reporting.js';
export * from './feedback.js';
export * from './content.js';
