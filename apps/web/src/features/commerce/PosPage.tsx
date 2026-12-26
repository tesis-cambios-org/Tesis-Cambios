import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import {
  cartSchema,
  checkoutSchema,
  nioAmountSchema,
  nioToCents,
  centsToNio,
  type CommerceCart,
  type CommerceQuote,
  type CashSession,
} from '@el-flaco/contracts';
import { commerceService } from '../../services/commerce';
import { useResource } from '../owner/use-resource';
import { ResourceState } from '../owner/OwnerComponents';
import { AdminForm } from '../administration/AdminComponents';
import { formText } from '../administration/admin-model';
import { Button } from '../../components/ui/Button';
import { FormField, SelectField } from '../../components/ui/FormField';
import { Notice } from '../../components/ui/Feedback';
import { CommerceNav } from './CommercePages';
import { amountLabel } from './commerce-model';
type DraftLine = CommerceCart['lines'][number] & { name: string; unit: string };
function CheckoutForm({
  cart,
  quote,
  session,
  intent,
  close,
}: {
  cart: CommerceCart;
  quote: CommerceQuote;
  session: CashSession;
  intent: string;
  close: () => void;
}) {
  const navigate = useNavigate();
  const [method, setMethod] = useState<'cash' | 'card' | 'transfer'>('cash'),
    [received, setReceived] = useState(quote.total);
  const change = nioAmountSchema.safeParse(received).success
    ? nioToCents(received) - nioToCents(quote.total)
    : null;
  return (
    <AdminForm
      title="Confirmar venta y pago"
      close={close}
      submitLabel="Confirmar cobro y entrega"
      save={async (data, key) => {
        const sale = await commerceService.checkout(
          checkoutSchema.parse({
            intentId: intent,
            sessionId: session.id,
            sessionVersion: session.version,
            cart,
            quoteHash: quote.hash,
            method: formText(data, 'method'),
            received: formText(data, 'received'),
            reference: formText(data, 'reference'),
          }),
          key,
        );
        navigate('/caja/ventas/' + sale.id);
      }}
    >
      <Notice>
        Vas a registrar {amountLabel(quote.total)} y entregar únicamente los productos revisados. El
        stock se descuenta una sola vez al confirmar. Este pago es presencial y no conecta con un
        banco.
      </Notice>
      <SelectField
        label="Medio de pago"
        name="method"
        value={method}
        onChange={(e) => {
          setMethod(e.target.value as typeof method);
          setReceived(quote.total);
        }}
      >
        <option value="cash">Efectivo</option>
        <option value="card">Tarjeta</option>
        <option value="transfer">Transferencia</option>
      </SelectField>
      <FormField
        label={method === 'cash' ? 'Efectivo recibido' : 'Importe registrado'}
        name="received"
        inputMode="decimal"
        required
        value={received}
        onChange={(e) => setReceived(e.target.value)}
      />
      <p>
        {change === null
          ? 'Revisa el importe recibido.'
          : change < 0n
            ? 'Pago insuficiente.'
            : 'Cambio: ' + amountLabel(centsToNio(change))}
      </p>
      <FormField
        label="Referencia del pago"
        name="reference"
        maxLength={120}
        required={method !== 'cash'}
        hint={
          method === 'cash'
            ? 'Opcional para efectivo.'
            : 'Referencia registrada; sin verificación bancaria.'
        }
      />
    </AdminForm>
  );
}
function CatalogPicker({
  add,
  appointment,
}: {
  add: (l: DraftLine) => void;
  appointment: boolean;
}) {
  const [search, setSearch] = useState(''),
    [page, setPage] = useState(1);
  const query = new URLSearchParams({ q: search, page: String(page) }).toString();
  const r = useResource(
    useCallback((signal: AbortSignal) => commerceService.catalog(query, signal), [query]),
  );
  return (
    <article className="admin-card">
      <h2>Añadir del catálogo</h2>
      <form
        className="admin-actions"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(String(new FormData(e.currentTarget).get('search') ?? ''));
          setPage(1);
        }}
      >
        <FormField label="Buscar producto o servicio" name="search" type="search" maxLength={80} />
        <Button type="submit" variant="secondary">
          Buscar catálogo
        </Button>
      </form>
      <ResourceState {...r}>
        <ul className="commerce-catalog">
          {r.data?.items.map((i) => (
            <li key={i.kind + i.id}>
              <strong>{i.name}</strong>
              <p>
                {i.code} · {i.unit} ·{' '}
                {i.price === null ? 'Sin precio configurado' : amountLabel(i.price)}
              </p>
              <Button
                variant="secondary"
                disabled={i.price === null || (appointment && i.kind === 'service')}
                onClick={() =>
                  add({
                    kind: i.kind,
                    id: i.id,
                    name: i.name,
                    unit: i.unit,
                    quantity: '1',
                    prescriptionIndex: null,
                  })
                }
              >
                Añadir {i.name}
              </Button>
            </li>
          ))}
        </ul>
        {!r.data?.items.length ? <p>Sin coincidencias en el catálogo activo.</p> : null}
        <div className="admin-actions">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Anterior catálogo
          </Button>
          <span>Página {page}</span>
          <Button
            variant="secondary"
            disabled={!r.data || page * 20 >= r.data.total}
            onClick={() => setPage((p) => p + 1)}
          >
            Siguiente catálogo
          </Button>
        </div>
      </ResourceState>
      <p>
        <Link to="/caja/inventario" target="_blank" rel="noopener">
          Consultar disponibilidad y lotes (otra pestaña)
        </Link>
      </p>
    </article>
  );
}
export default function PosPage() {
  const [params] = useSearchParams();
  const [codeInput, setCodeInput] = useState(params.get('cita') ?? ''),
    [context, setContext] = useState<CommerceQuote>();
  const [lines, setLines] = useState<DraftLine[]>([]),
    [quote, setQuote] = useState<CommerceQuote>(),
    [outcome, setOutcome] = useState<'total' | 'partial' | 'none' | ''>(''),
    [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [pay, setPay] = useState(false),
    [intent] = useState(() => crypto.randomUUID());
  const sessions = useResource(
    useCallback((signal: AbortSignal) => commerceService.sessions('cashier', '', signal), []),
  );
  const session = sessions.data?.items.find((s) => !s.closedAt);
  useEffect(() => {
    if (!lines.length && !context) return;
    const guard = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [lines.length, context]);
  const cart: CommerceCart = {
    appointmentCode: context?.appointmentCode ?? null,
    lines: lines.map(({ kind, id, quantity, prescriptionIndex }) => ({
      kind,
      id,
      quantity,
      prescriptionIndex,
    })),
    dispatch:
      context?.request && outcome
        ? { requestId: context.request.id, version: context.request.version, outcome, reason }
        : null,
  };
  function changeLine(index: number, patch: Partial<DraftLine>) {
    setLines((old) => old.map((l, i) => (i === index ? { ...l, ...patch } : l)));
    setQuote(undefined);
  }
  async function recover() {
    setBusy(true);
    setError('');
    try {
      const result = await commerceService.quote({
        appointmentCode: codeInput.trim(),
        lines: [],
        dispatch: null,
      });
      setContext(result);
      setLines([]);
      setOutcome('');
      setReason('');
      setQuote(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo recuperar la atención.');
    } finally {
      setBusy(false);
    }
  }
  async function calculate() {
    setBusy(true);
    setError('');
    setQuote(undefined);
    try {
      if (context?.request && !outcome)
        throw Error('Indica si el despacho es total, parcial o no realizado.');
      const parsed = cartSchema.parse(cart);
      const result = await commerceService.quote(parsed);
      setQuote(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Revisa las líneas de venta.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="admin-page commerce-page">
      <p className="eyebrow">Cobro presencial</p>
      <h1>Punto de venta</h1>
      <p>
        Precios autorizados del catálogo. Revisa el total antes de cobrar; calcular no reserva stock
        ni registra una venta.
      </p>
      <CommerceNav role="cashier" />
      <ResourceState {...sessions}>
        {!session ? (
          <Notice>
            Necesitas <Link to="/caja">abrir tu caja</Link> antes de confirmar un cobro.
          </Notice>
        ) : (
          <p>
            Caja abierta · {session.cashierName} · saldo inicial {amountLabel(session.opening)}
          </p>
        )}
      </ResourceState>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <form
        className="admin-card admin-actions"
        onSubmit={(e) => {
          e.preventDefault();
          void recover();
        }}
      >
        <FormField
          label="Código de cita"
          name="code"
          value={codeInput}
          onChange={(e) => setCodeInput(e.target.value)}
          maxLength={80}
          required
        />
        <Button type="submit" disabled={busy}>
          Recuperar atención
        </Button>
        <Link to="/caja/pendientes">Ver atenciones sin cobrar</Link>
      </form>
      {context ? (
        <article className="admin-card">
          <h2>Atención recuperada</h2>
          <p>
            {context.appointmentCode} · {context.petName} · {context.ownerName}
          </p>
          <p>Responsable: {context.veterinarianName}</p>
          <p>
            Los servicios y procedimientos proceden de la consulta finalizada y se cobran juntos.
          </p>
          <ul>
            {context.lines.map((l, i) => (
              <li key={i}>
                {l.name} · {l.quantity} {l.unit} · {amountLabel(l.amount)}
              </li>
            ))}
          </ul>
          {context.request ? (
            <>
              <h3>Receta solicitada</h3>
              <ol>
                {context.request.prescription.map((p, i) => (
                  <li key={i}>
                    {p.medication} · {p.quantity} {p.unit}
                  </li>
                ))}
              </ol>
              <p>
                Relaciona cada producto entregado con su línea de receta. Verifica la unidad y
                cantidad manualmente; no hay conversiones automáticas.
              </p>
              <SelectField
                label="Resultado del despacho"
                name="outcome"
                value={outcome}
                onChange={(e) => {
                  setOutcome(e.target.value as typeof outcome);
                  setQuote(undefined);
                }}
              >
                <option value="">Seleccionar resultado</option>
                <option value="total">Total</option>
                <option value="partial">Parcial</option>
                <option value="none">No realizado</option>
              </SelectField>
              <FormField
                label="Motivo y comprobación del despacho"
                name="dispatchReason"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setQuote(undefined);
                }}
                maxLength={500}
                hint="Indica lo adquirido y verifica su correspondencia con la receta; si no se adquiere, registra el motivo."
              />
            </>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => {
              setContext(undefined);
              setLines([]);
              setQuote(undefined);
              setOutcome('');
            }}
          >
            Quitar atención y comenzar venta independiente
          </Button>
        </article>
      ) : (
        <Notice>
          Venta independiente sin cita y sin propietario asociado. Puedes añadir servicios,
          productos o ambos.
        </Notice>
      )}
      <div className="commerce-cart">
        <CatalogPicker
          appointment={Boolean(context)}
          add={(l) => {
            if (lines.some((x) => x.id === l.id && x.kind === l.kind)) {
              setError('Este concepto ya está añadido. Cambia su cantidad.');
              return;
            }
            setLines((old) => [...old, l]);
            setQuote(undefined);
            setError('');
          }}
        />
        <article className="admin-card">
          <h2>Productos y servicios elegidos</h2>
          {!lines.length ? (
            <p>Sin conceptos adicionales. La receta no se añade automáticamente.</p>
          ) : null}
          <ul className="commerce-lines">
            {lines.map((l, i) => (
              <li key={l.kind + l.id}>
                <h3>{l.name}</h3>
                <FormField
                  label={'Cantidad en ' + l.unit}
                  name={'qty-' + i}
                  inputMode="decimal"
                  value={l.quantity}
                  onChange={(e) => changeLine(i, { quantity: e.target.value })}
                  maxLength={18}
                />
                {l.kind === 'product' && context?.request ? (
                  <SelectField
                    label={'Línea recetada de ' + l.name}
                    name={'rx-' + i}
                    value={l.prescriptionIndex === null ? '' : String(l.prescriptionIndex)}
                    onChange={(e) =>
                      changeLine(i, {
                        prescriptionIndex: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                  >
                    <option value="">Producto adicional</option>
                    {context.request.prescription.map((p, index) => (
                      <option key={index} value={index}>
                        {index + 1}. {p.medication}
                      </option>
                    ))}
                  </SelectField>
                ) : null}
                <Button
                  variant="secondary"
                  onClick={() => {
                    setLines((old) => old.filter((_, j) => j !== i));
                    setQuote(undefined);
                  }}
                >
                  Quitar {l.name}
                </Button>
              </li>
            ))}
          </ul>
          <Button disabled={busy} onClick={() => void calculate()}>
            {busy ? 'Consultando…' : 'Calcular y revisar total'}
          </Button>
          {quote ? (
            <div className="commerce-quote" aria-live="polite">
              <h3>Total revisado: {amountLabel(quote.total)}</h3>
              <ul>
                {quote.lines.map((l, i) => (
                  <li key={i}>
                    {l.name} · {l.quantity} {l.unit} × {amountLabel(l.price)} ={' '}
                    {amountLabel(l.amount)}
                  </li>
                ))}
              </ul>
              <p>Redondeo al centavo por línea. Sin crédito, descuentos ni pagos combinados.</p>
              <Button
                disabled={!session || sessions.loading || Boolean(sessions.error)}
                onClick={() => setPay(true)}
              >
                Continuar al pago
              </Button>
            </div>
          ) : null}
        </article>
      </div>
      {pay && quote && session ? (
        <CheckoutForm
          key={quote.hash}
          cart={cart}
          quote={quote}
          session={session}
          intent={intent}
          close={() => setPay(false)}
        />
      ) : null}
    </section>
  );
}
