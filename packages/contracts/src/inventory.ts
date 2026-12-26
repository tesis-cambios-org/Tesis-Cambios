import { z } from 'zod';
import { prescriptionLineSchema } from './clinical.js';

const required = (max: number) => z.string().trim().min(1, 'Completa este campo.').max(max);
const reason = required(500);
const version = z.number().int().positive();
export const stockQuantitySchema = z
  .string()
  .regex(
    /^(0|[1-9]\d{0,14})(\.\d{1,3})?$/,
    'Usa hasta tres decimales, con punto y sin separadores.',
  );
export function quantityToMillis(value: string): bigint {
  const [whole, fraction = ''] = stockQuantitySchema.parse(value).split('.');
  return BigInt(whole!) * 1000n + BigInt(fraction.padEnd(3, '0'));
}
export function millisToQuantity(value: bigint): string {
  const sign = value < 0n ? '-' : '';
  const absolute = value < 0n ? -value : value;
  return (
    sign + (absolute / 1000n).toString() + '.' + (absolute % 1000n).toString().padStart(3, '0')
  );
}
export const inventoryQuantitySchema = stockQuantitySchema.refine((v) => {
  if (!stockQuantitySchema.safeParse(v).success) return false;
  const n = quantityToMillis(v);
  return n > 0n && n <= 1_000_000_000n;
}, 'La cantidad debe ser mayor que cero y no superar 1000000 unidades.');
const money = z
  .string()
  .regex(/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/)
  .nullable();
const localDate = z.iso.date().refine((v) => v >= '1000-01-01' && v <= '9998-12-31');
export const inventoryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    q: z.string().trim().max(80).default(''),
    state: z.enum(['all', 'low', 'out', 'expiring', 'expired']).default('all'),
    status: z.enum(['all', 'active', 'inactive']).default('active'),
    productId: z.uuid().optional(),
    consultationId: z.uuid().optional(),
  })
  .strict();
export const inventoryReceiptSchema = z
  .object({
    productId: z.uuid(),
    lotCode: required(120),
    expiresOn: localDate.nullable(),
    lotVersion: version.nullable(),
    quantity: inventoryQuantitySchema,
    supplierId: z.uuid().nullable(),
    purchasePrice: money,
    reference: z.string().trim().max(200),
    reason,
  })
  .strict();
export const inventoryAdjustmentSchema = z
  .object({
    version,
    direction: z.enum(['in', 'out']),
    quantity: inventoryQuantitySchema,
    cause: z.enum(['loss', 'damage', 'expired', 'count_correction']),
    reason,
  })
  .strict()
  .refine((v) => v.cause === 'count_correction' || v.direction === 'out', {
    path: ['direction'],
    message: 'Pérdidas, daños y vencimientos son salidas.',
  });
export const inventoryLotStatusSchema = z
  .object({ version, blocked: z.boolean(), reason })
  .strict();
export const inventoryReversalSchema = z.object({ reason }).strict();
export const consumptionLineInputSchema = z
  .object({ productId: z.uuid(), quantity: inventoryQuantitySchema })
  .strict();
export const consumptionCreateSchema = z
  .object({
    consultationId: z.uuid(),
    consultationVersion: version,
    reason,
    lines: z.array(consumptionLineInputSchema).min(1).max(30),
  })
  .strict()
  .refine((v) => new Set(v.lines.map((l) => l.productId)).size === v.lines.length, {
    path: ['lines'],
    message: 'Selecciona cada producto una sola vez.',
  });
export const consumptionActionSchema = z
  .object({ version, action: z.enum(['confirm', 'cancel']) })
  .strict();
export const stockProductSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  name: z.string(),
  unit: z.string(),
  active: z.boolean(),
  demonstration: z.boolean(),
  perishable: z.boolean(),
  minimumStock: z.number().int().nullable(),
  expiryWarningDays: z.number().int().nullable(),
  physical: stockQuantitySchema,
  available: stockQuantitySchema,
  expired: stockQuantitySchema,
  blocked: stockQuantitySchema,
  lotCount: z.number().int(),
  low: z.boolean(),
  out: z.boolean(),
  expiring: z.boolean(),
});
const page = {
  page: z.number().int(),
  pageSize: z.literal(20),
  total: z.number().int().nonnegative(),
};
export const stockProductsSchema = z.object({
  ...page,
  items: z.array(stockProductSchema),
  today: localDate,
});
export const stockLotSchema = z.object({
  id: z.uuid(),
  productId: z.uuid(),
  productActive: z.boolean(),
  code: z.string(),
  productName: z.string(),
  unit: z.string(),
  expiresOn: localDate.nullable(),
  blocked: z.boolean(),
  expired: z.boolean(),
  expiring: z.boolean(),
  quantity: stockQuantitySchema,
  version,
  createdAt: z.iso.datetime(),
});
export const stockLotsSchema = z.object({
  ...page,
  items: z.array(stockLotSchema),
  today: localDate,
});
export const inventoryMovementSchema = z.object({
  lotId: z.uuid(),
  lotCode: z.string(),
  productId: z.uuid(),
  productCode: z.string(),
  productName: z.string(),
  unit: z.string(),
  delta: z.string().regex(/^-?(0|[1-9]\d*)(\.\d{1,3})?$/),
  expiresOn: localDate.nullable(),
});
export const inventoryOperationSchema = z.object({
  id: z.uuid(),
  kind: z.enum(['receipt', 'adjustment', 'consumption', 'reversal', 'lot_status', 'sale']),
  reason: z.string(),
  actorName: z.string(),
  createdAt: z.iso.datetime(),
  reversesId: z.uuid().nullable(),
  reversedById: z.uuid().nullable(),
  consultationId: z.uuid().nullable(),
  details: z.record(z.string(), z.unknown()),
  lines: z.array(inventoryMovementSchema),
});
export const inventoryOperationsSchema = z.object({
  ...page,
  items: z.array(inventoryOperationSchema),
});
export const consumptionLineSchema = consumptionLineInputSchema.extend({
  productName: z.string(),
  productCode: z.string(),
  unit: z.string(),
});
export const consumptionSchema = z.object({
  id: z.uuid(),
  consultationId: z.uuid(),
  code: z.string(),
  petName: z.string(),
  reason: z.string(),
  version,
  status: z.enum(['pending', 'confirmed', 'cancelled']),
  createdAt: z.iso.datetime(),
  lines: z.array(consumptionLineSchema),
  operationId: z.uuid().nullable(),
  reversed: z.boolean(),
});
export const consumptionsSchema = z.object({ ...page, items: z.array(consumptionSchema) });
export const pharmacyRequestsSchema = z.object({
  ...page,
  items: z.array(
    z.object({
      id: z.uuid(),
      consultationId: z.uuid(),
      code: z.string(),
      petName: z.string(),
      ownerName: z.string(),
      veterinarianName: z.string(),
      version,
      createdAt: z.iso.datetime(),
      prescription: z.array(prescriptionLineSchema),
    }),
  ),
});
export type InventoryQuery = z.infer<typeof inventoryQuerySchema>;
export type StockProduct = z.infer<typeof stockProductSchema>;
export type StockLot = z.infer<typeof stockLotSchema>;
export type InventoryOperation = z.infer<typeof inventoryOperationSchema>;
export type Consumption = z.infer<typeof consumptionSchema>;
