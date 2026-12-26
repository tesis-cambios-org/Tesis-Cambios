import { randomUUID } from 'node:crypto';
import type { CatalogInput, CatalogKind } from '@el-flaco/contracts';
import { AdminRepository, conflict, tableFor } from './repository.js';

export class AdminCatalog {
  constructor(readonly repo: AdminRepository) {}
  async list(actor: string, kind: CatalogKind, query: { q: string; page: number; status: string }) {
    return this.repo.read(actor, async (c) => {
      const table = tableFor(kind);
      const condition = `${table === 'admin_catalog' ? 'kind=$1' : '$1::text IS NOT NULL'} AND ($2='' OR position(lower($2) in lower(name))>0 OR position(lower($2) in lower(${kind === 'services' ? 'slug' : 'code'}))>0) AND ($3='all' OR active=($3='active'))`;
      const params = [kind, query.q, query.status];
      const total = Number(
        (await c.query(`SELECT count(*) FROM ${table} WHERE ${condition}`, params)).rows[0].count,
      );
      const ids = await c.query<{ id: string }>(
        `SELECT id FROM ${table} WHERE ${condition} ORDER BY name,id LIMIT 20 OFFSET $4`,
        [...params, (query.page - 1) * 20],
      );
      const items = [];
      for (const row of ids.rows) items.push(await this.repo.catalog(c, kind, row.id));
      return { items, total, page: query.page, pageSize: 20 };
    });
  }
  async save(
    actor: string,
    key: string,
    id: string | undefined,
    input: { version: number; reason: string; value: CatalogInput },
  ) {
    return this.repo.mutation(actor, key, `catalog:${id ?? 'create'}`, input, [], async (c) => {
      const v = input.value,
        kind = v.kind,
        table = tableFor(kind),
        recordId = id ?? randomUUID();
      const before = id ? await this.repo.catalog(c, kind, id) : null;
      if ((before?.version ?? 0) !== input.version) throw conflict();
      if (kind === 'services') {
        if (
          !v.active &&
          before?.value.active &&
          (await this.repo.hasLive(c, 'service_id', recordId))
        )
          throw conflict(
            'El servicio tiene atenciones vigentes. Resuélvelas antes de desactivarlo.',
          );
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.code))
          throw conflict('El código del servicio debe usar letras minúsculas, números y guiones.');
      }
      if (v.kind === 'products') {
        for (const [refKind, refId, oldId] of [
          [
            'categories',
            v.categoryId,
            before?.value.kind === 'products' ? before.value.categoryId : null,
          ],
          [
            'suppliers',
            v.supplierId,
            before?.value.kind === 'products' ? before.value.supplierId : null,
          ],
        ] as const) {
          if (!refId) continue;
          const ref = await this.repo.catalog(c, refKind, refId);
          if (!ref.value.active && refId !== oldId)
            throw conflict('Selecciona una categoría y proveedor activos.');
        }
        if (before?.value.kind === 'products' && v.unit !== before.value.unit) {
          throw conflict('La unidad base es inmutable. Crea otro producto para otra presentación.');
        }
        if (
          before?.value.kind === 'products' &&
          v.perishable !== before.value.perishable &&
          (await c.query('SELECT 1 FROM inventory_lot WHERE product_id=$1 LIMIT 1', [recordId]))
            .rowCount
        )
          throw conflict(
            'El producto ya tiene lotes. Conserva su clasificación de perecedero y crea otro producto si corresponde.',
          );
      }
      if (table === 'admin_catalog') {
        const data =
          v.kind === 'suppliers' ? { phone: v.phone, email: v.email, address: v.address } : {};
        if (before)
          await c.query(
            'UPDATE admin_catalog SET code=$2,name=$3,active=$4,demonstration=$5,data=$6,version=version+1 WHERE id=$1',
            [recordId, v.code, v.name, v.active, v.demonstration, JSON.stringify(data)],
          );
        else
          await c.query(
            'INSERT INTO admin_catalog(id,kind,code,name,active,demonstration,data) VALUES($1,$2,$3,$4,$5,$6,$7)',
            [recordId, kind, v.code, v.name, v.active, v.demonstration, JSON.stringify(data)],
          );
      } else {
        const code = kind === 'services' ? 'slug' : 'code';
        if (before)
          await c.query(
            `UPDATE ${table} SET ${code}=$2,name=$3,active=$4,demonstration=$5,version=version+1${v.kind === 'services' ? ',price=$6' : ''} WHERE id=$1`,
            [
              recordId,
              v.code,
              v.name,
              v.active,
              v.demonstration,
              ...(v.kind === 'services' ? [v.price] : []),
            ],
          );
        else
          await c.query(
            `INSERT INTO ${table}(id,${code},name,active,demonstration${v.kind === 'services' ? ',price' : ''}) VALUES($1,$2,$3,$4,$5${v.kind === 'services' ? ',$6' : ''})`,
            [
              recordId,
              v.code,
              v.name,
              v.active,
              v.demonstration,
              ...(v.kind === 'services' ? [v.price] : []),
            ],
          );
      }
      if (v.kind === 'products')
        await c.query(
          `INSERT INTO admin_product(id,category_id,supplier_id,unit,purchase_price,sale_price,minimum_stock,expiry_warning_days,perishable) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(id) DO UPDATE SET category_id=$2,supplier_id=$3,purchase_price=$5,sale_price=$6,minimum_stock=$7,expiry_warning_days=$8,perishable=$9`,
          [
            recordId,
            v.categoryId,
            v.supplierId,
            v.unit,
            v.purchasePrice,
            v.salePrice,
            v.minimumStock,
            v.expiryWarningDays,
            v.perishable,
          ],
        );
      const after = await this.repo.catalog(c, kind, recordId);
      await this.repo.audit(
        c,
        actor,
        kind,
        recordId,
        input.reason,
        before,
        after,
        before ? 'update' : 'create',
      );
      return after;
    });
  }
}
