import { quantityLabel, inventoryHome, operationLabels } from './inventory-model';
import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  quantityToMillis,
  inventoryReceiptSchema,
  inventoryAdjustmentSchema,
  inventoryLotStatusSchema,
  inventoryReversalSchema,
  type StockLot,
  type StockProduct,
  type InventoryOperation,
} from '@el-flaco/contracts';
import { inventoryService, type InventoryRole } from '../../services/inventory';
import { useResource } from '../owner/use-resource';
import { ResourceState, Pagination } from '../owner/OwnerComponents';
import { AdminForm, ReasonField, CatalogReference } from '../administration/AdminComponents';
import { formText } from '../administration/admin-model';
import { Button } from '../../components/ui/Button';
import { FormField, SelectField } from '../../components/ui/FormField';
import { EmptyState, Notice } from '../../components/ui/Feedback';
import {
  InventoryNav,
  InventoryFilters,
  StockProductReference,
  QuantityField,
} from './InventoryComponents';

function ReceiptForm({
  lot,
  product,
  close,
  saved,
}: {
  lot?: StockLot;
  product?: StockProduct;
  close: () => void;
  saved: () => void;
}) {
  const [selected, setSelected] = useState<StockProduct | null>(product ?? null);
  return (
    <AdminForm
      title={lot ? 'Reponer lote' : 'Registrar reposición'}
      close={close}
      submitLabel="Confirmar reposición"
      save={async (data, key) => {
        await inventoryService.receipt(
          inventoryReceiptSchema.parse({
            productId: lot?.productId ?? selected?.id ?? formText(data, 'productId'),
            lotCode: formText(data, 'lotCode'),
            expiresOn: formText(data, 'expiresOn') || null,
            lotVersion: lot?.version ?? null,
            quantity: formText(data, 'quantity'),
            supplierId: formText(data, 'supplierId') || null,
            purchasePrice: formText(data, 'purchasePrice') || null,
            reference: formText(data, 'reference'),
            reason: formText(data, 'reason'),
          }),
          key,
        );
        saved();
      }}
    >
      {lot || product ? (
        <p>
          <strong>{lot?.productName ?? product?.name}</strong> · Unidad base:{' '}
          {lot?.unit ?? product?.unit}
        </p>
      ) : (
        <StockProductReference role="administrator" onSelect={setSelected} />
      )}
      <FormField
        label="Código de lote o referencia interna"
        name="lotCode"
        required
        maxLength={120}
        defaultValue={lot?.code}
        readOnly={!!lot}
        hint="El código identifica este lote del producto. Para reponer uno existente, ábrelo desde Lotes."
      />
      <FormField
        label="Fecha de vencimiento"
        name="expiresOn"
        type="date"
        min="1000-01-01"
        max="9998-12-31"
        required={!!selected?.perishable}
        defaultValue={lot?.expiresOn ?? ''}
        readOnly={!!lot}
        hint="Perecederos: obligatoria. El lote es apto hasta finalizar esta fecha en America/Managua; una fecha pasada se registra como vencida."
      />
      <QuantityField />
      <CatalogReference kind="suppliers" name="supplierId" label="Proveedor" value="" />
      <FormField
        label="Precio de compra por unidad base (C$)"
        name="purchasePrice"
        inputMode="decimal"
        maxLength={12}
        hint="Opcional. Se conserva en esta entrada, sin modificar automáticamente el precio del catálogo."
      />
      <FormField
        label="Referencia de entrada"
        name="reference"
        maxLength={200}
        hint="Opcional: referencia interna del documento o entrega."
      />
      <ReasonField />
    </AdminForm>
  );
}
export function InventoryProductsPage({ role }: { role: InventoryRole }) {
  const [params, setParams] = useSearchParams(),
    query = params.toString();
  const r = useResource(
    useCallback(
      (signal: AbortSignal) => inventoryService.products(role, query, signal),
      [role, query],
    ),
  );
  const [receipt, setReceipt] = useState<StockProduct | 'new' | null>(null),
    [message, setMessage] = useState('');
  const home = inventoryHome(role);
  return (
    <>
      <p className="eyebrow">Farmacia e inventario</p>
      <div className="admin-heading">
        <h1>Existencias y alertas</h1>
        {role === 'administrator' ? (
          <Button onClick={() => setReceipt('new')}>Registrar reposición</Button>
        ) : null}
      </div>
      <p>
        La existencia física incluye lotes bloqueados o vencidos. La cantidad apta corresponde a
        productos activos y lotes utilizables; las solicitudes pendientes no reservan existencias.
      </p>
      <InventoryNav role={role} />
      {message ? <Notice tone="success">{message}</Notice> : null}
      <InventoryFilters states statuses={role === 'administrator'} reload={r.reload} />
      <ResourceState {...r}>
        {r.data ? (
          <>
            <p className="field-hint">
              Fecha local de inventario: {r.data.today} · America/Managua. Alertas según los
              umbrales configurados de cada producto.
            </p>
            {r.data.items.length ? (
              <div
                className="admin-table-wrap"
                role="region"
                aria-label="Existencias por producto"
                tabIndex={0}
              >
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th>Física / apta</th>
                      <th>Alertas y umbrales</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.data.items.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <strong>{p.name}</strong>
                          <p>
                            {p.code} · {p.unit}
                          </p>
                          <small>
                            {p.demonstration ? 'Demostración' : 'Registro operativo'} ·{' '}
                            {p.active ? 'Activo' : 'Inactivo'}
                          </small>
                        </td>
                        <td>
                          <p>Física: {quantityLabel(p.physical)}</p>
                          <p>
                            <strong>Apta: {quantityLabel(p.available)}</strong>
                          </p>
                          <small>
                            Vencida: {quantityLabel(p.expired)} · Bloqueada:{' '}
                            {quantityLabel(p.blocked)}
                          </small>
                        </td>
                        <td>
                          <div className="inventory-badges">
                            {p.out ? (
                              <span className="inventory-badge">Sin existencias aptas</span>
                            ) : null}
                            {p.low ? (
                              <span className="inventory-badge">En el mínimo o por debajo</span>
                            ) : null}
                            {p.expiring ? (
                              <span className="inventory-badge">Próximo vencimiento</span>
                            ) : null}
                            {quantityToMillis(p.expired) > 0n ? (
                              <span className="inventory-badge">Lotes vencidos</span>
                            ) : null}
                          </div>
                          <p>Mínimo: {p.minimumStock ?? 'Sin configurar'}</p>
                          <small>
                            Aviso:{' '}
                            {p.expiryWarningDays === null
                              ? 'Sin configurar'
                              : p.expiryWarningDays + ' días'}
                          </small>
                        </td>
                        <td>
                          <div className="inventory-actions">
                            <Link to={home + '/lotes?productId=' + p.id}>
                              Ver lotes ({p.lotCount})
                            </Link>
                            {role === 'administrator' && p.active ? (
                              <Button variant="secondary" onClick={() => setReceipt(p)}>
                                Reponer producto
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="Sin productos para estos filtros">
                {role === 'administrator' ? (
                  <Link to="/administracion/catalogos/products">
                    Gestionar el catálogo de productos
                  </Link>
                ) : (
                  'Consulta con administración para habilitar el catálogo.'
                )}
              </EmptyState>
            )}
            <Pagination
              page={r.data.page}
              total={r.data.total}
              pageSize={20}
              onPage={(p) => {
                const next = new URLSearchParams(params);
                next.set('page', String(p));
                setParams(next);
              }}
            />
          </>
        ) : null}
      </ResourceState>
      {receipt ? (
        <ReceiptForm
          product={receipt === 'new' ? undefined : receipt}
          close={() => setReceipt(null)}
          saved={() => {
            setReceipt(null);
            setMessage('Reposición registrada.');
            r.reload();
          }}
        />
      ) : null}
    </>
  );
}
export function InventoryLotsPage({ role }: { role: InventoryRole }) {
  const [params, setParams] = useSearchParams(),
    query = params.toString();
  const r = useResource(
    useCallback((signal: AbortSignal) => inventoryService.lots(role, query, signal), [role, query]),
  );
  const [action, setAction] = useState<{
      kind: 'receipt' | 'adjust' | 'status';
      lot: StockLot;
    } | null>(null),
    [message, setMessage] = useState('');
  const saved = () => {
    setAction(null);
    setMessage('Cambio de inventario registrado.');
    r.reload();
  };
  return (
    <>
      <p className="eyebrow">Trazabilidad de existencias</p>
      <h1>Lotes</h1>
      <p>
        FEFO prioriza el vencimiento más próximo; lotes sin vencimiento van al final. Bloquear un
        lote conserva su existencia física y evita su consumo.
      </p>
      <InventoryNav role={role} />
      {params.has('productId') ? (
        <p>
          <Link to={inventoryHome(role) + '/lotes'}>Mostrar lotes de todos los productos</Link>
        </p>
      ) : null}
      {message ? <Notice tone="success">{message}</Notice> : null}
      <InventoryFilters reload={r.reload} />
      <ResourceState {...r}>
        {r.data ? (
          <>
            {r.data.items.length ? (
              <ol className="inventory-records">
                {r.data.items.map((l) => (
                  <li key={l.id}>
                    <h2>{l.productName}</h2>
                    <p>
                      <strong>Lote {l.code}</strong> · {l.unit}
                    </p>
                    <dl className="inventory-totals">
                      <div>
                        <dt>Existencia física</dt>
                        <dd>
                          {quantityLabel(l.quantity)} {l.unit}
                        </dd>
                      </div>
                      <div>
                        <dt>Vencimiento</dt>
                        <dd>{l.expiresOn ?? 'No aplica'}</dd>
                      </div>
                    </dl>
                    <div className="inventory-badges">
                      {!l.productActive ? (
                        <span className="inventory-badge">Producto inactivo</span>
                      ) : null}
                      {l.blocked ? <span className="inventory-badge">Bloqueado</span> : null}
                      {l.expired ? <span className="inventory-badge">Vencido</span> : null}
                      {l.expiring ? (
                        <span className="inventory-badge">Próximo a vencer</span>
                      ) : null}
                    </div>
                    {role === 'administrator' ? (
                      <div className="inventory-actions">
                        <Button
                          variant="secondary"
                          onClick={() => setAction({ kind: 'receipt', lot: l })}
                        >
                          Reponer lote
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => setAction({ kind: 'adjust', lot: l })}
                        >
                          Registrar ajuste
                        </Button>
                        <Button
                          variant="quiet"
                          onClick={() => setAction({ kind: 'status', lot: l })}
                        >
                          {l.blocked ? 'Habilitar lote' : 'Bloquear lote'}
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState title="Sin lotes registrados">
                Las reposiciones crearán lotes trazables. No se precargan existencias.
              </EmptyState>
            )}
            <Pagination
              page={r.data.page}
              total={r.data.total}
              pageSize={20}
              onPage={(p) => {
                const next = new URLSearchParams(params);
                next.set('page', String(p));
                setParams(next);
              }}
            />
          </>
        ) : null}
      </ResourceState>
      {action?.kind === 'receipt' ? (
        <ReceiptForm lot={action.lot} close={() => setAction(null)} saved={saved} />
      ) : null}
      {action?.kind === 'adjust' ? (
        <AdminForm
          title="Registrar ajuste de lote"
          close={() => setAction(null)}
          submitLabel="Confirmar ajuste"
          save={async (data, key) => {
            await inventoryService.adjust(
              action.lot.id,
              inventoryAdjustmentSchema.parse({
                version: action.lot.version,
                direction: formText(data, 'direction'),
                quantity: formText(data, 'quantity'),
                cause: formText(data, 'cause'),
                reason: formText(data, 'reason'),
              }),
              key,
            );
            saved();
          }}
        >
          <p>
            {action.lot.productName} · {action.lot.code} · {action.lot.unit}. Existencia física:{' '}
            {quantityLabel(action.lot.quantity)}.
          </p>
          <SelectField label="Motivo del ajuste" name="cause" defaultValue="count_correction">
            <option value="count_correction">Corrección de conteo físico</option>
            <option value="loss">Pérdida</option>
            <option value="damage">Daño</option>
            <option value="expired">Baja por vencimiento</option>
          </SelectField>
          <SelectField label="Dirección" name="direction" defaultValue="out">
            <option value="out">Salida</option>
            <option value="in">Entrada por corrección de conteo</option>
          </SelectField>
          <QuantityField />
          <ReasonField />
        </AdminForm>
      ) : null}
      {action?.kind === 'status' ? (
        <AdminForm
          title={action.lot.blocked ? 'Habilitar lote' : 'Bloquear lote'}
          close={() => setAction(null)}
          submitLabel="Confirmar estado del lote"
          save={async (data, key) => {
            await inventoryService.lotStatus(
              action.lot.id,
              inventoryLotStatusSchema.parse({
                version: action.lot.version,
                blocked: !action.lot.blocked,
                reason: formText(data, 'reason'),
              }),
              key,
            );
            saved();
          }}
        >
          <p>
            {action.lot.productName} · {action.lot.code}. El cambio conserva la existencia física.
            Un lote vencido seguirá sin estar apto aunque se habilite.
          </p>
          <ReasonField />
        </AdminForm>
      ) : null}
    </>
  );
}
export function InventoryOperationsPage() {
  const [params, setParams] = useSearchParams(),
    query = params.toString();
  const r = useResource(
    useCallback((signal: AbortSignal) => inventoryService.operations(query, signal), [query]),
  );
  const [reverse, setReverse] = useState<InventoryOperation | null>(null),
    [message, setMessage] = useState('');
  return (
    <>
      <p className="eyebrow">Historia de inventario</p>
      <h1>Movimientos</h1>
      <p>
        Entradas y salidas efectivas, con responsable y motivo. Las reversiones crean el movimiento
        contrario y conservan el original; no modifican recetas ni cobros.
      </p>
      <InventoryNav role="administrator" />
      {message ? <Notice tone="success">{message}</Notice> : null}
      <InventoryFilters reload={r.reload} />
      <ResourceState {...r}>
        {r.data ? (
          <>
            {r.data.items.length ? (
              <ol className="inventory-records">
                {r.data.items.map((o) => (
                  <li key={o.id}>
                    <h2>{operationLabels[o.kind]}</h2>
                    <p>{o.reason}</p>
                    <p className="inventory-record-meta">
                      {o.actorName} ·{' '}
                      {new Intl.DateTimeFormat('es-NI', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                        timeZone: 'America/Managua',
                      }).format(new Date(o.createdAt))}
                    </p>
                    {typeof o.details.reference === 'string' && o.details.reference ? (
                      <p>Referencia: {o.details.reference}</p>
                    ) : null}
                    {typeof o.details.supplierName === 'string' ? (
                      <p>Proveedor: {o.details.supplierName}</p>
                    ) : null}
                    {typeof o.details.purchasePrice === 'string' ? (
                      <p>Compra por unidad base: C$ {o.details.purchasePrice}</p>
                    ) : null}
                    {o.kind === 'lot_status' ? (
                      <p>
                        Lote {String(o.details.lotCode ?? '')} ·{' '}
                        {o.details.blocked ? 'Bloqueado' : 'Habilitado'}
                      </p>
                    ) : null}
                    <ul>
                      {o.lines.map((l) => (
                        <li key={l.lotId}>
                          <strong>
                            {l.delta.startsWith('-') ? '−' : '+'}
                            {quantityLabel(l.delta.replace(/^-/, ''))} {l.unit}
                          </strong>{' '}
                          · {l.productName} · Lote {l.lotCode}
                          {l.expiresOn ? ' · Vence ' + l.expiresOn : ''}
                        </li>
                      ))}
                    </ul>
                    {o.reversedById ? (
                      <p>Revertido mediante un movimiento posterior. Original conservado.</p>
                    ) : null}
                    {o.reversesId ? <p>Reversión ligada al registro original.</p> : null}
                    {!o.reversedById &&
                    o.kind !== 'sale' &&
                    o.kind !== 'reversal' &&
                    o.kind !== 'lot_status' ? (
                      <Button variant="secondary" onClick={() => setReverse(o)}>
                        Revertir movimiento
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState title="Sin movimientos">
                Las operaciones confirmadas aparecerán aquí.
              </EmptyState>
            )}
            <Pagination
              page={r.data.page}
              total={r.data.total}
              pageSize={20}
              onPage={(p) => {
                const next = new URLSearchParams(params);
                next.set('page', String(p));
                setParams(next);
              }}
            />
          </>
        ) : null}
      </ResourceState>
      {reverse ? (
        <AdminForm
          title="Revertir movimiento"
          close={() => setReverse(null)}
          submitLabel="Confirmar reversión"
          save={async (data, key) => {
            await inventoryService.reverse(
              reverse.id,
              inventoryReversalSchema.parse({ reason: formText(data, 'reason') }),
              key,
            );
            setReverse(null);
            setMessage('Reversión registrada; el original se conserva.');
            r.reload();
          }}
        >
          <p>
            {operationLabels[reverse.kind]} · {reverse.reason}. Se aplicará el movimiento contrario
            en los mismos lotes. Requiere saldo suficiente y no cambia vencimientos.
          </p>
          <ReasonField />
        </AdminForm>
      ) : null}
    </>
  );
}
