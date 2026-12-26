import {
  contentListSchema,
  contentRecordSchema,
  publishedContentSchema,
} from '@el-flaco/contracts';
import { getJson } from './http';
import { adminChange } from './administration';
const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
export const contentService = {
  list: (signal?: AbortSignal) =>
    getJson(base + '/administrator/content', contentListSchema, signal),
  published: (signal?: AbortSignal) =>
    getJson(base + '/public/content', publishedContentSchema, signal),
  save: (key: string, body: unknown, requestKey: string) =>
    adminChange('/administrator/content/' + key, body, contentRecordSchema, requestKey),
  action: (key: string, action: 'publish' | 'withdraw', body: unknown, requestKey: string) =>
    adminChange(
      '/administrator/content/' + key + '/' + action,
      body,
      contentRecordSchema,
      requestKey,
    ),
};
