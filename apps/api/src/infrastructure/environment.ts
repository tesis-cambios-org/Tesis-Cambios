import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

export function loadEnvironment() {
  const name = process.env.NODE_ENV === 'test' ? '.env.test' : '.env';
  const path = fileURLToPath(new URL(`../../${name}`, import.meta.url));
  if (existsSync(path))
    for (const [key, value] of Object.entries(parseEnv(readFileSync(path, 'utf8'))))
      if (process.env[key] === undefined) process.env[key] = value;
}
