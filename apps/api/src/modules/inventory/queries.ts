import type { PoolClient } from 'pg';
import {
  stockProductsSchema,
  stockLotsSchema,
  inventoryOperationSchema,
  inventoryOperationsSchema,
  consumptionSchema,
  consumptionsSchema,
  pharmacyRequestsSchema,
  type InventoryQuery,
} from '@el-flaco/contracts';
import {
  InventoryRepository,
  inventoryMissing,
  inventoryRole,
  type InventoryActor,
} from './repository.js';

export const lotBalances = `SELECT l.*,COALESCE(sum(m.delta),0) balance FROM inventory_lot l LEFT JOIN inventory_movement m ON m.lot_id=l.id GROUP BY l.id`;
export async function getOperation(c: PoolClient, id: string) {
  const op = (
    await c.query(
      `SELECT o.id,o.kind,o.reason,u.name "actorName",o.created_at "createdAt",o.reverses_id "reversesId",r.id "reversedById",ic.consultation_id "consultationId",o.details FROM inventory_operation o JOIN auth_user u ON u.id=o.actor_id LEFT JOIN inventory_operation r ON r.reverses_id=o.id LEFT JOIN inventory_consumption ic ON ic.id=o.consumption_id WHERE o.id=$1`,
      [id],
    )
  ).rows[0];
  if (!op) throw inventoryMissing();
  const lines = (
    await c.query(
      `SELECT m.lot_id "lotId",l.code "lotCode",l.product_id "productId",m.product_code "productCode",m.product_name "productName",m.unit,m.delta::text,l.expires_on::text "expiresOn" FROM inventory_movement m JOIN inventory_lot l ON l.id=m.lot_id WHERE m.operation_id=$1 ORDER BY l.product_id,l.expires_on NULLS LAST,l.created_at,l.id`,
      [id],
    )
  ).rows;
  return inventoryOperationSchema.parse({ ...op, createdAt: op.createdAt.toISOString(), lines });
}
export async function getConsumption(c: PoolClient, actor: InventoryActor, id: string) {
  inventoryRole(actor, 'veterinarian');
  const row = (
    await c.query(
      `SELECT i.id,i.consultation_id "consultationId",a.code,p.name "petName",i.reason,i.version,i.status,i.created_at "createdAt",i.lines,o.id "operationId",EXISTS(SELECT 1 FROM inventory_operation r WHERE r.reverses_id=o.id) reversed FROM inventory_consumption i JOIN clinical_consultation cc ON cc.id=i.consultation_id JOIN agenda_appointment a ON a.id=cc.appointment_id JOIN owner_pet p ON p.id=cc.pet_id LEFT JOIN inventory_operation o ON o.consumption_id=i.id WHERE i.id=$1 AND i.veterinarian_id=$2`,
      [id, actor.id],
    )
  ).rows[0];
  if (!row) throw inventoryMissing();
  return consumptionSchema.parse({ ...row, createdAt: row.createdAt.toISOString() });
}
export class InventoryQueries {
  constructor(readonly repo: InventoryRepository) {}
  products(actor: InventoryActor, query: InventoryQuery) {
    return this.repo.transaction(actor, async (c, today) => {
      const sql = `WITH lb AS (${lotBalances}), s AS (
       SELECT p.id,p.code,p.name,p.active,p.demonstration,ap.unit,ap.perishable,ap.minimum_stock "minimumStock",ap.expiry_warning_days "expiryWarningDays",
       COALESCE(sum(lb.balance),0)::text physical,
       COALESCE(sum(lb.balance) FILTER(WHERE p.active AND NOT lb.blocked AND (lb.expires_on IS NULL OR lb.expires_on >= $1::date)),0)::text available,
       COALESCE(sum(lb.balance) FILTER(WHERE lb.expires_on < $1::date),0)::text expired,
       COALESCE(sum(lb.balance) FILTER(WHERE lb.blocked),0)::text blocked,
       count(lb.id)::int "lotCount",
       COALESCE(bool_or(lb.balance>0 AND NOT lb.blocked AND lb.expires_on >= $1::date AND lb.expires_on <= $1::date+ap.expiry_warning_days),false) expiring
       FROM admin_product ap JOIN admin_catalog p ON p.id=ap.id LEFT JOIN lb ON lb.product_id=p.id
       GROUP BY p.id,ap.id
      ), filtered AS (SELECT *, ("minimumStock" IS NOT NULL AND available::numeric <= "minimumStock") low,available::numeric=0 AS "out" FROM s)
      SELECT * FROM filtered WHERE ($2='' OR name ILIKE '%'||$2||'%' OR code ILIKE '%'||$2||'%')
      AND ($3='all' OR active=($3='active')) AND ($4='all' OR ($4='low' AND low) OR ($4='out' AND "out") OR ($4='expiring' AND expiring) OR ($4='expired' AND expired::numeric>0)) AND ($5::uuid IS NULL OR id=$5)`;
      const args = [today, query.q, query.status, query.state, query.productId ?? null];
      const total = Number(
        (await c.query(`SELECT count(*)::int n FROM (${sql}) counted`, args)).rows[0].n,
      );
      const items = (
        await c.query(sql + ' ORDER BY name,id LIMIT 20 OFFSET $6', [
          ...args,
          (query.page - 1) * 20,
        ])
      ).rows;
      return stockProductsSchema.parse({ items, total, page: query.page, pageSize: 20, today });
    });
  }
  lots(actor: InventoryActor, query: InventoryQuery) {
    return this.repo.transaction(actor, async (c, today) => {
      const sql = `WITH lb AS (${lotBalances}) SELECT lb.id,lb.product_id "productId",p.active "productActive",lb.code,p.name "productName",lb.unit,lb.expires_on::text "expiresOn",lb.blocked,COALESCE(lb.expires_on<$1::date,false) expired,
      COALESCE(lb.balance>0 AND NOT lb.blocked AND lb.expires_on >= $1::date AND lb.expires_on <= $1::date+ap.expiry_warning_days,false) expiring,
      lb.balance::text quantity,lb.version,lb.created_at "createdAt" FROM lb JOIN admin_catalog p ON p.id=lb.product_id JOIN admin_product ap ON ap.id=p.id
      WHERE ($2::uuid IS NULL OR lb.product_id=$2) AND ($3='' OR lb.code ILIKE '%'||$3||'%' OR p.name ILIKE '%'||$3||'%')`;
      const args = [today, query.productId ?? null, query.q];
      const total = Number(
        (await c.query(`SELECT count(*)::int n FROM (${sql}) counted`, args)).rows[0].n,
      );
      const items = (
        await c.query(sql + ' ORDER BY "expiresOn" NULLS LAST,"createdAt",id LIMIT 20 OFFSET $4', [
          ...args,
          (query.page - 1) * 20,
        ])
      ).rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
      return stockLotsSchema.parse({ items, total, page: query.page, pageSize: 20, today });
    });
  }
  operations(actor: InventoryActor, query: InventoryQuery) {
    inventoryRole(actor, 'administrator');
    return this.repo.transaction(actor, async (c) => {
      const filter = `FROM inventory_operation o JOIN auth_user u ON u.id=o.actor_id WHERE ($1='' OR o.reason ILIKE '%'||$1||'%' OR u.name ILIKE '%'||$1||'%') AND ($2::uuid IS NULL OR EXISTS(SELECT 1 FROM inventory_movement m JOIN inventory_lot l ON l.id=m.lot_id WHERE m.operation_id=o.id AND l.product_id=$2))`;
      const args = [query.q, query.productId ?? null];
      const total = Number((await c.query('SELECT count(*)::int n ' + filter, args)).rows[0].n);
      const ids = (
        await c.query(
          'SELECT o.id ' + filter + ' ORDER BY o.created_at DESC,o.id LIMIT 20 OFFSET $3',
          [...args, (query.page - 1) * 20],
        )
      ).rows;
      const items = [];
      for (const row of ids) items.push(await getOperation(c, row.id));
      return inventoryOperationsSchema.parse({ items, total, page: query.page, pageSize: 20 });
    });
  }
  consumptions(actor: InventoryActor, query: InventoryQuery) {
    inventoryRole(actor, 'veterinarian');
    return this.repo.transaction(actor, async (c) => {
      const filter = `FROM inventory_consumption i JOIN clinical_consultation cc ON cc.id=i.consultation_id JOIN agenda_appointment a ON a.id=cc.appointment_id JOIN owner_pet p ON p.id=cc.pet_id WHERE i.veterinarian_id=$1 AND ($2::uuid IS NULL OR i.consultation_id=$2) AND ($3='' OR a.code ILIKE '%'||$3||'%' OR p.name ILIKE '%'||$3||'%')`;
      const args = [actor.id, query.consultationId ?? null, query.q];
      const total = Number((await c.query('SELECT count(*)::int n ' + filter, args)).rows[0].n);
      const ids = (
        await c.query(
          'SELECT i.id ' + filter + ' ORDER BY i.created_at DESC,i.id LIMIT 20 OFFSET $4',
          [...args, (query.page - 1) * 20],
        )
      ).rows;
      const items = [];
      for (const row of ids) items.push(await getConsumption(c, actor, row.id));
      return consumptionsSchema.parse({ items, total, page: query.page, pageSize: 20 });
    });
  }
  pharmacy(actor: InventoryActor, query: InventoryQuery) {
    if (actor.role === 'administrator') throw inventoryMissing();
    return this.repo.transaction(actor, async (c) => {
      const filter = `FROM clinical_pharmacy_request r JOIN clinical_consultation cc ON cc.id=r.consultation_id JOIN agenda_appointment a ON a.id=cc.appointment_id JOIN owner_pet p ON p.id=cc.pet_id JOIN auth_user u ON u.id=r.responsible_id JOIN auth_user ow ON ow.id=a.owner_id WHERE ($1='cashier' OR r.responsible_id=$2) AND ($3='' OR a.code ILIKE '%'||$3||'%' OR p.name ILIKE '%'||$3||'%')`;
      const args = [actor.role, actor.id, query.q];
      const total = Number((await c.query('SELECT count(*)::int n ' + filter, args)).rows[0].n);
      const items = (
        await c.query(
          `SELECT r.id,r.consultation_id "consultationId",a.code,p.name "petName",ow.name "ownerName",u.name "veterinarianName",r.version,r.created_at "createdAt",r.prescription ` +
            filter +
            ' ORDER BY r.created_at DESC,r.id LIMIT 20 OFFSET $4',
          [...args, (query.page - 1) * 20],
        )
      ).rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
      return pharmacyRequestsSchema.parse({ items, total, page: query.page, pageSize: 20 });
    });
  }
}
