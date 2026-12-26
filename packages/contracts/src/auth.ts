import { z } from 'zod';

export const termsVersion = 'prototipo-2026-12-v1';
const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Escribe un correo válido.'));
export const passwordSchema = z
  .string()
  .min(15, 'Usa al menos 15 caracteres. Puedes escribir una frase.')
  .max(128, 'Usa hasta 128 caracteres.');
export const registerSchema = z
  .object({
    firstName: z.string().trim().min(2, 'Escribe tus nombres.').max(80, 'Usa hasta 80 caracteres.'),
    lastName: z
      .string()
      .trim()
      .min(2, 'Escribe tus apellidos.')
      .max(100, 'Usa hasta 100 caracteres.'),
    email,
    phone: z
      .string()
      .trim()
      .regex(/^\+?[\d\s()-]{8,25}$/, 'Escribe un teléfono válido.')
      .refine((value) => value.replace(/\D/g, '').length >= 8, 'Escribe al menos 8 dígitos.'),
    birthDate: z.iso
      .date('Escribe una fecha válida.')
      .refine(
        (value) => value <= new Date().toLocaleDateString('en-CA', { timeZone: 'America/Managua' }),
        'La fecha de nacimiento no puede ser futura.',
      ),
    password: passwordSchema,
    acceptTerms: z.literal(true, { error: 'Acepta las condiciones del prototipo para continuar.' }),
  })
  .strict();
export const signInSchema = z
  .object({
    email,
    password: z.string().min(1, 'Escribe tu contraseña.').max(128),
    rememberMe: z.boolean().default(false),
  })
  .strict();
export const emailRequestSchema = z.object({ email }).strict();
export const verifyEmailSchema = z.object({ token: z.string().min(20).max(2048) }).strict();
export const resetPasswordSchema = z
  .object({ token: z.string().min(20).max(2048), newPassword: passwordSchema })
  .strict();
export const permissionSchema = z.enum([
  'identity:read',
  'sessions:manage',
  'portal:owner',
  'portal:veterinarian',
  'portal:cashier',
  'portal:administrator',
]);
export type Permission = z.infer<typeof permissionSchema>;
const authUserSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  role: z.enum(['owner', 'veterinarian', 'cashier', 'administrator']),
  emailVerified: z.boolean(),
});
export const sessionResponseSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('unavailable'), message: z.string() }),
  z.object({ status: z.literal('anonymous'), emailDelivery: z.enum(['local', 'smtp']) }),
  z.object({
    status: z.literal('authenticated'),
    user: authUserSchema,
    permissions: z.array(permissionSchema),
    expiresAt: z.iso.datetime(),
    emailDelivery: z.enum(['local', 'smtp']),
  }),
]);
export type AuthSession = z.infer<typeof sessionResponseSchema>;
export const authMessageSchema = z.object({ message: z.string() });
export const securitySessionSchema = z.object({
  id: z.string(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  current: z.boolean(),
  device: z.string(),
});
export const securitySessionsSchema = z.object({ sessions: z.array(securitySessionSchema) });
export const accessResponseSchema = z.object({
  role: authUserSchema.shape.role,
  message: z.string(),
});
export type RegisterInput = z.infer<typeof registerSchema>;
