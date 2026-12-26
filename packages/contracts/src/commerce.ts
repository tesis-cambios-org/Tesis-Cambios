import { z } from 'zod';
import { nioAmountSchema } from './money.js';
import { inventoryQuantitySchema } from './inventory.js';

const reason = z.string().trim().min(1).max(500);
export const commerceQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    q: z.string().trim().max(80).default(''),
  })
  .strict();
export const cashOpenSchema = z.object({ opening: nioAmountSchema, reason }).strict();
export const cashCloseSchema = z
  .object({
    version: z.number().int().positive(),
    counted: nioAmountSchema,
    expected: nioAmountSchema,
    reason: z.string().trim().max(500),
  })
  .strict();
export const cartLineSchema = z
  .object({
    kind: z.enum(['product', 'service']),
    id: z.uuid(),
    quantity: inventoryQuantitySchema,
    prescriptionIndex: z.number().int().min(0).max(29).nullable(),
  })
  .strict();
export const cartSchema = z
  .object({
    appointmentCode: z.string().trim().min(1).max(80).nullable(),
    lines: z.array(cartLineSchema).max(30),
    dispatch: z
      .object({
        requestId: z.uuid(),
        version: z.number().int().positive(),
        outcome: z.enum(['total', 'partial', 'none']),
        reason,
      })
      .strict()
      .nullable(),
  })
  .strict()
  .refine((v) => new Set(v.lines.map((l) => l.kind + ':' + l.id)).size === v.lines.length, {
    path: ['lines'],
    message: 'Selecciona cada producto o servicio una sola vez.',
  });
export const checkoutSchema = z
  .object({
    intentId: z.uuid(),
    sessionId: z.uuid(),
    sessionVersion: z.number().int().positive(),
    cart: cartSchema,
    quoteHash: z.string().regex(/^[a-f0-9]{64}$/),
    method: z.enum(['cash', 'card', 'transfer']),
    received: nioAmountSchema,
    reference: z.string().trim().max(120),
  })
  .strict();
export const voidSaleSchema = z.object({ reason }).strict();
const signedAmount = z.string().regex(/^-?\d+\.\d{2}$/);
export const cashSessionSchema = z.object({
  id: z.uuid(),
  cashierId: z.uuid(),
  cashierName: z.string(),
  openedAt: z.string(),
  closedAt: z.string().nullable(),
  version: z.number().int(),
  opening: nioAmountSchema,
  counted: nioAmountSchema.nullable(),
  expected: signedAmount,
  cash: signedAmount,
  card: signedAmount,
  transfer: signedAmount,
  difference: signedAmount.nullable(),
  reason: z.string(),
  closeReason: z.string().nullable(),
  sales: z.number().int(),
});
export const cashSessionsSchema = z.object({
  items: z.array(cashSessionSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.literal(20),
});
export const commercialLineSchema = z.object({
  kind: z.enum(['product', 'service']),
  id: z.uuid(),
  code: z.string(),
  name: z.string(),
  unit: z.string(),
  quantity: inventoryQuantitySchema,
  price: nioAmountSchema,
  amount: nioAmountSchema,
  catalogVersion: z.number().int(),
  prescriptionIndex: z.number().int().nullable(),
});
export const commerceQuoteSchema = z.object({
  hash: z.string(),
  appointmentId: z.uuid().nullable(),
  appointmentCode: z.string().nullable(),
  consultationVersion: z.number().int().nullable(),
  ownerId: z.uuid().nullable(),
  ownerName: z.string().nullable(),
  petName: z.string().nullable(),
  veterinarianName: z.string().nullable(),
  lines: z.array(commercialLineSchema),
  total: nioAmountSchema,
  request: z
    .object({
      id: z.uuid(),
      version: z.number().int(),
      prescription: z.array(
        z.object({ medication: z.string(), quantity: z.number(), unit: z.string() }),
      ),
    })
    .nullable(),
});
export const saleSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  status: z.enum(['paid', 'void']),
  createdAt: z.string(),
  cashierName: z.string(),
  sessionId: z.uuid(),
  ownerId: z.uuid().nullable(),
  appointmentCode: z.string().nullable(),
  ownerName: z.string().nullable(),
  petName: z.string().nullable(),
  veterinarianName: z.string().nullable(),
  lines: z.array(commercialLineSchema),
  total: nioAmountSchema,
  method: z.enum(['cash', 'card', 'transfer']),
  received: nioAmountSchema,
  change: nioAmountSchema,
  reference: z.string(),
  inventoryOperationId: z.uuid(),
  dispatch: cartSchema.shape.dispatch,
  void: z.object({ reason: z.string(), actorName: z.string(), createdAt: z.string() }).nullable(),
});
export const salesSchema = z.object({
  items: z.array(saleSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.literal(20),
});
export const commercialCatalogSchema = z.object({
  items: z.array(
    z.object({
      kind: z.enum(['service', 'product']),
      id: z.uuid(),
      code: z.string(),
      name: z.string(),
      unit: z.string(),
      price: nioAmountSchema.nullable(),
    }),
  ),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.literal(20),
});
export const pendingChargesSchema = z.object({
  items: z.array(
    z.object({
      code: z.string(),
      petName: z.string(),
      ownerName: z.string(),
      completedAt: z.string(),
    }),
  ),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.literal(20),
});
export type CommerceCart = z.infer<typeof cartSchema>;
export type CommerceQuote = z.infer<typeof commerceQuoteSchema>;
export type Sale = z.infer<typeof saleSchema>;
export type CashSession = z.infer<typeof cashSessionSchema>;
