import { z } from 'zod';
export const contentKeySchema = z.enum(['home', 'about', 'contact']);
const text = (max: number) => z.string().trim().min(1).max(max);
export const contentValueSchema = z.discriminatedUnion('key', [
  z.object({ key: z.literal('home'), heading: text(160), description: text(2000) }).strict(),
  z
    .object({
      key: z.literal('about'),
      heading: text(160),
      description: text(2000),
      mission: text(2000),
      vision: text(2000),
    })
    .strict(),
  z
    .object({
      key: z.literal('contact'),
      address: text(500),
      location: text(160),
      phone: text(40).regex(/^[+\d() .-]+$/u),
      email: z.email().max(254),
    })
    .strict(),
]);
export const contentSaveSchema = z
  .object({ version: z.number().int().nonnegative(), reason: text(500), value: contentValueSchema })
  .strict();
export const contentPublishSchema = z
  .object({ version: z.number().int().positive(), reason: text(500), confirmed: z.literal(true) })
  .strict();
export const contentWithdrawSchema = z
  .object({ version: z.number().int().positive(), reason: text(500) })
  .strict();
export const contentRecordSchema = z.object({
  key: contentKeySchema,
  version: z.number().int().nonnegative(),
  draft: contentValueSchema.nullable(),
  published: contentValueSchema.nullable(),
  publishedVersion: z.number().int().nullable(),
});
export const contentListSchema = z.object({ items: z.array(contentRecordSchema) });
export const publishedContentSchema = z.object({ items: z.array(contentValueSchema) });
