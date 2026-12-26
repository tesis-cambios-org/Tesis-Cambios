import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max);
const required = (max: number) => text(max).min(1, 'Completa este campo.');
const date = z.iso
  .date()
  .refine(
    (value) => value >= '1000-01-01' && value <= '9998-12-31',
    'Usa una fecha entre los años 1000 y 9998.',
  );
const version = z.number().int().positive();

// These describe professional input, never calculated diagnoses or doses.
export const clinicalPrioritySchema = z.enum(['low', 'normal', 'high', 'emergency']);
export const clinicalDiagnosisSchema = z
  .object({
    catalogId: z.uuid(),
    name: text(200).optional(),
    code: text(80).optional(),
    certainty: z.enum(['preliminary', 'definitive']),
    detail: text(2000),
  })
  .strict();
export const prescriptionLineSchema = z
  .object({
    medication: required(200),
    dose: required(200),
    route: required(120),
    frequency: required(200),
    duration: required(200),
    quantity: z.number().positive().max(1_000_000),
    unit: required(80),
    instructions: required(2000),
  })
  .strict();
export const clinicalPreventionSchema = z
  .object({
    kind: z.enum(['vaccine', 'deworming']),
    name: required(200),
    lot: required(120),
    appliedOn: date,
    nextDoseOn: date.nullable(),
    observations: text(2000),
  })
  .strict()
  .refine((value) => !value.nextDoseOn || value.nextDoseOn >= value.appliedOn, {
    path: ['nextDoseOn'],
    message: 'La próxima dosis debe ser posterior o igual a la aplicación.',
  });
export const clinicalProcedureSchema = z
  .object({
    serviceId: z.uuid(),
    name: text(200).optional(),
    quantity: z.number().int().min(1).max(100),
    observations: text(2000),
  })
  .strict();
export const clinicalExamRequestSchema = z
  .object({ type: required(200), observations: text(2000) })
  .strict();
export const consultationContentSchema = z
  .object({
    priority: clinicalPrioritySchema,
    reason: required(2000),
    symptoms: text(4000),
    weightKg: z.number().positive().max(10000).nullable(),
    temperatureC: z.number().min(0).max(60).nullable(),
    observations: text(4000),
    internalNotes: text(4000),
    diagnoses: z.array(clinicalDiagnosisSchema).max(20),
    procedures: z.array(clinicalProcedureSchema).max(30),
    treatment: text(4000),
    recommendations: text(4000),
    followUpOn: date.nullable(),
    prescription: z.array(prescriptionLineSchema).max(30),
    prevention: z.array(clinicalPreventionSchema).max(30),
    examRequests: z.array(clinicalExamRequestSchema).max(30),
  })
  .strict();
export const consultationStartSchema = z.object({ appointmentVersion: version }).strict();
export const consultationSaveSchema = z
  .object({ version, content: consultationContentSchema })
  .strict();
export const consultationFinalizeSchema = consultationSaveSchema.refine(
  (value) => value.content.diagnoses.length > 0,
  { path: ['content', 'diagnoses'], message: 'Registra al menos un diagnóstico profesional.' },
);
export const consultationCorrectionSchema = consultationSaveSchema
  .extend({ reason: required(2000).min(5) })
  .refine((value) => value.content.diagnoses.length > 0, {
    path: ['content', 'diagnoses'],
    message: 'Conserva al menos un diagnóstico profesional.',
  });
export const clinicalListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    search: text(80).default(''),
  })
  .strict();
export const clinicalCalendarQuerySchema = z
  .object({ date, view: z.enum(['day', 'week', 'month']) })
  .strict();
