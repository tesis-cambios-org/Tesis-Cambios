import {
  feedbackListSchema,
  feedbackRecordSchema,
  feedbackEventsSchema,
  publicReviewsSchema,
} from '@el-flaco/contracts';
import { getJson } from './http';
import { adminChange } from './administration';
export type FeedbackRole = 'owner' | 'administrator';
const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
export const feedbackService = {
  list: (role: FeedbackRole, q: string, signal?: AbortSignal) =>
    getJson(base + '/' + role + '/feedback?' + q, feedbackListSchema, signal),
  detail: (role: FeedbackRole, id: string, signal?: AbortSignal) =>
    getJson(base + '/' + role + '/feedback/' + id, feedbackRecordSchema, signal),
  events: (role: FeedbackRole, id: string, page: number, signal?: AbortSignal) =>
    getJson(
      base + '/' + role + '/feedback/' + id + '/events?page=' + page,
      feedbackEventsSchema,
      signal,
    ),
  create: (body: unknown, key: string) =>
    adminChange('/owner/feedback', body, feedbackRecordSchema, key),
  act: (id: string, body: unknown, key: string) =>
    adminChange('/administrator/feedback/' + id, body, feedbackRecordSchema, key),
  published: (page: number, signal?: AbortSignal) =>
    getJson(base + '/public/reviews?page=' + page, publicReviewsSchema, signal),
};
