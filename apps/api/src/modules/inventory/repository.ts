import { createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
export type InventoryActor = { id: string; role: 'administrator' | 'veterinarian' | 'cashier' };
export class InventoryError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export const inventoryConflict = (message = 'El registro cambió. Actualiza antes de continuar.') =>
  new InventoryError(409, 'INVENTORY_CONFLICT', message);
export const inventoryMissing = () =>
  new InventoryError(404, 'NOT_FOUND', 'Este registro no está disponible para tu cuenta.');
export function inventoryRole(actor: InventoryActor, role: InventoryActor['role']) {
  if (actor.role !== role)
    throw new InventoryError(403, 'FORBIDDEN', 'Tu rol no permite esta operación.');
}
export class InventoryRepository {
  constructor(readonly pool: Pool) {}
  async transaction<T>(
    actor: InventoryActor,
    run: (c: PoolClient, today: string) => Promise<T>,
  ): Promise<T> {
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN');
      if (
        !(
          await c.query(
            'SELECT id FROM auth_user WHERE id=$1 AND role=$2 AND active AND "emailVerified" FOR SHARE',
            [actor.id, actor.role],
          )
        ).rowCount
      )
        throw new InventoryError(403, 'FORBIDDEN', 'Tu cuenta ya no tiene acceso.');
      // Same ordering as clinical/agenda; admin catalog writers also hold this lock.
      await c.query("SELECT pg_advisory_xact_lock(hashtext('el-flaco-agenda-v1'))");
      const today = (
        await c.query<{ today: string }>(
          "SELECT (clock_timestamp() AT TIME ZONE 'America/Managua')::date::text today",
        )
      ).rows[0]!.today;
      const result = await run(c, today);
      await c.query('COMMIT');
      return result;
    } catch (e) {
      await c.query('ROLLBACK');
      if (e && typeof e === 'object' && 'code' in e && (e.code === '23514' || e.code === '23505'))
        throw inventoryConflict(
          'El lote, la disponibilidad o el evento cambió. Actualiza antes de confirmar.',
        );
      throw e;
    } finally {
      c.release();
    }
  }
  async mutation<T>(
    actor: InventoryActor,
    key: string,
    operation: string,
    input: unknown,
    run: (c: PoolClient, today: string) => Promise<T>,
  ): Promise<T> {
    return this.transaction(actor, async (c, today) => {
      const hash = createHash('sha256').update(JSON.stringify({ operation, input })).digest('hex');
      const old = (
        await c.query<{ hash: string; result: T }>(
          'SELECT hash,result FROM inventory_request WHERE actor_id=$1 AND key=$2',
          [actor.id, key],
        )
      ).rows[0];
      if (old) {
        if (old.hash !== hash)
          throw inventoryConflict('La clave de reintento pertenece a otra operación.');
        return old.result;
      }
      const result = await run(c, today);
      await c.query('INSERT INTO inventory_request(actor_id,key,hash,result) VALUES($1,$2,$3,$4)', [
        actor.id,
        key,
        hash,
        JSON.stringify(result),
      ]);
      return result;
    });
  }
}
