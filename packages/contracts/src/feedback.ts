import { z } from 'zod';
export const feedbackKindSchema = z.enum(['review', 'complaint']);
export const feedbackStatusSchema = z.enum([
  'pending',
  'approved',
  'hidden',
  'in_review',
  'resolved',
]);
export const feedbackQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    kind: feedbackKindSchema,
    status: feedbackStatusSchema.optional(),
  })
  .strict();
export const feedbackCreateSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('review'),
      appointmentCode: z.string().trim().min(1).max(80),
      score: z.number().int().min(1).max(5),
      body: z.string().trim().max(2000).default(''),
    })
    .strict(),
  z
    .object({
      kind: z.literal('complaint'),
      appointmentCode: z.string().trim().max(80).nullable(),
      title: z.string().trim().min(5).max(160),
      body: z.string().trim().min(10).max(4000),
    })
    .strict(),
]);
export const feedbackActionSchema = z
  .object({
    version: z.number().int().positive(),
    status: feedbackStatusSchema,
    message: z.string().trim().min(1).max(4000),
  })
  .strict();
export const feedbackRecordSchema = z.object({
  id: z.uuid(),
  kind: feedbackKindSchema,
  title: z.string(),
  body: z.string(),
  score: z.number().int().min(1).max(5).nullable(),
  appointmentCode: z.string().nullable(),
  veterinarianName: z.string().nullable(),
  firstName: z.string(),
  status: feedbackStatusSchema,
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
});
export type FeedbackRecord = z.infer<typeof feedbackRecordSchema>;
export const feedbackListSchema = z.object({
  items: z.array(feedbackRecordSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});
export const feedbackEventsSchema = z.object({
  items: z.array(
    z.object({
      version: z.number().int(),
      actor: z.string(),
      status: feedbackStatusSchema,
      message: z.string(),
      createdAt: z.iso.datetime(),
    }),
  ),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});
export const publicReviewsSchema = z.object({
  items: z.array(
    z
      .object({
        firstName: z.string(),
        veterinarianName: z.string(),
        score: z.number().int().min(1).max(5),
        comment: z.string(),
      })
      .strict(),
  ),
  average: z.number().min(1).max(5).nullable(),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
