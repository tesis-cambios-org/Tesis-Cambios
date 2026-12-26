import { z } from 'zod';

const environmentSchema = z.object({
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.string().startsWith('postgresql://').optional(),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  PUBLIC_ORIGIN: z.url().default('http://127.0.0.1:5173'),
  MAIL_TRANSPORT: z.enum(['file', 'smtp']).default('file'),
  MAIL_OUTBOX_DIR: z.string().default('../../.local/mail'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  POLICY_VERSION: z.string().default('prototipo-2026-12-v1'),
  AGENDA_PENDING_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  AGENDA_PROPOSAL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  AGENDA_HORIZON_DAYS: z.coerce.number().int().min(1).max(365).default(90),
});

export function readConfig(environment: NodeJS.ProcessEnv = process.env) {
  const result = environmentSchema.safeParse(environment);
  if (!result.success) {
    // Solo nombres, nunca valores potencialmente secretos.
    throw new Error(
      `Configuración inválida: ${result.error.issues.map((i) => i.path.join('.')).join(', ')}`,
    );
  }
  const settings = result.data;
  const origin = new URL(settings.PUBLIC_ORIGIN);
  if (origin.pathname !== '/' || origin.search || origin.hash || origin.username || origin.password)
    throw new Error('Configuración inválida: PUBLIC_ORIGIN');
  if (settings.DATABASE_URL && !settings.BETTER_AUTH_SECRET)
    throw new Error('Configuración inválida: BETTER_AUTH_SECRET');
  if (settings.MAIL_TRANSPORT === 'smtp' && (!settings.SMTP_HOST || !settings.SMTP_FROM))
    throw new Error('Configuración inválida: SMTP_HOST, SMTP_FROM');
  if (
    settings.NODE_ENV === 'production' &&
    (!settings.DATABASE_URL ||
      settings.MAIL_TRANSPORT !== 'smtp' ||
      origin.protocol !== 'https:' ||
      settings.POLICY_VERSION.startsWith('prototipo-'))
  )
    throw new Error(
      'Configuración de producción incompleta: base de datos, SMTP, HTTPS y políticas validadas requeridos.',
    );
  return result.data;
}
export type AppConfig = ReturnType<typeof readConfig>;
