import { useCallback, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import {
  cashOpenSchema,
  cashCloseSchema,
  voidSaleSchema,
  type CashSession,
  type Sale,
} from '@el-flaco/contracts';
import { commerceService, type CommerceRole } from '../../services/commerce';
import { useResource } from '../owner/use-resource';
import { ResourceState, Pagination } from '../owner/OwnerComponents';
import { InventoryFilters } from '../inventory/InventoryComponents';
import { AdminForm } from '../administration/AdminComponents';
import { formText } from '../administration/admin-model';
import { Button } from '../../components/ui/Button';
import { FormField } from '../../components/ui/FormField';
import { EmptyState, Notice } from '../../components/ui/Feedback';
import { commerceHome, amountLabel, paymentLabels, receiptText } from './commerce-model';
import '../../styles/commerce.css';
export function CommerceNav({ role }: { role: CommerceRole }) {
  const home = commerceHome(role);
  return (
    <nav className="inventory-nav" aria-label="Caja y comprobantes">
      {role !== 'owner' ? <Link to={home}>Apertura y cierre</Link> : null}
      {role === 'cashier' ? (
        <>
          <Link to={home + '/pendientes'}>Atenciones sin cobrar</Link>
          <Link to={home + '/venta'}>Nueva venta</Link>
        </>
      ) : null}
      <Link to={role === 'owner' ? home : home + '/ventas'}>Historial y comprobantes</Link>
    </nav>
  );
}
function Reason() {
  return (
    <FormField
      label="Motivo"
      name="reason"
      required
      maxLength={500}
      hint="Se conservará con la operación."
    />
  );
}
function CashForm({
  session,
  close,
  saved,
}: {
  session?: CashSession;
  close: () => void;
  saved: () => void;
}) {
  return (
    <AdminForm
      title={session ? 'Cerrar caja' : 'Abrir caja'}
      close={close}
      submitLabel={session ? 'Confirmar cierre' : 'Confirmar apertura'}
      save={async (data, key) => {
        if (session)
          await commerceService.close(
            session.id,
            cashCloseSchema.parse({
              version: session.version,
              expected: session.expected,
              counted: formText(data, 'counted'),
              reason: formText(data, 'reason'),
            }),
            key,
          );
        else
          await commerceService.open(
            cashOpenSchema.parse({
              opening: formText(data, 'opening'),
              reason: formText(data, 'reason'),
            }),
            key,
          );
        saved();
      }}
    >
      {session ? (
        <>
          <Notice>
            Esperado en efectivo: {amountLabel(session.expected)}. Tarjeta y transferencia se
            concilian por separado. El cierre se conserva y no permite nuevas ventas ni anulaciones.
          </Notice>
          <FormField label="Efectivo contado" name="counted" inputMode="decimal" required />
          <FormField
            label="Motivo de diferencia u observación"
            name="reason"
            maxLength={500}
            hint="Obligatorio si contado y esperado son distintos."
          />
        </>
      ) : (
        <>
          <FormField
            label="Saldo inicial en efectivo"
            name="opening"
            inputMode="decimal"
            required
          />
          <Reason />
        </>
      )}
    </AdminForm>
  );
}
export function CashPage({ role }: { role: 'cashier' | 'administrator' }) {
  const [params] = useSearchParams(),
    query = params.toString();
  const resource = useResource(
    useCallback(
      (signal: AbortSignal) => commerceService.sessions(role, query, signal),
      [role, query],
    ),
  );
  const [form, setForm] = useState<CashSession | 'open' | null>(null);
  return (
    <section className="admin-page commerce-page">
      <p className="eyebrow">Jornada y conciliación</p>
      <h1>Apertura y cierre de caja</h1>
      <p>
        Una caja por cajero. Los medios muestran importes netos después de anulaciones; el esperado
        en efectivo incluye el saldo inicial.
      </p>
      <CommerceNav role={role} />
      {role === 'cashier' ? <Button onClick={() => setForm('open')}>Abrir caja</Button> : null}
      <InventoryFilters reload={resource.reload} />
      <ResourceState {...resource}>
        {resource.data?.items.length ? (
          <div className="admin-cards">
            {resource.data.items.map((s) => (
              <article className="admin-card" key={s.id}>
                <h2>
                  {s.closedAt ? 'Caja cerrada' : 'Caja abierta'} · {s.cashierName}
                </h2>
                <p>Apertura: {new Date(s.openedAt).toLocaleString('es-NI')}</p>
                <dl className="commerce-totals">
                  <div>
                    <dt>Saldo inicial</dt>
                    <dd>{amountLabel(s.opening)}</dd>
                  </div>
                  <div>
                    <dt>Ventas en efectivo netas</dt>
                    <dd>{amountLabel(s.cash)}</dd>
                  </div>
                  <div>
                    <dt>Efectivo esperado</dt>
                    <dd>{amountLabel(s.expected)}</dd>
                  </div>
                  <div>
                    <dt>Tarjeta neta</dt>
                    <dd>{amountLabel(s.card)}</dd>
                  </div>
                  <div>
                    <dt>Transferencia neta</dt>
                    <dd>{amountLabel(s.transfer)}</dd>
                  </div>
                  {s.closedAt ? (
                    <>
                      <div>
                        <dt>Contado</dt>
                        <dd>{amountLabel(s.counted!)}</dd>
                      </div>
                      <div>
                        <dt>Diferencia</dt>
                        <dd>{amountLabel(s.difference!)}</dd>
                      </div>
                    </>
                  ) : null}
                </dl>
                <p>{s.reason}</p>
                {s.closedAt ? (
                  <p>
                    Cierre: {new Date(s.closedAt).toLocaleString('es-NI')} ·{' '}
                    {s.closeReason || 'Sin diferencia'}
                  </p>
                ) : role === 'cashier' ? (
                  <Button variant="secondary" onClick={() => setForm(s)}>
                    Cerrar caja
                  </Button>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <EmptyState title="Sin cajas registradas">
            Las aperturas y cierres de tu ámbito aparecerán aquí.
          </EmptyState>
        )}
        {resource.data ? (
          <PageControls page={resource.data.page} pageSize={20} total={resource.data.total} />
        ) : null}
      </ResourceState>
      {form ? (
        <CashForm
          session={form === 'open' ? undefined : form}
          close={() => setForm(null)}
          saved={resource.reload}
        />
      ) : null}
    </section>
  );
}
export function PendingChargesPage() {
  const [params] = useSearchParams(),
    query = params.toString();
  const r = useResource(
    useCallback((signal: AbortSignal) => commerceService.pending(query, signal), [query]),
  );
  return (
    <section className="admin-page commerce-page">
      <h1>Atenciones sin cobrar</h1>
      <p>
        Consultas finalizadas sin una venta vigente asociada. Los precios se revisan antes de
        confirmar.
      </p>
      <CommerceNav role="cashier" />
      <InventoryFilters reload={r.reload} />
      <ResourceState {...r}>
        {r.data?.items.length ? (
          <div className="admin-cards">
            {r.data.items.map((a) => (
              <article className="admin-card" key={a.code}>
                <h2>{a.petName}</h2>
                <p>
                  {a.code} · {a.ownerName}
                </p>
                <p>Finalizada: {new Date(a.completedAt).toLocaleString('es-NI')}</p>
                <Link to={'/caja/venta?cita=' + encodeURIComponent(a.code)}>
                  Recuperar para cobro
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState title="Sin atenciones pendientes de cobro">
            Solo se muestran consultas finalizadas de esta clínica.
          </EmptyState>
        )}
        {r.data ? <PageControls page={r.data.page} pageSize={20} total={r.data.total} /> : null}
      </ResourceState>
    </section>
  );
}
export function SalesPage({ role }: { role: CommerceRole }) {
  const [params] = useSearchParams(),
    query = params.toString();
  const r = useResource(
    useCallback((signal: AbortSignal) => commerceService.sales(role, query, signal), [role, query]),
  );
  return (
    <section
      className={'admin-page commerce-page' + (role === 'owner' ? ' container section' : '')}
    >
      <h1>{role === 'owner' ? 'Mis pagos y comprobantes' : 'Historial de ventas'}</h1>
      <p>
        Comprobantes internos sin validez fiscal. Las anulaciones conservan el original y la
        reversión del pago.
      </p>
      <CommerceNav role={role} />
      <InventoryFilters reload={r.reload} />
      <ResourceState {...r}>
        {r.data?.items.length ? (
          <div className="admin-cards">
            {r.data.items.map((s) => (
              <article className="admin-card" key={s.id}>
                <h2>{s.appointmentCode ?? 'Venta independiente'}</h2>
                <p className="commerce-code">{s.code}</p>
                <p>
                  {s.status === 'void' ? 'Anulada' : 'Pagada'} ·{' '}
                  {new Date(s.createdAt).toLocaleString('es-NI')} · {paymentLabels[s.method]}
                </p>
                <strong>{amountLabel(s.total)}</strong>
                <p>
                  <Link to={commerceHome(role) + (role === 'owner' ? '/' : '/ventas/') + s.id}>
                    Ver comprobante
                  </Link>
                </p>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState title="Sin comprobantes">
            Las ventas confirmadas de tu ámbito aparecerán aquí.
          </EmptyState>
        )}
        {r.data ? <PageControls page={r.data.page} pageSize={20} total={r.data.total} /> : null}
      </ResourceState>
    </section>
  );
}
function VoidForm({ sale, close, saved }: { sale: Sale; close: () => void; saved: () => void }) {
  return (
    <AdminForm
      title="Anular venta y pago"
      close={close}
      submitLabel="Confirmar anulación"
      save={async (data, key) => {
        await commerceService.void(
          sale.id,
          voidSaleSchema.parse({ reason: formText(data, 'reason') }),
          key,
        );
        saved();
      }}
    >
      <Notice>
        Se revertirá {amountLabel(sale.total)} por {paymentLabels[sale.method]}. Debe seguir abierta
        la caja original. La salida de stock se conserva: cualquier retorno físico requiere un
        ajuste administrativo separado.
      </Notice>
      <Reason />
    </AdminForm>
  );
}
export function SalePage({ role }: { role: CommerceRole }) {
  const { id = '' } = useParams();
  const r = useResource(
    useCallback((signal: AbortSignal) => commerceService.sale(role, id, signal), [role, id]),
  );
  const [voiding, setVoiding] = useState(false),
    sale = r.data;
  function download() {
    if (!sale) return;
    const url = URL.createObjectURL(
      new Blob([receiptText(sale)], { type: 'text/plain;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = sale.code + '.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section
      className={'admin-page commerce-page' + (role === 'owner' ? ' container section' : '')}
    >
      <h1>Comprobante interno</h1>
      <CommerceNav role={role} />
      <ResourceState {...r}>
        {sale ? (
          <>
            <div className="admin-actions commerce-tools">
              <Button onClick={() => window.print()}>Imprimir comprobante</Button>
              <Button variant="secondary" onClick={download}>
                Descargar comprobante
              </Button>
              {role === 'administrator' && sale.status === 'paid' ? (
                <Button variant="secondary" onClick={() => setVoiding(true)}>
                  Anular venta
                </Button>
              ) : null}
            </div>
            <article className="admin-card commerce-receipt">
              <p className="eyebrow">Clínica y Farmacia Veterinaria El Flaco</p>
              <h2>Comprobante interno sin validez fiscal</h2>
              <p className="commerce-code">{sale.code}</p>
              <p>
                <strong>{sale.status === 'void' ? 'ANULADO' : 'PAGADO'}</strong> ·{' '}
                {new Date(sale.createdAt).toLocaleString('es-NI')}
              </p>
              <p>Cajero: {sale.cashierName}</p>
              <p>Atención: {sale.appointmentCode ?? 'Venta independiente'}</p>
              {sale.ownerName ? (
                <p>
                  Propietario: {sale.ownerName} · Mascota: {sale.petName} · Responsable:{' '}
                  {sale.veterinarianName}
                </p>
              ) : null}
              <div
                className="commerce-table"
                tabIndex={0}
                role="region"
                aria-label="Detalle del comprobante"
              >
                <table>
                  <thead>
                    <tr>
                      <th>Concepto</th>
                      <th>Cantidad</th>
                      <th>Precio</th>
                      <th>Importe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sale.lines.map((l, i) => (
                      <tr key={i}>
                        <td>
                          {l.name}
                          <br />
                          {l.code}
                        </td>
                        <td>
                          {l.quantity} {l.unit}
                        </td>
                        <td>{amountLabel(l.price)}</td>
                        <td>{amountLabel(l.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <dl className="commerce-totals">
                <div>
                  <dt>Total</dt>
                  <dd>{amountLabel(sale.total)}</dd>
                </div>
                <div>
                  <dt>Medio</dt>
                  <dd>{paymentLabels[sale.method]}</dd>
                </div>
                <div>
                  <dt>Recibido</dt>
                  <dd>{amountLabel(sale.received)}</dd>
                </div>
                <div>
                  <dt>Cambio</dt>
                  <dd>{amountLabel(sale.change)}</dd>
                </div>
              </dl>
              {sale.reference ? <p>Referencia: {sale.reference}</p> : null}
              {sale.dispatch ? (
                <p>
                  Despacho declarado:{' '}
                  {sale.dispatch.outcome === 'none'
                    ? 'No realizado'
                    : sale.dispatch.outcome === 'total'
                      ? 'Total'
                      : 'Parcial'}{' '}
                  · {sale.dispatch.reason}. La receta original se conserva.
                </p>
              ) : null}
              {sale.void ? (
                <Notice>
                  Pago revertido: {sale.void.reason} · {sale.void.actorName} ·{' '}
                  {new Date(sale.void.createdAt).toLocaleString('es-NI')}. Sin devolución automática
                  de existencias.
                </Notice>
              ) : null}
            </article>
          </>
        ) : null}
      </ResourceState>
      {voiding && sale ? (
        <VoidForm sale={sale} close={() => setVoiding(false)} saved={r.reload} />
      ) : null}
    </section>
  );
}

function PageControls(props: { page: number; pageSize: number; total: number }) {
  const [params, setParams] = useSearchParams();
  return (
    <Pagination
      {...props}
      onPage={(page) => {
        const next = new URLSearchParams(params);
        next.set('page', String(page));
        setParams(next);
      }}
    />
  );
}
