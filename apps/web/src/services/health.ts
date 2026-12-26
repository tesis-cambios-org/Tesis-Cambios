import { healthSchema, type Health } from '@el-flaco/contracts';
import { getJson } from './http';

export interface HealthService {
  check(signal?: AbortSignal): Promise<Health>;
}

const demonstrationHealth: Health = {
  status: 'ok',
  service: 'el-flaco-api',
  phase: 1,
  mode: 'demonstration',
  dependencies: { database: 'not_configured' },
};
export const demonstrationHealthService: HealthService = {
  check: async () => structuredClone(demonstrationHealth),
};
const baseUrl = import.meta.env.VITE_API_BASE_URL || '/api/v1';
const apiHealthService: HealthService = {
  check: (signal) => getJson(`${baseUrl.replace(/\/$/, '')}/health`, healthSchema, signal),
};
const dataSource = import.meta.env.VITE_DATA_SOURCE || 'api';
if (!['api', 'demo'].includes(dataSource)) throw new Error('VITE_DATA_SOURCE debe ser api o demo.');
export const healthService = dataSource === 'demo' ? demonstrationHealthService : apiHealthService;
