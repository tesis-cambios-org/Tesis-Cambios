import { z } from 'zod';
import { petSpeciesSchema } from './owner.js';
import { registerSchema } from './auth.js';

const text = (max = 120) => z.string().trim().min(1).max(max);
const optionalText = (max = 500) => z.string().trim().max(max).default('');
const birthDate = z.iso
  .date()
  .refine(
    (value) => value >= '1000-01-01' && value <= '9998-12-31',
    'Usa un año entre 1000 y 9998.',
  );
const dateTime = z.iso
  .datetime({ offset: true })
  .refine(
    (value) => value.slice(0, 10) >= '1000-01-01' && value.slice(0, 10) <= '9998-12-31',
    'Usa un año entre 1000 y 9998.',
  );
export const moneySchema = z
  .string()
  .regex(/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/, 'Usa un importe positivo con hasta dos decimales.')
  .nullable();
export const catalogKindSchema = z.enum([
  'services',
  'diagnoses',
  'specialties',
  'categories',
  'suppliers',
  'products',
]);
export type CatalogKind = z.infer<typeof catalogKindSchema>;
const common = { code: text(60), name: text(160), active: z.boolean(), demonstration: z.boolean() };
const priced = { purchasePrice: moneySchema, salePrice: moneySchema };
export const catalogInputSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('services'), ...common, price: moneySchema }).strict(),
  z.object({ kind: z.literal('diagnoses'), ...common }).strict(),
  z.object({ kind: z.literal('specialties'), ...common }).strict(),
  z.object({ kind: z.literal('categories'), ...common }).strict(),
  z
    .object({
      kind: z.literal('suppliers'),
      ...common,
      phone: optionalText(30),
      email: z.union([z.email(), z.literal('')]),
      address: optionalText(500),
    })
    .strict(),
  z
    .object({
      kind: z.literal('products'),
      ...common,
      categoryId: z.uuid(),
      supplierId: z.uuid().nullable(),
      unit: text(40),
      ...priced,
      minimumStock: z.number().int().min(0).max(1000000).nullable(),
      expiryWarningDays: z.number().int().min(0).max(3650).nullable(),
      perishable: z.boolean(),
    })
    .strict(),
]);
export type CatalogInput = z.infer<typeof catalogInputSchema>;
export const catalogRecordSchema = z.object({
  id: z.uuid(),
  version: z.number().int().positive(),
  value: catalogInputSchema,
});
export type CatalogRecord = z.infer<typeof catalogRecordSchema>;
export const catalogListSchema = z.object({
  items: z.array(catalogRecordSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.literal(20),
});
export const adminMutationSchema = z
  .object({ version: z.number().int().min(0), reason: text(500), value: catalogInputSchema })
  .strict();
export const adminListQuerySchema = z
  .object({
    q: z.string().trim().max(80).default(''),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    status: z.enum(['all', 'active', 'inactive']).default('all'),
  })
  .strict();
export const adminAccountSchema = z.object({
  id: z.uuid(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  phone: z.string(),
  birthDate: z.string(),
  role: z.enum(['owner', 'veterinarian', 'cashier', 'administrator']),
  active: z.boolean(),
  verified: z.boolean(),
  version: z.number().int(),
});
export type AdminAccount = z.infer<typeof adminAccountSchema>;
export const adminAccountsSchema = z.object({
  items: z.array(adminAccountSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.literal(20),
});
export const adminAccountInputSchema = adminAccountSchema
  .omit({ id: true, email: true, verified: true })
  .extend({
    firstName: registerSchema.shape.firstName,
    lastName: registerSchema.shape.lastName,
    phone: registerSchema.shape.phone,
    birthDate,
    reason: text(500),
  })
  .strict();
export const adminPetSchema = z.object({
  id: z.uuid(),
  ownerId: z.uuid(),
  ownerName: z.string(),
  name: z.string(),
  species: z.string(),
  breed: z.string(),
  sex: z.enum(['female', 'male', 'unknown']),
  color: z.string(),
  active: z.boolean(),
  version: z.number().int(),
});
export type AdminPet = z.infer<typeof adminPetSchema>;
export const adminPetsSchema = z.object({
  items: z.array(adminPetSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.literal(20),
});
export const adminPetInputSchema = z
  .object({
    version: z.number().int().positive(),
    name: text(80),
    breed: optionalText(80),
    sex: z.enum(['female', 'male', 'unknown']),
    color: optionalText(100),
    active: z.boolean(),
    reason: text(500),
  })
  .strict();
export const adminPetCreateSchema = z
  .object({
    ownerId: z.uuid(),
    name: text(80),
    species: petSpeciesSchema,
    speciesOther: optionalText(60),
    breed: optionalText(80),
    sex: z.enum(['female', 'male', 'unknown']),
    birthDate: birthDate.nullable(),
    approximateAgeMonths: z.number().int().min(0).max(1200).nullable(),
    color: optionalText(100),
    reason: text(500),
  })
  .strict()
  .refine((v) => (v.birthDate === null) !== (v.approximateAgeMonths === null), {
    message: 'Indica nacimiento o edad aproximada, solo uno de los dos.',
  })
  .refine((v) => v.species !== 'other' || !!v.speciesOther, { message: 'Indica la otra especie.' });
export const adminScheduleSchema = z
  .object({
    veterinarianId: z.uuid(),
    veterinarianName: z.string(),
    veterinarianEmail: z.string(),
    version: z.number().int().positive(),
    enabled: z.boolean(),
    demonstration: z.boolean(),
    workingDays: z.array(z.number().int().min(0).max(6)).max(7),
    breaks: z
      .array(
        z
          .object({
            fromMinute: z.number().int().min(480).max(1019),
            toMinute: z.number().int().min(481).max(1020),
          })
          .strict()
          .refine((v) => v.toMinute > v.fromMinute),
      )
      .max(8),
    serviceIds: z.array(z.uuid()).max(100),
    specialtyIds: z.array(z.uuid()).max(30),
    absences: z
      .array(
        z
          .object({
            id: z.uuid(),
            startsAt: dateTime,
            endsAt: dateTime,
            reason: text(500),
          })
          .strict()
          .refine((v) => Date.parse(v.endsAt) > Date.parse(v.startsAt)),
      )
      .max(100),
  })
  .strict();
export type AdminSchedule = z.infer<typeof adminScheduleSchema>;
export const adminScheduleInputSchema = adminScheduleSchema
  .omit({ veterinarianId: true, veterinarianName: true, veterinarianEmail: true })
  .extend({ reason: text(500) })
  .strict();
export const adminAuditSchema = z.object({
  items: z.array(
    z.object({
      id: z.uuid(),
      actorName: z.string(),
      action: z.string(),
      entity: z.string(),
      entityId: z.uuid(),
      reason: z.string(),
      createdAt: z.string(),
    }),
  ),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.literal(20),
});
export const adminResultSchema = z.object({ id: z.uuid(), version: z.number().int().positive() });
export const staffInvitationInputSchema = z
  .object({
    email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
    role: z.enum(['veterinarian', 'cashier', 'administrator']),
    reason: text(500),
  })
  .strict();
export const staffInvitationSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  role: z.enum(['veterinarian', 'cashier', 'administrator']),
  active: z.boolean(),
  expiresAt: z.string(),
  accepted: z.boolean(),
  expired: z.boolean(),
});
export const staffInvitationsSchema = z.object({
  items: z.array(staffInvitationSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.literal(20),
});
