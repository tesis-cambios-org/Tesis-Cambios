import type { PoolClient } from 'pg';
import {
  cashSessionSchema,
  cashSessionsSchema,
  saleSchema,
  salesSchema,
  commercialCatalogSchema,
  pendingChargesSchema,
  type commerceQuerySchema,
} from '@el-flaco/contracts';
import type { z } from 'zod';
import {
  InventoryRepository,
  inventoryMissing,
  type InventoryActor,
} from '../inventory/repository.js';
export type CommercialActor = { id: string; role: 'cashier' | 'administrator' | 'owner' };
export type CommerceQuery = z.infer<typeof commerceQuerySchema>;
const iso = (v: Date | null) => v?.toISOString() ?? null;

export async function getSale(c: PoolClient, actor: CommercialActor, id: string) {
  const row = (
    await c.query(
      `SELECT s.*,s.total::text,p.method,p.received::text,p.change::text,p.reference,
    v.reason AS void_reason,v.created_at AS void_at,u.name AS void_actor
    FROM commerce_sale s JOIN commerce_payment p ON p.sale_id=s.id LEFT JOIN commerce_void v ON v.sale_id=s.id LEFT JOIN auth_user u ON u.id=v.actor_id
    WHERE s.id=$1 AND ($2='administrator' OR ($2='cashier' AND s.cashier_id=$3) OR ($2='owner' AND s.owner_id=$3))`,
      [id, actor.role, actor.id],
    )
  ).rows[0];
  if (!row) throw inventoryMissing();
  return saleSchema.parse({
    ...row.snapshot,
    id: row.id,
    code: row.code,
    status: row.status,
    createdAt: iso(row.created_at),
    sessionId: row.session_id,
    ownerId: row.owner_id,
    total: row.total,
    method: row.method,
    received: row.received,
    change: row.change,
    reference: row.reference,
    inventoryOperationId: row.inventory_operation_id,
    void: row.void_at
      ? { reason: row.void_reason, actorName: row.void_actor, createdAt: iso(row.void_at) }
      : null,
  });
}
export async function getSession(c: PoolClient, id: string) {
  const row = (
    await c.query(
      `SELECT cs.*,u.name "cashierName",count(s.id)::int sales,
    COALESCE(sum(s.total) FILTER(WHERE s.status='paid' AND p.method='cash'),0)::numeric(14,2)::text cash,
    COALESCE(sum(s.total) FILTER(WHERE s.status='paid' AND p.method='card'),0)::numeric(14,2)::text card,
    COALESCE(sum(s.total) FILTER(WHERE s.status='paid' AND p.method='transfer'),0)::numeric(14,2)::text transfer,
    (cs.opening+COALESCE(sum(s.total) FILTER(WHERE s.status='paid' AND p.method='cash'),0))::text computed
    FROM commerce_session cs JOIN auth_user u ON u.id=cs.cashier_id LEFT JOIN commerce_sale s ON s.session_id=cs.id LEFT JOIN commerce_payment p ON p.sale_id=s.id
    WHERE cs.id=$1 GROUP BY cs.id,u.id`,
      [id],
    )
  ).rows[0];
  if (!row) throw inventoryMissing();
  return cashSessionSchema.parse({
    id: row.id,
    cashierId: row.cashier_id,
    cashierName: row.cashierName,
    openedAt: iso(row.opened_at),
    closedAt: iso(row.closed_at),
    version: row.version,
    opening: row.opening,
    counted: row.counted,
    expected: row.expected ?? row.computed,
    difference: row.difference,
    reason: row.reason,
    closeReason: row.close_reason,
    cash: row.cash,
    card: row.card,
    transfer: row.transfer,
    sales: row.sales,
  });
}
export class CommerceQueries {
  constructor(readonly repo: InventoryRepository) {}
  sessions(actor: InventoryActor, q: CommerceQuery) {
    return this.repo.transaction(actor, async (c) => {
      const where = `FROM commerce_session cs JOIN auth_user u ON u.id=cs.cashier_id WHERE ($1='administrator' OR cs.cashier_id=$2) AND ($3='' OR u.name ILIKE '%'||$3||'%')`;
      const args = [actor.role, actor.id, q.q];
      const total = (await c.query('SELECT count(*)::int n ' + where, args)).rows[0].n;
      const rows = (
        await c.query(
          'SELECT cs.id ' + where + ' ORDER BY cs.opened_at DESC,cs.id LIMIT 20 OFFSET $4',
          [...args, (q.page - 1) * 20],
        )
      ).rows;
      const items = [];
      for (const row of rows) items.push(await getSession(c, row.id));
      return cashSessionsSchema.parse({ items, total, page: q.page, pageSize: 20 });
    });
  }
  async sales(actor: CommercialActor, q: CommerceQuery) {
    const run = async (c: PoolClient) => {
      const where = `FROM commerce_sale s WHERE ($1='administrator' OR ($1='cashier' AND s.cashier_id=$2) OR ($1='owner' AND s.owner_id=$2)) AND ($3='' OR s.code ILIKE '%'||$3||'%' OR s.snapshot->>'appointmentCode' ILIKE '%'||$3||'%')`;
      const args = [actor.role, actor.id, q.q];
      const total = (await c.query('SELECT count(*)::int n ' + where, args)).rows[0].n;
      const ids = (
        await c.query(
          'SELECT s.id ' + where + ' ORDER BY s.created_at DESC,s.id LIMIT 20 OFFSET $4',
          [...args, (q.page - 1) * 20],
        )
      ).rows;
      const items = [];
      for (const row of ids) items.push(await getSale(c, actor, row.id));
      return salesSchema.parse({ items, total, page: q.page, pageSize: 20 });
    };
    if (actor.role !== 'owner')
      return this.repo.transaction({ id: actor.id, role: actor.role }, run);
    const c = await this.repo.pool.connect();
    try {
      return await run(c);
    } finally {
      c.release();
    }
  }
  async sale(actor: CommercialActor, id: string) {
    if (actor.role !== 'owner')
      return this.repo.transaction({ id: actor.id, role: actor.role }, (c) =>
        getSale(c, actor, id),
      );
    const c = await this.repo.pool.connect();
    try {
      return await getSale(c, actor, id);
    } finally {
      c.release();
    }
  }
  catalog(actor: InventoryActor, q: CommerceQuery) {
    return this.repo.transaction(actor, async (c) => {
      const sql = `SELECT 'service' kind,id,slug code,name,'servicio' unit,price::text FROM agenda_service WHERE active UNION ALL SELECT 'product',p.id,p.code,p.name,ap.unit,ap.sale_price::text FROM admin_catalog p JOIN admin_product ap ON ap.id=p.id WHERE p.active`;
      const filtered = `FROM (${sql}) catalogue WHERE ($1='' OR name ILIKE '%'||$1||'%' OR code ILIKE '%'||$1||'%')`;
      const total = (await c.query('SELECT count(*)::int n ' + filtered, [q.q])).rows[0].n;
      const items = (
        await c.query('SELECT * ' + filtered + ' ORDER BY kind,name,id LIMIT 20 OFFSET $2', [
          q.q,
          (q.page - 1) * 20,
        ])
      ).rows;
      return commercialCatalogSchema.parse({ items, total, page: q.page, pageSize: 20 });
    });
  }
  pending(actor: InventoryActor, q: CommerceQuery) {
    return this.repo.transaction(actor, async (c) => {
      const where = `FROM clinical_consultation cc JOIN agenda_appointment a ON a.id=cc.appointment_id JOIN owner_pet p ON p.id=cc.pet_id JOIN auth_user u ON u.id=a.owner_id WHERE cc.completed_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM commerce_sale s WHERE s.appointment_id=a.id AND s.status='paid') AND ($1='' OR a.code ILIKE '%'||$1||'%' OR p.name ILIKE '%'||$1||'%')`;
      const total = (await c.query('SELECT count(*)::int n ' + where, [q.q])).rows[0].n;
      const items = (
        await c.query(
          'SELECT a.code,p.name "petName",u.name "ownerName",cc.completed_at "completedAt" ' +
            where +
            ' ORDER BY cc.completed_at,a.id LIMIT 20 OFFSET $2',
          [q.q, (q.page - 1) * 20],
        )
      ).rows.map((r) => ({ ...r, completedAt: iso(r.completedAt) }));
      return pendingChargesSchema.parse({ items, total, page: q.page, pageSize: 20 });
    });
  }
}
