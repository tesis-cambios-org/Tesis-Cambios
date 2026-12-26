import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadEnvironment } from '../infrastructure/environment.js';
import { readConfig } from '../infrastructure/config.js';
loadEnvironment();
const config = readConfig();
if (config.NODE_ENV === 'production' || config.MAIL_TRANSPORT !== 'file')
  throw new Error('El buzón local solo está disponible en desarrollo con MAIL_TRANSPORT=file.');
const target = process.argv[process.argv.indexOf('--email') + 1];
if (!process.argv.includes('--email') || !target)
  throw new Error(
    'Usa npm.cmd run mail:read -w @el-flaco/api -- --email correo-de-prueba@example.test',
  );
let files: string[] = [];
try {
  files = await readdir(resolve(config.MAIL_OUTBOX_DIR));
} catch {
  console.log('El buzón de desarrollo está vacío.');
}
const messages = await Promise.all(
  files
    .filter((file) => file.endsWith('.json'))
    .map(
      async (file) =>
        JSON.parse(await readFile(resolve(config.MAIL_OUTBOX_DIR, file), 'utf8')) as {
          to: string;
          subject: string;
          text: string;
          createdAt: string;
        },
    ),
);
const selected = messages
  .filter((item) => item.to.toLowerCase() === target.toLowerCase())
  .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  .slice(0, 5);
for (const message of selected) console.log(`\n${message.createdAt}\n${message.text}\n`);
if (!selected.length) console.log('No hay mensajes para ese correo de prueba.');
