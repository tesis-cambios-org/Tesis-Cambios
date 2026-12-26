import { z } from 'zod';
import { registerSchema } from './auth.js';

export const petSpeciesSchema = z.enum([
  'dog',
  'cat',
  'rabbit',
  'bird',
  'hamster',
  'guinea_pig',
  'tortoise',
  'other',
]);
export const petSpeciesLabels: Record<z.infer<typeof petSpeciesSchema>, string> = {
  dog: 'Perro',
  cat: 'Gato',
  rabbit: 'Conejo',
  bird: 'Ave',
  hamster: 'Hámster',
  guinea_pig: 'Cobaya',
  tortoise: 'Tortuga',
  other: 'Otra especie',
};
const text = (max: number) => z.string().trim().max(max, `Usa hasta ${max} caracteres.`);
const pastDate = z.iso
  .date('Escribe una fecha válida.')
  .refine(
    (value) => value <= new Date().toLocaleDateString('en-CA', { timeZone: 'America/Managua' }),
    'La fecha no puede ser futura.',
  );
const petFields = {
  name: text(80).min(1, 'Escribe el nombre.'),
  species: petSpeciesSchema,
  speciesOther: text(60).default(''),
  breed: text(80).default(''),
  sex: z.enum(['female', 'male', 'unknown']),
  birthDate: pastDate.nullable(),
  approximateAgeMonths: z.number().int().min(0).max(1200).nullable(),
  color: text(100).default(''),
  markings: text(500).default(''),
  allergies: text(1500).default(''),
  sterilized: z.enum(['yes', 'no', 'unknown']),
  observations: text(2000).default(''),
};
function validAge(value: { birthDate: string | null; approximateAgeMonths: number | null }) {
  return (value.birthDate === null) !== (value.approximateAgeMonths === null);
}
export const petInputSchema = z
  .object(petFields)
  .strict()
  .refine(validAge, {
    message: 'Indica nacimiento o edad aproximada, solo uno de los dos.',
    path: ['approximateAgeMonths'],
  })
  .refine((v) => v.species !== 'other' || v.speciesOther.length > 0, {
    message: 'Indica la especie.',
    path: ['speciesOther'],
  });
export const petUpdateSchema = z
  .object({ ...petFields, version: z.number().int().positive() })
  .strict()
  .refine(validAge, {
    message: 'Indica nacimiento o edad aproximada, solo uno de los dos.',
    path: ['approximateAgeMonths'],
  })
  .refine((v) => v.species !== 'other' || v.speciesOther.length > 0, {
    message: 'Indica la especie.',
    path: ['speciesOther'],
  });
export const petSchema = z.object({
  ...petFields,
  id: z.uuid(),
  active: z.boolean(),
  version: z.number().int(),
  ageAsOf: z.iso.date().nullable(),
  hasPhoto: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export const petListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    status: z.enum(['active', 'inactive', 'all']).default('active'),
    search: text(80).default(''),
    species: petSpeciesSchema.optional(),
  })
  .strict();
export const petListSchema = z.object({
  items: z.array(petSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export const profileInputSchema = registerSchema
  .pick({ firstName: true, lastName: true, phone: true, birthDate: true })
  .extend({ version: z.number().int().positive() })
  .strict();
export const ownerProfileSchema = profileInputSchema.extend({
  email: z.email(),
  emailVerified: z.boolean(),
  memberSince: z.iso.datetime(),
});
export const petStatusSchema = z
  .object({ active: z.boolean(), version: z.number().int().positive() })
  .strict();
export const petPhotoSchema = z
  .object({
    version: z.number().int().positive(),
    contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    data: z.string().min(1).max(7_000_000),
  })
  .strict();
export const petPhotoDeleteSchema = z.object({ version: z.number().int().positive() }).strict();
export const ownerNotificationSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  message: z.string(),
  href: z.string(),
  readAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export const notificationListSchema = z.object({
  items: z.array(ownerNotificationSchema),
  total: z.number().int(),
  unread: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export const ownerSummarySchema = z.object({
  activePets: z.number().int(),
  inactivePets: z.number().int(),
  unreadNotifications: z.number().int(),
});
export const ownerReadSectionSchema = z.enum([
  'appointments',
  'payments',
  'history',
  'vaccines',
  'prescriptions',
  'exams',
]);
export const ownerReadSchema = z.object({
  section: ownerReadSectionSchema,
  availability: z.literal('pending_module'),
  items: z.array(z.never()),
  phase: z.number().int(),
});
export type Pet = z.infer<typeof petSchema>;
export type PetInput = z.infer<typeof petInputSchema>;
export type OwnerProfile = z.infer<typeof ownerProfileSchema>;
