import {
  cashSessionsSchema,
  cashSessionSchema,
  commerceQuoteSchema,
  commercialCatalogSchema,
  salesSchema,
  saleSchema,
  pendingChargesSchema,
  type CommerceCart,
} from '@el-flaco/contracts';
import { getJson } from './http';
import { adminChange } from './administration';
export type CommerceRole = 'cashier' | 'administrator' | 'owner';
const root = (role: CommerceRole) => '/' + role + '/commerce';
const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
export const commerceService = {
  sessions: (role: 'cashier' | 'administrator', query: string, signal?: AbortSignal) =>
    getJson(base + root(role) + '/sessions?' + query, cashSessionsSchema, signal),
  sales: (role: CommerceRole, query: string, signal?: AbortSignal) =>
    getJson(base + root(role) + '/sales?' + query, salesSchema, signal),
  sale: (role: CommerceRole, id: string, signal?: AbortSignal) =>
    getJson(base + root(role) + '/sales/' + id, saleSchema, signal),
  catalog: (query: string, signal?: AbortSignal) =>
    getJson(base + root('cashier') + '/catalog?' + query, commercialCatalogSchema, signal),
  pending: (query: string, signal?: AbortSignal) =>
    getJson(base + root('cashier') + '/pending?' + query, pendingChargesSchema, signal),
  quote: (cart: CommerceCart) =>
    adminChange(root('cashier') + '/quote', cart, commerceQuoteSchema, crypto.randomUUID()),
  open: (body: unknown, key: string) =>
    adminChange(root('cashier') + '/sessions', body, cashSessionSchema, key),
  close: (id: string, body: unknown, key: string) =>
    adminChange(root('cashier') + '/sessions/' + id + '/close', body, cashSessionSchema, key),
  checkout: (body: unknown, key: string) =>
    adminChange(root('cashier') + '/sales', body, saleSchema, key),
  void: (id: string, body: unknown, key: string) =>
    adminChange(root('administrator') + '/sales/' + id + '/void', body, saleSchema, key),
};
