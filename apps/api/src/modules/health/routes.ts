import type { FastifyInstance } from 'fastify';
import { healthSchema } from '@el-flaco/contracts';
import type { Pool } from 'pg';

export async function registerHealthRoutes(
  app: FastifyInstance,
  options: { mode: 'development' | 'test' | 'production'; pool?: Pool },
) {
  app.get('/api/v1/health', async () => {
    let database: 'not_configured' | 'ready' | 'unavailable' = 'not_configured';
    if (options.pool) {
      try {
        await options.pool.query('SELECT 1');
        database = 'ready';
      } catch {
        database = 'unavailable';
      }
    }
    return healthSchema.parse({
      status: 'ok',
      service: 'el-flaco-api',
      phase: options.pool ? 11 : 1,
      mode: options.mode,
      dependencies: { database },
    });
  });
}
