import { reportSchema, reportFiltersSchema } from '@el-flaco/contracts';
import { getJson } from './http';
const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
export const reportingService = {
  report: (query: string, signal?: AbortSignal) =>
    getJson(base + '/administrator/reports?' + query, reportSchema, signal),
  filters: (signal?: AbortSignal) =>
    getJson(base + '/administrator/reports/filters', reportFiltersSchema, signal),
};
