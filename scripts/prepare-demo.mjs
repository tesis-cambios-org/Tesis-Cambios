import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { parseEnv, promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { createApp } from '../apps/api/dist/app.js';
import { readConfig } from '../apps/api/dist/infrastructure/config.js';
import { createAuthRuntime } from '../apps/api/dist/modules/auth/auth.js';
import { AdminRepository } from '../apps/api/dist/modules/administration/repository.js';
import { bootstrapAdministrator } from '../apps/api/dist/modules/administration/invitations.js';

const require = createRequire(new URL('../apps/api/package.json', import.meta.url));
const { Client } = require('pg');
const { hash } = require('@node-rs/argon2');
const run = promisify(execFile);
const root = resolve(import.meta.dirname, '..');
const directory = join(root, '.local', 'prototype');
const database = 'el_flaco_demo';
const role = 'el_flaco_demo_app';
const marker = 'El Flaco isolated demonstration managed by prepare-demo.mjs';
const accounts = [
  { email: 'maria@elflaco.ni', firstName: 'María', role: 'administrator' },
  { email: 'carlos@elflaco.ni', firstName: 'Carlos', role: 'owner' },
  { email: 'elena@elflaco.ni', firstName: 'Elena', role: 'veterinarian' },
  { email: 'caja@elflaco.ni', firstName: 'Caja', role: 'cashier' },
];

async function main() {
  const passwordFile = process.argv[process.argv.indexOf('--accounts-env') + 1];
  if (!process.argv.includes('--accounts-env') || !passwordFile)
    throw new Error('Private accounts environment required');
  const password = parseEnv(await readFile(resolve(passwordFile), 'utf8')).DEMO_PASSWORD;
  if (!password || password.length < 8 || password.length > 128)
    throw new Error('Explicit demo password required');
  await mkdir(directory, { recursive: true });
  const setupFile = join(directory, 'setup.json');
  let setup;
  try {
    setup = JSON.parse(await readFile(setupFile, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    setup = {
      databasePassword: randomBytes(32).toString('hex'),
      authSecret: randomBytes(48).toString('base64url'),
    };
    await writeFile(setupFile, JSON.stringify(setup), { flag: 'wx', mode: 0o600 });
  }
  const credentials = JSON.parse(
    await readFile(
      join(process.env.LOCALAPPDATA, 'ElFlaco', 'postgres-18', 'credentials.json'),
      'utf8',
    ),
  );
  if (!/^[a-f0-9]{64}$/.test(setup.databasePassword))
    throw new Error('Unexpected demo database credential format');
  const admin = new Client({
    host: '127.0.0.1',
    port: 55432,
    database: 'postgres',
    user: 'el_flaco_local_admin',
    password: credentials.admin,
  });
  await admin.connect();
  try {
    const exists = await admin.query(
      "SELECT shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=$1",
      [database],
    );
    if (exists.rowCount && exists.rows[0].marker !== marker)
      throw new Error('Unmanaged database: refusing changes');
    if (!exists.rowCount) {
      if ((await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [role])).rowCount)
        throw new Error('Unmanaged role: refusing changes');
      await admin.query(
        `CREATE ROLE ${role} LOGIN PASSWORD '${setup.databasePassword}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`,
      );
      await admin.query(`CREATE DATABASE ${database} OWNER ${role}`);
      await admin.query(`COMMENT ON DATABASE ${database} IS '${marker}'`);
      await admin.query(`REVOKE CONNECT ON DATABASE ${database} FROM PUBLIC`);
    }
  } finally {
    await admin.end();
  }
  const config = readConfig({
    NODE_ENV: 'development',
    HOST: '127.0.0.1',
    PORT: '3002',
    LOG_LEVEL: 'silent',
    DATABASE_URL: `postgresql://${role}:${setup.databasePassword}@127.0.0.1:55432/${database}`,
    BETTER_AUTH_SECRET: setup.authSecret,
    PUBLIC_ORIGIN: 'http://127.0.0.1:5180',
    MAIL_TRANSPORT: 'file',
    MAIL_OUTBOX_DIR: join(directory, 'mail'),
    POLICY_VERSION: 'prototipo-2026-12-v1',
  });
  const environment = Object.fromEntries(
    Object.entries(config).map(([key, value]) => [key, String(value)]),
  );
  await writeFile(
    join(directory, 'api.env'),
    Object.entries(environment)
      .map(([key, value]) => `${key}=${value.replaceAll('\\', '/')}`)
      .join('\n') + '\n',
    { mode: 0o600 },
  );
  await run(process.execPath, [join(root, 'apps/api/dist/cli/migrate.js')], {
    env: { ...process.env, ...environment },
    windowsHide: true,
  });
  const runtime = createAuthRuntime(config);
  const app = createApp({ mode: 'development', logger: false, auth: runtime });
  const headers = { Origin: config.PUBLIC_ORIGIN, 'X-El-Flaco-Request': '1' };
  const request = async (path, payload, cookie = '') => {
    const result = await app.inject({
      method: 'POST',
      url: '/api/v1' + path,
      headers: { ...headers, Cookie: cookie, 'Idempotency-Key': randomUUID() },
      payload,
    });
    if (result.statusCode < 200 || result.statusCode >= 300)
      throw new Error(`Demo request failed at ${path}, status ${result.statusCode}`);
    return result;
  };
  const cookie = (result) => result.cookies.map((item) => `${item.name}=${item.value}`).join('; ');
  let adminCookie;
  try {
    for (const account of accounts) {
      const existing = (
        await runtime.pool.query(
          'SELECT id,role,active,"emailVerified" verified FROM auth_user WHERE email=$1',
          [account.email],
        )
      ).rows[0];
      if (existing && (existing.role !== account.role || !existing.active || !existing.verified))
        throw new Error('Existing account requires manual review');
      if (!existing) {
        let invitation;
        if (['veterinarian', 'cashier'].includes(account.role)) {
          invitation = (
            await request(
              '/administrator/invitations',
              {
                email: account.email,
                role: account.role,
                reason: 'Cuenta ficticia solicitada para presentación académica',
              },
              adminCookie,
            )
          ).json().id;
        }
        await request('/auth/sign-up/email', {
          firstName: account.firstName,
          lastName: 'Demostración',
          email: account.email,
          phone: '88880000',
          birthDate: '1990-01-01',
          password: randomBytes(24).toString('base64url'),
          acceptTerms: true,
        });
        const files = await readdir(config.MAIL_OUTBOX_DIR);
        const messages = await Promise.all(
          files
            .filter((name) => name.endsWith('.json'))
            .map(async (name) =>
              JSON.parse(await readFile(join(config.MAIL_OUTBOX_DIR, name), 'utf8')),
            ),
        );
        const message = messages
          .filter((item) => item.to === account.email && item.kind === 'verification')
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        const token = new URLSearchParams(new URL(message.url).hash.slice(1)).get('token');
        await request('/auth/verify-email', { token });
        const user = (
          await runtime.pool.query('SELECT id FROM auth_user WHERE email=$1', [account.email])
        ).rows[0];
        const encoded = await hash(password, {
          algorithm: 2,
          memoryCost: 65536,
          timeCost: 3,
          parallelism: 1,
        });
        // Explicit demo-only credential provisioning; ordinary registration/reset policies stay unchanged.
        await runtime.pool.query(
          'UPDATE auth_account SET password=$1,"updatedAt"=now() WHERE "userId"=$2 AND "providerId"=\'credential\'',
          [encoded, user.id],
        );
        await runtime.repository.audit('demo_credential_provisioned', user.id);
        if (account.role === 'administrator') {
          const c = await runtime.pool.connect();
          try {
            await c.query('BEGIN');
            await bootstrapAdministrator(c, account.email, new AdminRepository(runtime.pool));
            await c.query('COMMIT');
          } catch (error) {
            await c.query('ROLLBACK');
            throw error;
          } finally {
            c.release();
          }
        }
        if (invitation) {
          const login = await request('/auth/sign-in/email', {
            email: account.email,
            password,
            rememberMe: false,
          });
          await request(
            `/owner/staff-invitations/${invitation}/accept`,
            { accept: true },
            cookie(login),
          );
        }
      }
      const login = await request('/auth/sign-in/email', {
        email: account.email,
        password,
        rememberMe: false,
      });
      const accountCookie = cookie(login);
      if (account.role === 'administrator') adminCookie = accountCookie;
      const session = await app.inject({
        method: 'GET',
        url: '/api/v1/session',
        headers: { Cookie: accountCookie },
      });
      if (session.json().user?.role !== account.role) throw new Error('Incorrect demo role');
      for (const portal of ['owner', 'veterinarian', 'cashier', 'administrator']) {
        const access = await app.inject({
          method: 'GET',
          url: '/api/v1/access/' + portal,
          headers: { Cookie: accountCookie },
        });
        if (access.statusCode !== (portal === account.role ? 200 : 403))
          throw new Error('Demo permissions failed');
      }
      await request('/auth/sign-out', {}, accountCookie);
      // Retain a separate admin session only for the remaining setup requests.
      if (account.role === 'administrator')
        adminCookie = cookie(
          await request('/auth/sign-in/email', {
            email: account.email,
            password,
            rememberMe: false,
          }),
        );
    }
    if (adminCookie) await request('/auth/sign-out', {}, adminCookie);
    const result = {
      completedAt: new Date().toISOString(),
      database,
      accounts: accounts.map(({ email, role }) => ({ email, role })),
      loginChecks: 4,
      accessChecks: 16,
      mailTransport: 'local files only',
      ordinaryPasswordMinimumUnchanged: 15,
    };
    await writeFile(join(directory, 'result.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(JSON.stringify(result));
  } finally {
    await app.close();
  }
}
try {
  await main();
} catch (error) {
  console.error(
    `Demo preparation not completed (${error.code ?? 'verification'}). Inspect privately; dev/test unchanged.`,
  );
  process.exitCode = 1;
}
