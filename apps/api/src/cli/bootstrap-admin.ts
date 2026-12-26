import { z } from 'zod';
import { loadEnvironment } from '../infrastructure/environment.js';
import { readConfig } from '../infrastructure/config.js';
import { createAuthRuntime } from '../modules/auth/auth.js';
import { AdminRepository } from '../modules/administration/repository.js';
import { bootstrapAdministrator } from '../modules/administration/invitations.js';
loadEnvironment();
const config = readConfig();
if (config.NODE_ENV !== 'development')
  throw new Error('La instalación inicial solo se ejecuta en desarrollo local.');
if (!process.argv.includes('--email'))
  throw new Error(
    'Indica --email con la cuenta registrada y verificada que elegiste para administración.',
  );
const email = z
  .email()
  .parse(process.argv[process.argv.indexOf('--email') + 1])
  .trim()
  .toLowerCase();
const runtime = createAuthRuntime(config);
if (!runtime) throw new Error('Configura la base de datos antes de instalar.');
const client = await runtime.pool.connect();
try {
  await client.query('BEGIN');
  await bootstrapAdministrator(client, email, new AdminRepository(runtime.pool));
  await client.query('COMMIT');
  console.log('Primer administrador habilitado. Inicia sesión de nuevo con su contraseña propia.');
} catch (error) {
  await client.query('ROLLBACK');
  console.error(error instanceof Error ? error.message : 'No se pudo habilitar la cuenta.');
  process.exitCode = 1;
} finally {
  client.release();
  await runtime.pool.end();
}
