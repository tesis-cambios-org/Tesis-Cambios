import { randomUUID, createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { z } from 'zod';
import {
  cartSchema,
  commerceQuoteSchema,
  nioToCents,
  centsToNio,
  lineAmountCents,
  quantityToMillis,
  millisToQuantity,
  nioAmountSchema,
  type CommerceCart,
  type CommerceQuote,
  type cashOpenSchema,
  type cashCloseSchema,
  type checkoutSchema,
} from '@el-flaco/contracts';
import {
  InventoryRepository,
  inventoryConflict,
  inventoryMissing,
  inventoryRole,
  type InventoryActor,
} from '../inventory/repository.js';
import { lotBalances } from '../inventory/queries.js';
import { getSale, getSession } from './queries.js';
const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
type CommercialLine = CommerceQuote['lines'][number];
async function catalogueLine(
  c: PoolClient,
  kind: 'service' | 'product',
  id: string,
  quantity: string,
  prescriptionIndex: number | null,
): Promise<CommercialLine> {
  const row = (
    await c.query(
      kind === 'service'
        ? `SELECT id,slug code,name,active,version,price::text,'servicio' unit FROM agenda_service WHERE id=$1`
        : `SELECT p.id,p.code,p.name,p.active,p.version,ap.sale_price::text price,ap.unit FROM admin_catalog p JOIN admin_product ap ON ap.id=p.id WHERE p.id=$1`,
      [id],
    )
  ).rows[0];
  if (!row || !row.active) throw inventoryConflict('Selecciona productos y servicios activos.');
  if (row.price === null)
    throw inventoryConflict('Configura el precio del catálogo antes de cobrar: ' + row.name);
  const qty = quantityToMillis(quantity);
  if (kind === 'service' && qty % 1000n !== 0n)
    throw inventoryConflict('Los servicios requieren cantidades enteras.');
  const amount = centsToNio(lineAmountCents(nioToCents(row.price), qty));
  if (!nioAmountSchema.safeParse(amount).success)
    throw inventoryConflict('El importe supera el límite por venta de C$ 99999999.99.');
  return {
    kind,
    id,
    code: row.code,
    name: row.name,
    unit: row.unit,
    quantity,
    price: row.price,
    amount,
    catalogVersion: row.version,
    prescriptionIndex,
  };
}
export async function buildQuote(c: PoolClient, input: CommerceCart): Promise<CommerceQuote> {
  const cart = cartSchema.parse(input);
  const quote: Omit<CommerceQuote, 'hash'> = {
    appointmentId: null,
    appointmentCode: null,
    consultationVersion: null,
    ownerId: null,
    ownerName: null,
    petName: null,
    veterinarianName: null,
    lines: [],
    total: '0.00',
    request: null,
  };
  if (cart.appointmentCode) {
    const row = (
      await c.query(
        `SELECT a.id,a.code,a.owner_id,a.service_id,p.name pet,u.name owner,v.name vet,cc.id consultation,cc.version,cc.content->'procedures' procedures FROM agenda_appointment a JOIN clinical_consultation cc ON cc.appointment_id=a.id JOIN owner_pet p ON p.id=cc.pet_id JOIN auth_user u ON u.id=a.owner_id JOIN auth_user v ON v.id=cc.veterinarian_id WHERE a.code=$1 AND cc.completed_at IS NOT NULL`,
        [cart.appointmentCode],
      )
    ).rows[0];
    if (!row) throw inventoryConflict('No existe una consulta finalizada con ese código.');
    if (
      (
        await c.query("SELECT id FROM commerce_sale WHERE appointment_id=$1 AND status='paid'", [
          row.id,
        ])
      ).rowCount
    )
      throw inventoryConflict('Esta atención ya está cobrada. Consulta su comprobante.');
    Object.assign(quote, {
      appointmentId: row.id,
      appointmentCode: row.code,
      consultationVersion: row.version,
      ownerId: row.owner_id,
      ownerName: row.owner,
      petName: row.pet,
      veterinarianName: row.vet,
    });
    const services = new Map<string, bigint>([[row.service_id, 1000n]]);
    for (const p of row.procedures as { serviceId: string; quantity: number }[])
      services.set(p.serviceId, (services.get(p.serviceId) ?? 0n) + BigInt(p.quantity) * 1000n);
    for (const [id, qty] of services)
      quote.lines.push(await catalogueLine(c, 'service', id, millisToQuantity(qty), null));
    const request = (
      await c.query(
        'SELECT id,version,prescription FROM clinical_pharmacy_request WHERE consultation_id=$1 ORDER BY version DESC,created_at DESC,id DESC LIMIT 1',
        [row.consultation],
      )
    ).rows[0];
    if (request)
      quote.request = {
        id: request.id,
        version: request.version,
        prescription: request.prescription.map(
          (p: { medication: string; quantity: number; unit: string }) => ({
            medication: p.medication,
            quantity: p.quantity,
            unit: p.unit,
          }),
        ),
      };
  }
  for (const item of cart.lines) {
    if (cart.appointmentCode && item.kind === 'service')
      throw inventoryConflict('Los servicios de una atención proceden de su consulta finalizada.');
    if (
      item.prescriptionIndex !== null &&
      (!quote.request ||
        item.kind !== 'product' ||
        item.prescriptionIndex >= quote.request.prescription.length)
    )
      throw inventoryConflict('Selecciona una línea válida de la receta original.');
    quote.lines.push(
      await catalogueLine(c, item.kind, item.id, item.quantity, item.prescriptionIndex),
    );
  }
  if (!quote.lines.length) throw inventoryConflict('Añade al menos un producto o servicio.');
  if (cart.dispatch) {
    if (
      !quote.request ||
      quote.request.id !== cart.dispatch.requestId ||
      quote.request.version !== cart.dispatch.version
    )
      throw inventoryConflict('La solicitud de farmacia cambió. Recupera la atención.');
    const mapped = quote.lines.filter((l) => l.prescriptionIndex !== null);
    if (
      (cart.dispatch.outcome === 'none' && mapped.length > 0) ||
      (cart.dispatch.outcome !== 'none' && mapped.length === 0)
    )
      throw inventoryConflict(
        'El despacho debe coincidir con los productos vinculados a la receta.',
      );
    if (
      cart.dispatch.outcome === 'total' &&
      quote.request.prescription.some((_, i) => !mapped.some((l) => l.prescriptionIndex === i))
    )
      throw inventoryConflict(
        'Para despacho total identifica un producto para cada línea recetada; sin conversiones automáticas.',
      );
  }
  const total = centsToNio(quote.lines.reduce((sum, l) => sum + nioToCents(l.amount), 0n));
  if (!nioAmountSchema.safeParse(total).success)
    throw inventoryConflict('El importe supera el límite por venta de C$ 99999999.99.');
  quote.total = total;
  return commerceQuoteSchema.parse({ ...quote, hash: hash({ quote, dispatch: cart.dispatch }) });
}
export class CommerceUseCases {
  constructor(readonly repo: InventoryRepository) {}
  quote(actor: InventoryActor, cart: CommerceCart) {
    inventoryRole(actor, 'cashier');
    return this.repo.transaction(actor, (c) => buildQuote(c, cart));
  }
  open(actor: InventoryActor, key: string, input: z.infer<typeof cashOpenSchema>) {
    inventoryRole(actor, 'cashier');
    return this.repo.mutation(actor, key, 'commerce:open', input, async (c) => {
      if (
        (
          await c.query(
            'SELECT id FROM commerce_session WHERE cashier_id=$1 AND closed_at IS NULL',
            [actor.id],
          )
        ).rowCount
      )
        throw inventoryConflict('Ya tienes una caja abierta.');
      const id = randomUUID();
      await c.query(
        'INSERT INTO commerce_session(id,cashier_id,opening,reason) VALUES($1,$2,$3,$4)',
        [id, actor.id, input.opening, input.reason],
      );
      return getSession(c, id);
    });
  }
  close(actor: InventoryActor, key: string, id: string, input: z.infer<typeof cashCloseSchema>) {
    inventoryRole(actor, 'cashier');
    return this.repo.mutation(actor, key, 'commerce:close:' + id, input, async (c) => {
      const session = await getSession(c, id);
      if (session.cashierId !== actor.id) throw inventoryMissing();
      if (session.closedAt || session.version !== input.version)
        throw inventoryConflict('Esta caja ya está cerrada o cambió.');
      if (nioToCents(session.expected) !== nioToCents(input.expected))
        throw inventoryConflict('El efectivo esperado cambió. Revisa la caja antes de cerrar.');
      const difference = nioToCents(input.counted) - nioToCents(session.expected);
      if (difference !== 0n && !input.reason)
        throw inventoryConflict('Indica el motivo de la diferencia de efectivo.');
      await c.query(
        'UPDATE commerce_session SET closed_at=clock_timestamp(),counted=$2,expected=$3,difference=$4,close_reason=$5,version=version+1 WHERE id=$1',
        [id, input.counted, session.expected, centsToNio(difference), input.reason],
      );
      return getSession(c, id);
    });
  }
  checkout(actor: InventoryActor, key: string, input: z.infer<typeof checkoutSchema>) {
    inventoryRole(actor, 'cashier');
    return this.repo.mutation(actor, key, 'commerce:checkout', input, async (c, today) => {
      const old = (
        await c.query('SELECT id,cashier_id,input_hash FROM commerce_sale WHERE intent_id=$1', [
          input.intentId,
        ])
      ).rows[0];
      if (old) {
        if (old.cashier_id !== actor.id || old.input_hash !== hash(input))
          throw inventoryConflict('Este intento ya pertenece a otra venta.');
        return getSale(c, { id: actor.id, role: 'cashier' }, old.id);
      }
      const session = await getSession(c, input.sessionId);
      if (session.cashierId !== actor.id) throw inventoryMissing();
      if (session.closedAt || session.version !== input.sessionVersion)
        throw inventoryConflict('Abre tu caja antes de cobrar.');
      const quote = await buildQuote(c, input.cart);
      if (quote.request && !input.cart.dispatch)
        throw inventoryConflict(
          'Indica si el despacho de la receta es total, parcial o no realizado.',
        );
      if (quote.hash !== input.quoteHash)
        throw inventoryConflict(
          'El precio, la atención o el catálogo cambió. Calcula y revisa el total otra vez.',
        );
      const received = nioToCents(input.received),
        total = nioToCents(quote.total);
      if (received < total) throw inventoryConflict('El pago es insuficiente.');
      if (input.method === 'cash' && nioToCents(session.expected) + total > 9_999_999_999n)
        throw inventoryConflict(
          'El efectivo esperado supera C$ 99999999.99. Cierra y concilia esta caja antes de abrir otra.',
        );
      if (input.method !== 'cash' && (received !== total || !input.reference))
        throw inventoryConflict('Tarjeta y transferencia requieren importe exacto y referencia.');
      const saleId = randomUUID(),
        op = randomUUID(),
        code = 'VTA-' + saleId.toUpperCase();
      const cashier = (await c.query('SELECT name FROM auth_user WHERE id=$1', [actor.id])).rows[0]
        .name;
      await c.query(
        "INSERT INTO inventory_operation(id,actor_id,kind,reason,details) VALUES($1,$2,'sale',$3,$4)",
        [op, actor.id, 'Salida por venta ' + code, JSON.stringify({ saleId, code })],
      );
      const allocations: { lotId: string; qty: bigint }[] = [];
      for (const line of quote.lines.filter((l) => l.kind === 'product')) {
        let pending = quantityToMillis(line.quantity);
        const lots = (
          await c.query(
            `WITH lb AS (${lotBalances}) SELECT id,balance::text FROM lb WHERE product_id=$1 AND NOT blocked AND balance>0 AND (expires_on IS NULL OR expires_on >= $2::date) ORDER BY expires_on NULLS LAST,created_at,id`,
            [line.id, today],
          )
        ).rows;
        for (const lot of lots) {
          if (!pending) break;
          const available = quantityToMillis(lot.balance),
            qty = available < pending ? available : pending;
          allocations.push({ lotId: lot.id, qty });
          pending -= qty;
        }
        if (pending) throw inventoryConflict('Existencia apta insuficiente: ' + line.name);
      }
      for (const lotId of allocations.map((a) => a.lotId).sort())
        await c.query('SELECT id FROM inventory_lot WHERE id=$1 FOR UPDATE', [lotId]);
      for (const a of allocations)
        await c.query(
          `INSERT INTO inventory_movement(id,operation_id,lot_id,delta,product_code,product_name,unit) SELECT $1,$2,l.id,$4,p.code,p.name,l.unit FROM inventory_lot l JOIN admin_catalog p ON p.id=l.product_id WHERE l.id=$3`,
          [randomUUID(), op, a.lotId, millisToQuantity(-a.qty)],
        );
      const snapshot = {
        appointmentCode: quote.appointmentCode,
        ownerName: quote.ownerName,
        petName: quote.petName,
        veterinarianName: quote.veterinarianName,
        cashierName: cashier,
        consultationVersion: quote.consultationVersion,
        lines: quote.lines,
        dispatch: input.cart.dispatch,
        request: quote.request,
      };
      await c.query(
        'INSERT INTO commerce_sale(id,code,intent_id,input_hash,session_id,cashier_id,appointment_id,owner_id,snapshot,total,inventory_operation_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
        [
          saleId,
          code,
          input.intentId,
          hash(input),
          session.id,
          actor.id,
          quote.appointmentId,
          quote.ownerId,
          JSON.stringify(snapshot),
          quote.total,
          op,
        ],
      );
      for (const [i, l] of quote.lines.entries())
        await c.query(
          'INSERT INTO commerce_line(sale_id,position,kind,product_id,service_id,quantity,price,amount) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
          [
            saleId,
            i,
            l.kind,
            l.kind === 'product' ? l.id : null,
            l.kind === 'service' ? l.id : null,
            l.quantity,
            l.price,
            l.amount,
          ],
        );
      await c.query(
        'INSERT INTO commerce_payment(sale_id,method,received,change,reference) VALUES($1,$2,$3,$4,$5)',
        [saleId, input.method, input.received, centsToNio(received - total), input.reference],
      );
      if (input.cart.dispatch)
        await c.query(
          'INSERT INTO commerce_dispatch(request_id,sale_id,outcome,reason) VALUES($1,$2,$3,$4)',
          [
            input.cart.dispatch.requestId,
            saleId,
            input.cart.dispatch.outcome,
            input.cart.dispatch.reason,
          ],
        );
      return getSale(c, { id: actor.id, role: 'cashier' }, saleId);
    });
  }
  void(actor: InventoryActor, key: string, id: string, reason: string) {
    inventoryRole(actor, 'administrator');
    return this.repo.mutation(actor, key, 'commerce:void:' + id, { reason }, async (c) => {
      const sale = await getSale(c, { id: actor.id, role: 'administrator' }, id);
      if (sale.status === 'void') throw inventoryConflict('Esta venta ya fue anulada.');
      const session = await getSession(c, sale.sessionId);
      if (session.closedAt)
        throw inventoryConflict(
          'La caja original está cerrada; esta fase no permite anular esa venta.',
        );
      await c.query('INSERT INTO commerce_void(sale_id,actor_id,reason) VALUES($1,$2,$3)', [
        id,
        actor.id,
        reason,
      ]);
      await c.query("UPDATE commerce_sale SET status='void' WHERE id=$1", [id]);
      return getSale(c, { id: actor.id, role: 'administrator' }, id);
    });
  }
}
