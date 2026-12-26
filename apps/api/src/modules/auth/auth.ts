import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { hash, verify } from '@node-rs/argon2';
import { Pool } from 'pg';
import { PostgresDialect } from 'kysely';
import type { AppConfig } from '../../infrastructure/config.js';
import { AuthRepository } from './repository.js';
import { createMailer } from './mail.js';

export function createAuthRuntime(config: AppConfig) {
  if (!config.DATABASE_URL || !config.BETTER_AUTH_SECRET) return undefined;
  const pool = new Pool({
    connectionString: config.DATABASE_URL,
    max: 8,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
  });
  // Pool errors never include connection URLs or authentication material in public responses.
  pool.on('error', () => undefined);
  const repository = new AuthRepository(pool);
  const send = createMailer(config);
  const auth = betterAuth({
    appName: 'El Flaco',
    baseURL: config.PUBLIC_ORIGIN,
    basePath: '/api/v1/auth',
    secret: config.BETTER_AUTH_SECRET,
    database: { dialect: new PostgresDialect({ pool }), type: 'postgres', transaction: true },
    trustedOrigins: [config.PUBLIC_ORIGIN],
    logger: { disabled: true },
    advanced: {
      cookiePrefix: config.NODE_ENV === 'test' ? 'el-flaco-test' : 'el-flaco',
      useSecureCookies: config.NODE_ENV === 'production',
      ipAddress: { ipAddressHeaders: ['x-el-flaco-client-ip'] },
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', path: '/' },
      database: { generateId: 'uuid' },
    },
    user: {
      modelName: 'auth_user',
      additionalFields: {
        firstName: { type: 'string', required: true },
        lastName: { type: 'string', required: true },
        phone: { type: 'string', required: true },
        birthDate: { type: 'string', required: true },
        role: {
          type: ['owner', 'veterinarian', 'cashier', 'administrator'],
          required: true,
          defaultValue: 'owner',
          input: false,
        },
        active: { type: 'boolean', required: true, defaultValue: true, input: false },
        termsVersion: {
          type: 'string',
          required: true,
          defaultValue: config.POLICY_VERSION,
          input: false,
        },
        termsAcceptedAt: {
          type: 'date',
          required: true,
          defaultValue: () => new Date(),
          input: false,
        },
      },
    },
    account: { modelName: 'auth_account' },
    session: {
      modelName: 'auth_session',
      expiresIn: 60 * 60 * 8,
      updateAge: 60 * 30,
      freshAge: 60 * 15,
      cookieCache: { enabled: false },
    },
    verification: { modelName: 'auth_verification', storeIdentifier: 'hashed' },
    rateLimit: {
      modelName: 'auth_rate_limit',
      enabled: true,
      storage: 'database',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 8 },
        '/sign-up/email': { window: 60, max: 5 },
        '/request-password-reset': { window: 60, max: 3 },
        '/send-verification-email': { window: 60, max: 3 },
      },
    },
    // Algorithm 2 is Argon2id; numeric value avoids an ambient const-enum import under verbatimModuleSyntax.
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: 15,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 30,
      password: {
        hash: (password) =>
          hash(password, { algorithm: 2, memoryCost: 65536, timeCost: 3, parallelism: 1 }),
        verify: ({ hash: encoded, password }) => verify(encoded, password),
      },
      sendResetPassword: async ({ user, token }) =>
        send({
          to: user.email,
          kind: 'reset',
          subject: 'Restablece tu contraseña',
          url: `${config.PUBLIC_ORIGIN}/restablecer-contrasena#token=${encodeURIComponent(token)}`,
        }),
      onPasswordReset: async ({ user }) => repository.audit('password_reset', user.id),
    },
    emailVerification: {
      expiresIn: 60 * 30,
      sendOnSignUp: true,
      sendOnSignIn: false,
      autoSignInAfterVerification: false,
      sendVerificationEmail: async ({ user, token }) => {
        await repository.saveVerification(token, user.id);
        await send({
          to: user.email,
          kind: 'verification',
          subject: 'Verifica tu correo electrónico',
          url: `${config.PUBLIC_ORIGIN}/verificar-correo#token=${encodeURIComponent(token)}`,
        });
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: {
              ...user,
              role: 'owner',
              active: true,
              termsVersion: config.POLICY_VERSION,
              termsAcceptedAt: new Date(),
            },
          }),
          after: async (user) => repository.audit('account_registered', user.id),
        },
      },
      session: {
        create: {
          before: async (session) => {
            const result = await pool.query(
              'SELECT active,"emailVerified" FROM auth_user WHERE id=$1',
              [session.userId],
            );
            if (!result.rows[0]?.active || !result.rows[0]?.emailVerified)
              throw new APIError('FORBIDDEN', { message: 'La cuenta no está habilitada.' });
            // Better Auth defaults non-remembered sessions to 24 h; enforce our 8 h ceiling too.
            return { data: { ...session, expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000) } };
          },
          after: async (session) => repository.audit('session_created', session.userId),
        },
      },
    },
  });
  return { auth, pool, repository, config };
}
export type AuthRuntime = NonNullable<ReturnType<typeof createAuthRuntime>>;
