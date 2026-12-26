import {
  stockProductsSchema,
  stockLotsSchema,
  inventoryOperationsSchema,
  inventoryOperationSchema,
  consumptionsSchema,
  consumptionSchema,
  pharmacyRequestsSchema,
} from '@el-flaco/contracts';
import { getJson } from './http';
import { adminChange } from './administration';
export type InventoryRole = 'administrator' | 'veterinarian' | 'cashier';
const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
const prefix = (role: InventoryRole) => '/' + role + '/inventory';
export const inventoryService = {
  products: (role: InventoryRole, query: string, signal?: AbortSignal) =>
    getJson(base + prefix(role) + '/products?' + query, stockProductsSchema, signal),
  lots: (role: InventoryRole, query: string, signal?: AbortSignal) =>
    getJson(base + prefix(role) + '/lots?' + query, stockLotsSchema, signal),
  operations: (query: string, signal?: AbortSignal) =>
    getJson(
      base + prefix('administrator') + '/operations?' + query,
      inventoryOperationsSchema,
      signal,
    ),
  pharmacy: (role: InventoryRole, query: string, signal?: AbortSignal) =>
    getJson(base + prefix(role) + '/pharmacy?' + query, pharmacyRequestsSchema, signal),
  consumptions: (query: string, signal?: AbortSignal) =>
    getJson(base + prefix('veterinarian') + '/consumptions?' + query, consumptionsSchema, signal),
  receipt: (body: unknown, key: string) =>
    adminChange(prefix('administrator') + '/receipts', body, inventoryOperationSchema, key),
  adjust: (id: string, body: unknown, key: string) =>
    adminChange(
      prefix('administrator') + '/lots/' + id + '/adjust',
      body,
      inventoryOperationSchema,
      key,
    ),
  lotStatus: (id: string, body: unknown, key: string) =>
    adminChange(
      prefix('administrator') + '/lots/' + id + '/status',
      body,
      inventoryOperationSchema,
      key,
    ),
  reverse: (id: string, body: unknown, key: string) =>
    adminChange(
      prefix('administrator') + '/operations/' + id + '/reverse',
      body,
      inventoryOperationSchema,
      key,
    ),
  prepare: (body: unknown, key: string) =>
    adminChange(prefix('veterinarian') + '/consumptions', body, consumptionSchema, key),
  consumptionAction: (id: string, body: unknown, key: string) =>
    adminChange(prefix('veterinarian') + '/consumptions/' + id, body, consumptionSchema, key),
};
