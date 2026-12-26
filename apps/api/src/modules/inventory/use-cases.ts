import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { z } from 'zod';
import {
  quantityToMillis,
  millisToQuantity,
  consumptionSchema,
  type inventoryReceiptSchema,
  type inventoryAdjustmentSchema,
  type inventoryLotStatusSchema,
  type consumptionCreateSchema,
  type consumptionActionSchema,
} from '@el-flaco/contracts';
import {
  InventoryRepository,
  inventoryConflict,
  inventoryMissing,
  inventoryRole,
  type InventoryActor,
} from './repository.js';
import { getOperation, getConsumption, lotBalances } from './queries.js';

async function product(c: PoolClient, id: string) {
  const row = (
    await c.query(
      'SELECT p.id,p.code,p.name,p.active,ap.unit,ap.perishable FROM admin_product ap JOIN admin_catalog p ON p.id=ap.id WHERE p.id=$1',
      [id],
    )
  ).rows[0];
  if (!row) throw inventoryMissing();
  return row;
}
async function lot(c: PoolClient, id: string) {
  const row = (
    await c.query(
      'SELECT id,product_id,code,expires_on::text,unit,blocked,version FROM inventory_lot WHERE id=$1 FOR UPDATE',
      [id],
    )
  ).rows[0];
  if (!row) throw inventoryMissing();
  return row;
}
async function operation(
  c: PoolClient,
  actor: InventoryActor,
  kind: string,
  reason: string,
  details: unknown,
  consumption: string | null = null,
  reverses: string | null = null,
) {
  const id = randomUUID();
  await c.query(
    'INSERT INTO inventory_operation(id,actor_id,kind,reason,details,consumption_id,reverses_id) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [id, actor.id, kind, reason, JSON.stringify(details), consumption, reverses],
  );
  return id;
}
async function movement(c: PoolClient, op: string, lotId: string, delta: bigint) {
  // Product/unit snapshots survive subsequent catalogue renaming or deactivation.
  await c.query(
    `INSERT INTO inventory_movement(id,operation_id,lot_id,delta,product_code,product_name,unit) SELECT $1,$2,l.id,$4,p.code,p.name,l.unit FROM inventory_lot l JOIN admin_catalog p ON p.id=l.product_id WHERE l.id=$3`,
    [randomUUID(), op, lotId, millisToQuantity(delta)],
  );
}
async function ownConsultation(c: PoolClient, actor: InventoryActor, id: string) {
  const row = (
    await c.query(
      'SELECT id,version FROM clinical_consultation WHERE id=$1 AND veterinarian_id=$2',
      [id, actor.id],
    )
  ).rows[0];
  if (!row) throw inventoryMissing();
  return row;
}
export class InventoryUseCases {
  constructor(readonly repo: InventoryRepository) {}
  receipt(actor: InventoryActor, key: string, input: z.infer<typeof inventoryReceiptSchema>) {
    inventoryRole(actor, 'administrator');
    return this.repo.mutation(actor, key, 'receipt', input, async (c) => {
      const p = await product(c, input.productId);
      if (!p.active)
        throw inventoryConflict('Reactiva el producto antes de registrar una reposición.');
      if (p.perishable && !input.expiresOn)
        throw inventoryConflict('El producto perecedero requiere fecha de vencimiento.');
      let supplierName: string | null = null;
      if (input.supplierId) {
        const supplier = (
          await c.query(
            "SELECT name FROM admin_catalog WHERE id=$1 AND kind='suppliers' AND active",
            [input.supplierId],
          )
        ).rows[0];
        if (!supplier) throw inventoryConflict('Selecciona un proveedor activo.');
        supplierName = supplier.name;
      }
      const existing = (
        await c.query(
          'SELECT id,version,expires_on::text FROM inventory_lot WHERE product_id=$1 AND lower(code)=lower($2) FOR UPDATE',
          [p.id, input.lotCode],
        )
      ).rows[0];
      let id: string;
      if (existing) {
        if (existing.version !== input.lotVersion)
          throw inventoryConflict(
            'Este lote ya existe o cambió. Ábrelo y utiliza Reponer para añadir existencias.',
          );
        if (existing.expires_on !== input.expiresOn)
          throw inventoryConflict(
            'Un lote conserva su vencimiento original. Registra un código de lote diferente.',
          );
        id = existing.id;
      } else {
        if (input.lotVersion !== null) throw inventoryConflict();
        id = randomUUID();
        await c.query(
          'INSERT INTO inventory_lot(id,product_id,code,expires_on,unit,perishable,created_by) VALUES($1,$2,$3,$4,$5,$6,$7)',
          [id, p.id, input.lotCode, input.expiresOn, p.unit, p.perishable, actor.id],
        );
      }
      const op = await operation(c, actor, 'receipt', input.reason, {
        reference: input.reference,
        supplierId: input.supplierId,
        supplierName,
        purchasePrice: input.purchasePrice,
        currency: 'NIO',
      });
      await movement(c, op, id, quantityToMillis(input.quantity));
      return getOperation(c, op);
    });
  }
  adjust(
    actor: InventoryActor,
    key: string,
    id: string,
    input: z.infer<typeof inventoryAdjustmentSchema>,
  ) {
    inventoryRole(actor, 'administrator');
    return this.repo.mutation(actor, key, 'adjust:' + id, input, async (c, today) => {
      const row = await lot(c, id);
      if (row.version !== input.version) throw inventoryConflict();
      if (input.cause === 'expired' && (!row.expires_on || row.expires_on >= today))
        throw inventoryConflict('La baja por vencimiento requiere un lote ya vencido.');
      const op = await operation(c, actor, 'adjustment', input.reason, {
        cause: input.cause,
        direction: input.direction,
      });
      await movement(
        c,
        op,
        id,
        quantityToMillis(input.quantity) * (input.direction === 'out' ? -1n : 1n),
      );
      return getOperation(c, op);
    });
  }
  lotStatus(
    actor: InventoryActor,
    key: string,
    id: string,
    input: z.infer<typeof inventoryLotStatusSchema>,
  ) {
    inventoryRole(actor, 'administrator');
    return this.repo.mutation(actor, key, 'lot-status:' + id, input, async (c) => {
      const row = await lot(c, id);
      if (row.version !== input.version) throw inventoryConflict();
      const op = await operation(c, actor, 'lot_status', input.reason, {
        lotId: id,
        lotCode: row.code,
        productId: row.product_id,
        beforeBlocked: row.blocked,
        blocked: input.blocked,
      });
      await c.query('UPDATE inventory_lot SET blocked=$2,version=version+1 WHERE id=$1', [
        id,
        input.blocked,
      ]);
      return getOperation(c, op);
    });
  }
  reverse(actor: InventoryActor, key: string, id: string, reason: string) {
    inventoryRole(actor, 'administrator');
    return this.repo.mutation(actor, key, 'reverse:' + id, { reason }, async (c) => {
      const original = await getOperation(c, id);
      if (
        original.kind === 'sale' ||
        original.kind === 'reversal' ||
        original.kind === 'lot_status' ||
        original.reversedById
      )
        throw inventoryConflict(
          'Este movimiento no admite otra reversión. El original se conserva.',
        );
      // Acquire all affected lot locks in ID order, including multi-lot FEFO events.
      const ids = original.lines.map((l) => l.lotId).sort();
      for (const lotId of ids) await lot(c, lotId);
      const op = await operation(
        c,
        actor,
        'reversal',
        reason,
        { originalKind: original.kind },
        null,
        id,
      );
      for (const line of original.lines) {
        const negative = line.delta.startsWith('-');
        const amount = quantityToMillis(negative ? line.delta.slice(1) : line.delta);
        await movement(c, op, line.lotId, negative ? amount : -amount);
      }
      return getOperation(c, op);
    });
  }
  createConsumption(
    actor: InventoryActor,
    key: string,
    input: z.infer<typeof consumptionCreateSchema>,
  ) {
    inventoryRole(actor, 'veterinarian');
    return this.repo.mutation(actor, key, 'consumption-create', input, async (c) => {
      const consultation = await ownConsultation(c, actor, input.consultationId);
      if (consultation.version !== input.consultationVersion)
        throw inventoryConflict('La consulta cambió. Actualiza antes de preparar el consumo.');
      const lines = [];
      for (const line of input.lines) {
        const p = await product(c, line.productId);
        if (!p.active) throw inventoryConflict('No puedes añadir un producto inactivo al consumo.');
        lines.push({ ...line, productName: p.name, productCode: p.code, unit: p.unit });
      }
      const id = randomUUID();
      await c.query(
        'INSERT INTO inventory_consumption(id,consultation_id,veterinarian_id,reason,lines) VALUES($1,$2,$3,$4,$5)',
        [id, input.consultationId, actor.id, input.reason, JSON.stringify(lines)],
      );
      return getConsumption(c, actor, id);
    });
  }
  actConsumption(
    actor: InventoryActor,
    key: string,
    id: string,
    input: z.infer<typeof consumptionActionSchema>,
  ) {
    inventoryRole(actor, 'veterinarian');
    return this.repo.mutation(actor, key, 'consumption-action:' + id, input, async (c, today) => {
      const item = consumptionSchema.parse(await getConsumption(c, actor, id));
      await ownConsultation(c, actor, item.consultationId);
      if (item.version !== input.version || item.status !== 'pending')
        throw inventoryConflict(
          'Este consumo ya fue confirmado o cancelado. No se vuelve a descontar.',
        );
      if (input.action === 'cancel') {
        await c.query(
          "UPDATE inventory_consumption SET status='cancelled',version=version+1 WHERE id=$1",
          [id],
        );
        return getConsumption(c, actor, id);
      }
      const allocations: { lotId: string; quantity: bigint }[] = [];
      for (const line of item.lines) {
        const p = await product(c, line.productId);
        if (!p.active || p.unit !== line.unit)
          throw inventoryConflict('El producto o su unidad ya no está disponible.');
        const lots = (
          await c.query(
            `WITH lb AS (${lotBalances}) SELECT id,balance::text FROM lb WHERE product_id=$1 AND NOT blocked AND balance>0 AND (expires_on IS NULL OR expires_on >= $2::date) ORDER BY expires_on NULLS LAST,created_at,id`,
            [line.productId, today],
          )
        ).rows;
        let remaining = quantityToMillis(line.quantity);
        for (const candidate of lots) {
          if (remaining === 0n) break;
          const available = quantityToMillis(candidate.balance);
          const take = available < remaining ? available : remaining;
          allocations.push({ lotId: candidate.id, quantity: take });
          remaining -= take;
        }
        if (remaining > 0n)
          throw inventoryConflict(
            'No hay existencias aptas suficientes para ' +
              line.productName +
              '. El consumo sigue pendiente.',
          );
      }
      for (const lotId of allocations.map((a) => a.lotId).sort()) await lot(c, lotId);
      const op = await operation(c, actor, 'consumption', item.reason, {}, id);
      for (const allocation of allocations)
        await movement(c, op, allocation.lotId, -allocation.quantity);
      await c.query(
        "UPDATE inventory_consumption SET status='confirmed',version=version+1 WHERE id=$1",
        [id],
      );
      return getConsumption(c, actor, id);
    });
  }
}
