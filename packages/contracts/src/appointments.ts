import { z } from 'zod';

export const bookingStatusSchema = z.enum([
  'pending',
  'confirmed',
  'rejected',
  'rescheduling_pending',
  'in_consultation',
  'completed',
  'cancelled',
  'no_show',
]);
export type BookingStatus = z.infer<typeof bookingStatusSchema>;
export const bookingStatusLabels: Record<BookingStatus, string> = {
  pending: 'Pendiente de confirmación',
  confirmed: 'Confirmada',
  rejected: 'Rechazada',
  rescheduling_pending: 'Cambio propuesto',
  in_consultation: 'En consulta',
  completed: 'Completada',
  cancelled: 'Cancelada',
  no_show: 'No asistió',
};
export const bookingUrgencySchema = z.enum(['low', 'normal', 'high', 'emergency']);
export const bookingUrgencyLabels = {
  low: 'Baja',
  normal: 'Normal',
  high: 'Alta',
  emergency: 'Emergencia',
};
export const bookingDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Selecciona una fecha válida.')
  .refine((date) => {
    const timestamp = Date.parse(date + 'T12:00:00Z');
    return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date;
  }, 'Selecciona una fecha válida.');
export const bookingSlotSchema = z.object({
  date: bookingDateSchema,
  hour: z.number().int().min(8).max(16),
});
export const bookingInputSchema = bookingSlotSchema
  .extend({
    petId: z.uuid('Selecciona una mascota.'),
    serviceId: z.uuid('Selecciona un servicio.'),
    veterinarianId: z.uuid('Selecciona un veterinario.'),
    reason: z.string().trim().min(5, 'Describe el motivo con al menos 5 caracteres.').max(1000),
    observations: z.string().trim().max(2000).default(''),
    urgency: bookingUrgencySchema,
  })
  .strict();
export type BookingInput = z.infer<typeof bookingInputSchema>;
export const bookingActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('confirm'), version: z.number().int().positive() }).strict(),
  z
    .object({
      action: z.literal('reject'),
      version: z.number().int().positive(),
      reason: z.string().trim().min(5).max(1000),
    })
    .strict(),
  z
    .object({
      action: z.literal('cancel'),
      version: z.number().int().positive(),
      reason: z.string().trim().min(5).max(1000),
    })
    .strict(),
  z
    .object({
      action: z.literal('reschedule'),
      version: z.number().int().positive(),
      ...bookingSlotSchema.shape,
    })
    .strict(),
  z
    .object({
      action: z.literal('propose'),
      version: z.number().int().positive(),
      reason: z.string().trim().min(5).max(1000),
      ...bookingSlotSchema.shape,
    })
    .strict(),
  z.object({ action: z.literal('accept_proposal'), version: z.number().int().positive() }).strict(),
  z
    .object({ action: z.literal('decline_proposal'), version: z.number().int().positive() })
    .strict(),
]);
export type BookingAction = z.infer<typeof bookingActionSchema>;
export const bookingSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  petId: z.uuid(),
  petName: z.string(),
  petActive: z.boolean(),
  serviceId: z.uuid(),
  serviceName: z.string(),
  veterinarianId: z.uuid(),
  veterinarianName: z.string(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  status: bookingStatusSchema,
  urgency: bookingUrgencySchema,
  reason: z.string(),
  observations: z.string(),
  resolutionReason: z.string().nullable(),
  pendingUntil: z.iso.datetime().nullable(),
  version: z.number().int().positive(),
  proposal: z
    .object({
      startsAt: z.iso.datetime(),
      endsAt: z.iso.datetime(),
      expiresAt: z.iso.datetime(),
      reason: z.string(),
    })
    .nullable(),
  history: z.array(
    z.object({
      id: z.uuid(),
      action: z.string(),
      message: z.string(),
      createdAt: z.iso.datetime(),
    }),
  ),
  canChange: z.boolean(),
  canRespond: z.boolean(),
  demonstration: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type Booking = z.infer<typeof bookingSchema>;
export const bookingListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    status: z.union([bookingStatusSchema, z.literal('all')]).default('all'),
  })
  .strict();
export const bookingListSchema = z.object({
  items: z.array(bookingSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.literal(12),
});
export const bookingCatalogSchema = z.object({
  services: z.array(
    z.object({
      id: z.uuid(),
      slug: z.string(),
      name: z.string(),
      demonstration: z.boolean(),
      durationMinutes: z.literal(60),
    }),
  ),
  veterinarians: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      serviceIds: z.array(z.uuid()),
      demonstration: z.boolean(),
    }),
  ),
  policy: z.object({
    timeZone: z.literal('America/Managua'),
    pendingHours: z.number(),
    proposalHours: z.number(),
    horizonDays: z.number(),
    demonstration: z.literal(true),
  }),
});
export const bookingAvailabilityQuerySchema = z
  .object({
    petId: z.uuid(),
    serviceId: z.uuid(),
    veterinarianId: z.uuid(),
    date: bookingDateSchema,
  })
  .strict();
export const bookingAvailabilitySchema = z.object({
  date: bookingDateSchema,
  serverNow: z.iso.datetime(),
  slots: z.array(
    z.object({ hour: z.number(), startsAt: z.iso.datetime(), endsAt: z.iso.datetime() }),
  ),
});
