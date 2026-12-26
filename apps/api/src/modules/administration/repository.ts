import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { catalogInputSchema, type CatalogKind, type CatalogRecord } from '@el-flaco/contracts';

export class AdminError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export const conflict = (message = 'El registro cambió. Actualiza antes de guardar.') =>
  new AdminError(409, 'ADMIN_CONFLICT', message);
export const missing = () => new AdminError(404, 'NOT_FOUND', 'El registro no está disponible.');
export const tableFor = (kind: CatalogKind) =>
  kind === 'services'
    ? 'agenda_service'
    : kind === 'diagnoses'
      ? 'clinical_diagnosis_catalog'
      : 'admin_catalog';
export class AdminRepository {
  constructor(readonly pool: Pool) {}
  async read<T>(actor: string, run: (c: PoolClient) => Promise<T>, snapshot = false) {
    const c = await this.pool.connect();
    try {
      await c.query(snapshot ? 'BEGIN ISOLATION LEVEL REPEATABLE READ' : 'BEGIN');
      if (snapshot) await c.query("SET LOCAL statement_timeout='8s'");
      if (
        !(
          await c.query(
            'SELECT id FROM auth_user WHERE id=$1 AND role=\'administrator\' AND active AND "emailVerified" FOR SHARE',
            [actor],
          )
        ).rowCount
      )
        throw new AdminError(403, 'FORBIDDEN', 'Tu cuenta ya no tiene acceso administrativo.');
      const result = await run(c);
      await c.query('COMMIT');
      return result;
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }
  async mutation<T>(
    actor: string,
    key: string,
    operation: string,
    input: unknown,
    targets: string[],
    run: (c: PoolClient) => Promise<T>,
  ) {
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN');
      await c.query("SELECT pg_advisory_xact_lock(hashtext('el-flaco-admin-v1'))");
      // Account IDs stay immutable. NO KEY UPDATE blocks competing actor checks
      // but remains compatible with foreign-key checks in clinical notifications.
      await c.query(
        'SELECT id FROM auth_user WHERE id=ANY($1::uuid[]) ORDER BY id FOR NO KEY UPDATE',
        [[actor, ...targets]],
      );
      if (
        !(
          await c.query(
            'SELECT id FROM auth_user WHERE id=$1 AND role=\'administrator\' AND active AND "emailVerified"',
            [actor],
          )
        ).rowCount
      )
        throw new AdminError(403, 'FORBIDDEN', 'Tu cuenta ya no tiene acceso administrativo.');
      await c.query("SELECT pg_advisory_xact_lock(hashtext('el-flaco-agenda-v1'))");
      const hash = createHash('sha256').update(JSON.stringify({ operation, input })).digest('hex');
      const old = (
        await c.query<{ request_hash: string; result: T }>(
          'SELECT request_hash,result FROM admin_request WHERE actor_id=$1 AND request_key=$2',
          [actor, key],
        )
      ).rows[0];
      if (old && old.request_hash !== hash)
        throw conflict('Esta clave de reintento pertenece a otra operación.');
      const result = old ? old.result : await run(c);
      if (!old)
        await c.query(
          'INSERT INTO admin_request(actor_id,request_key,request_hash,result) VALUES($1,$2,$3,$4)',
          [actor, key, hash, JSON.stringify(result)],
        );
      await c.query('COMMIT');
      return result;
    } catch (e) {
      await c.query('ROLLBACK');
      if (e && typeof e === 'object' && 'code' in e && e.code === '23505')
        throw conflict('El código o correo ya está registrado.');
      throw e;
    } finally {
      c.release();
    }
  }
  async audit(
    c: PoolClient,
    actor: string,
    entity: string,
    id: string,
    reason: string,
    before: unknown,
    after: unknown,
    action = 'update',
  ) {
    await c.query(
      'INSERT INTO admin_audit(id,actor_id,action,entity,entity_id,reason,before_data,after_data) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
      [
        randomUUID(),
        actor,
        action,
        entity,
        id,
        reason,
        JSON.stringify(before),
        JSON.stringify(after),
      ],
    );
  }
  async catalog(c: PoolClient, kind: CatalogKind, id: string): Promise<CatalogRecord> {
    const table = tableFor(kind);
    const row = (
      await c.query(
        `SELECT * FROM ${table} WHERE id=$1${table === 'admin_catalog' ? ' AND kind=$2' : ''}`,
        table === 'admin_catalog' ? [id, kind] : [id],
      )
    ).rows[0];
    if (!row) throw missing();
    let details: Record<string, unknown> = row.data ?? {};
    if (kind === 'products') {
      const p = (
        await c.query(
          'SELECT category_id "categoryId",supplier_id "supplierId",unit,purchase_price "purchasePrice",sale_price "salePrice",minimum_stock "minimumStock",expiry_warning_days "expiryWarningDays",perishable FROM admin_product WHERE id=$1',
          [id],
        )
      ).rows[0];
      details = p;
    }
    return {
      id,
      version: row.version,
      value: catalogInputSchema.parse({
        ...details,
        kind,
        code: kind === 'services' ? row.slug : row.code,
        name: row.name,
        active: row.active,
        demonstration: row.demonstration,
        ...(kind === 'services' ? { price: row.price } : {}),
      }),
    };
  }
  async hasLive(c: PoolClient, column: 'veterinarian_id' | 'owner_id' | 'service_id', id: string) {
    return !!(
      await c.query(
        `SELECT id FROM agenda_appointment WHERE ${column}=$1 AND status IN ('pending','confirmed','rescheduling_pending','in_consultation') LIMIT 1`,
        [id],
      )
    ).rowCount;
  }
  async noHistory(c: PoolClient, id: string) {
    const found = await c.query(
      'SELECT id FROM owner_pet WHERE owner_id=$1 UNION ALL SELECT id FROM agenda_appointment WHERE owner_id=$1 OR veterinarian_id=$1 UNION ALL SELECT id FROM clinical_consultation WHERE veterinarian_id=$1 UNION ALL SELECT id FROM commerce_session WHERE cashier_id=$1 UNION ALL SELECT id FROM commerce_sale WHERE owner_id=$1 OR cashier_id=$1 UNION ALL SELECT id FROM feedback_case WHERE owner_id=$1 OR veterinarian_id=$1 UNION ALL SELECT id FROM feedback_event WHERE actor_id=$1 LIMIT 1',
      [id],
    );
    if (found.rowCount)
      throw conflict('La cuenta conserva mascotas o atenciones. Su rol no puede cambiar.');
  }
}