export const examResultInputSchema = z
  .object({
    version,
    examRequestId: z.uuid(),
    performedOn: date,
    observations: text(4000),
    filename: required(160).refine(
      (value) =>
        !/[\\/]/u.test(value) && ![...value].some((character) => character.charCodeAt(0) < 32),
      { message: 'Usa un nombre de archivo sin rutas ni caracteres de control.' },
    ),
    contentType: z.enum(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
    data: z.string().min(4).max(7_000_000),
  })
  .strict();

export type ConsultationContent = z.infer<typeof consultationContentSchema>;
export type PrescriptionLine = z.infer<typeof prescriptionLineSchema>;

export const clinicalSectionSchema = z.enum(['history', 'prescriptions', 'vaccines', 'exams']);
export const clinicalPublishSchema = z.object({ version, section: clinicalSectionSchema }).strict();
export const clinicalVersionSchema = z.object({ version }).strict();
export const clinicalNoShowSchema = z
  .object({ appointmentVersion: version, reason: required(1000).min(5) })
  .strict();
export const clinicalCatalogSchema = z.object({
  diagnoses: z.array(
    z.object({ id: z.uuid(), code: z.string(), name: z.string(), demonstration: z.boolean() }),
  ),
  services: z.array(z.object({ id: z.uuid(), name: z.string(), demonstration: z.boolean() })),
});
export const clinicalPatientSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  species: z.string(),
  active: z.boolean(),
  allergies: z.string(),
  observations: z.string(),
  canReadFullHistory: z.boolean(),
});
export const clinicalPatientsSchema = z.object({
  items: z.array(clinicalPatientSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.literal(12),
});
export const clinicalResultSchema = z.object({
  id: z.uuid(),
  examRequestId: z.uuid(),
  type: z.string(),
  performedOn: date,
  observations: z.string(),
  filename: z.string(),
  contentType: z.string(),
  publishedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export const consultationSchema = z.object({
  id: z.uuid(),
  appointmentId: z.uuid(),
  code: z.string(),
  petId: z.uuid(),
  petName: z.string(),
  veterinarianId: z.uuid(),
  veterinarianName: z.string(),
  status: z.enum(['in_consultation', 'completed']),
  version,
  content: consultationContentSchema,
  startedAt: z.iso.datetime(),
  completedAt: z.iso.datetime().nullable(),
  canEdit: z.boolean(),
  revisions: z.array(
    z.object({
      version,
      reason: z.string(),
      createdAt: z.iso.datetime(),
      content: consultationContentSchema,
    }),
  ),
  publications: z.array(
    z.object({ section: clinicalSectionSchema, version, publishedAt: z.iso.datetime() }),
  ),
  examRequests: z.array(z.object({ id: z.uuid(), type: z.string(), observations: z.string() })),
  results: z.array(clinicalResultSchema),
  pharmacyRequests: z.array(
    z.object({ id: z.uuid(), version, createdAt: z.iso.datetime(), status: z.literal('pending') }),
  ),
});
export const clinicalHistorySchema = z.object({
  patient: clinicalPatientSchema,
  items: z.array(consultationSchema),
});
export const publishedClinicalSchema = z.object({
  section: clinicalSectionSchema,
  items: z.array(
    z.object({
      id: z.uuid(),
      consultationId: z.uuid(),
      code: z.string(),
      petName: z.string(),
      veterinarianName: z.string(),
      completedAt: z.iso.datetime(),
      publishedAt: z.iso.datetime(),
      version,
      content: consultationContentSchema.omit({ internalNotes: true }).partial(),
      results: z.array(clinicalResultSchema),
    }),
  ),
});
export const clinicalDashboardSchema = z.object({
  consultations: z.number().int(),
  uniquePatients: z.number().int(),
  pending: z.number().int(),
  upcoming: z.number().int(),
  averageRating: z.number().min(1).max(5).nullable(),
  ratingsAvailability: z.literal('approved_only'),
  ratingsCount: z.number().int().nonnegative(),
});
export const clinicalCalendarSchema = z.object({
  from: date,
  to: date,
  items: z.array(
    z.object({
      id: z.uuid(),
      code: z.string(),
      petName: z.string(),
      startsAt: z.iso.datetime(),
      status: z.string(),
      consultationId: z.uuid().nullable(),
    }),
  ),
});
export type Consultation = z.infer<typeof consultationSchema>;
