import { quantityLabel } from './inventory-model';
import { useCallback, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import {
  consumptionCreateSchema,
  consumptionActionSchema,
  type Consumption,
  type Consultation,
} from '@el-flaco/contracts';
import { inventoryService, type InventoryRole } from '../../services/inventory';
import { clinicalService } from '../../services/clinical';
import { useResource } from '../owner/use-resource';
import { ResourceState, Pagination } from '../owner/OwnerComponents';
import { AdminForm, ReasonField } from '../administration/AdminComponents';
import { formText } from '../administration/admin-model';
import { Button } from '../../components/ui/Button';
import { EmptyState, Notice } from '../../components/ui/Feedback';
import {
  InventoryNav,
  InventoryFilters,
  StockProductReference,
  QuantityField,
} from './InventoryComponents';

function ConsumptionForm({
  consultation,
  close,
  saved,
}: {
  consultation: Consultation;
  close: () => void;
  saved: () => void;
}) {
  const [lines, setLines] = useState([1]);
  const next = useRef(2);
  return (
    <AdminForm
      title="Preparar consumo clínico"
      close={close}
      submitLabel="Guardar consumo pendiente"
      save={async (data, key) => {
        await inventoryService.prepare(
          consumptionCreateSchema.parse({
            consultationId: consultation.id,
            consultationVersion: consultation.version,
            reason: formText(data, 'reason'),
            lines: lines.map((n) => ({
              productId: formText(data, 'productId-' + n),
              quantity: formText(data, 'quantity-' + n),
            })),
          }),
          key,
        );
        saved();
      }}
    >
      <p>
        <strong>{consultation.petName}</strong> · {consultation.code}. Selecciona los productos y
        cantidades realmente utilizados en su unidad base. No se calculan dosis ni se convierten
        unidades de la receta.
      </p>
      <Notice>
        Guardar deja el consumo pendiente, sin reservar ni descontar existencias. Después deberás
        confirmarlo.
      </Notice>
      {lines.map((n, index) => (
        <section
          key={n}
          className="inventory-consumption-line"
          aria-label={'Insumo ' + (index + 1)}
        >
          <h3>Insumo {index + 1}</h3>
          <Button
            variant="quiet"
            disabled={lines.length === 1}
            aria-label={'Quitar insumo ' + (index + 1)}
            onClick={() => setLines((current) => current.filter((x) => x !== n))}
          >
            Quitar
          </Button>
          <StockProductReference role="veterinarian" name={'productId-' + n} />
          <QuantityField name={'quantity-' + n} />
        </section>
      ))}
      <Button
        variant="secondary"
        disabled={lines.length >= 30}
        onClick={() => {
          const id = next.current++;
          setLines((current) => [...current, id]);
        }}
      >
        Añadir insumo
      </Button>
      <ReasonField />
    </AdminForm>
  );
}
export function ConsumptionsPage() {
  const [params, setParams] = useSearchParams(),
    query = params.toString(),
    consultationId = params.get('consultationId');
  const validId = !!consultationId && z.uuid().safeParse(consultationId).success;
  const context = useResource(
    useCallback(
      (signal: AbortSignal) =>
        validId ? clinicalService.get(consultationId!, signal) : Promise.resolve(null),
      [consultationId, validId],
    ),
  );
  const r = useResource(
    useCallback((signal: AbortSignal) => inventoryService.consumptions(query, signal), [query]),
  );
  const [create, setCreate] = useState(false),
    [action, setAction] = useState<{ item: Consumption; action: 'confirm' | 'cancel' } | null>(
      null,
    ),
    [message, setMessage] = useState('');
  const saved = () => {
    setCreate(false);
    setAction(null);
    setMessage('Consumo actualizado.');
    r.reload();
  };
  return (
    <>
      <p className="eyebrow">Insumos realmente utilizados</p>
      <h1>Consumo clínico</h1>
      <p>
        Solo consultas propias. Preparar no reserva existencias; confirmar descuenta una sola vez
        con FEFO y disponibilidad actual. Se conserva la receta original.
      </p>
      <InventoryNav role="veterinarian" />
      {message ? <Notice tone="success">{message}</Notice> : null}
      {consultationId ? (
        <ResourceState {...context}>
          {context.data ? (
            <section className="admin-panel">
              <h2>{context.data.petName}</h2>
              <p>{context.data.code}</p>
              <div className="inventory-actions">
                <Link to={'/veterinario/consultas/' + context.data.id}>Volver a la consulta</Link>
                {context.data.canEdit ? (
                  <Button onClick={() => setCreate(true)}>Preparar consumo</Button>
                ) : (
                  <p>
                    Solo el veterinario responsable puede preparar y confirmar consumos de esta
                    consulta.
                  </p>
                )}
              </div>
            </section>
          ) : null}
        </ResourceState>
      ) : (
        <Notice>
          Abre una consulta propia y selecciona «Registrar consumo de insumos» para preparar un
          nuevo consumo.
        </Notice>
      )}
      <InventoryFilters
        reload={() => {
          r.reload();
          context.reload();
        }}
      />
      <ResourceState {...r}>
        {r.data ? (
          <>
            {r.data.items.length ? (
              <ol className="inventory-records">
                {r.data.items.map((item) => (
                  <li key={item.id}>
                    <h2>{item.petName}</h2>
                    <p>
                      {item.code} ·{' '}
                      <strong>
                        {item.reversed
                          ? 'Revertido'
                          : item.status === 'pending'
                            ? 'Pendiente de confirmar'
                            : item.status === 'confirmed'
                              ? 'Confirmado'
                              : 'Cancelado'}
                      </strong>
                    </p>
                    <p>{item.reason}</p>
                    <ul>
                      {item.lines.map((l) => (
                        <li key={l.productId}>
                          {l.productName} · {quantityLabel(l.quantity)} {l.unit}
                        </li>
                      ))}
                    </ul>
                    <Link to={'/veterinario/consultas/' + item.consultationId}>
                      Consultar atención propia
                    </Link>
                    {item.status === 'pending' ? (
                      <div className="inventory-actions">
                        <Button onClick={() => setAction({ item, action: 'confirm' })}>
                          Confirmar consumo efectivo
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => setAction({ item, action: 'cancel' })}
                        >
                          Cancelar consumo pendiente
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState title="Sin consumos registrados">
                Las recetas y solicitudes de farmacia no generan salidas de inventario.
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
      {create && context.data && context.data.canEdit ? (
        <ConsumptionForm consultation={context.data} close={() => setCreate(false)} saved={saved} />
      ) : null}
      {action ? (
        <AdminForm
          title={
            action.action === 'confirm'
              ? 'Confirmar consumo efectivo'
              : 'Cancelar consumo pendiente'
          }
          close={() => setAction(null)}
          submitLabel={
            action.action === 'confirm' ? 'Confirmar salida de inventario' : 'Confirmar cancelación'
          }
          save={async (_data, key) => {
            await inventoryService.consumptionAction(
              action.item.id,
              consumptionActionSchema.parse({
                version: action.item.version,
                action: action.action,
              }),
              key,
            );
            saved();
          }}
        >
          <p>
            {action.item.petName} · {action.item.code}
          </p>
          <ul>
            {action.item.lines.map((l) => (
              <li key={l.productId}>
                {l.productName} · {quantityLabel(l.quantity)} {l.unit}
              </li>
            ))}
          </ul>
          <Notice>
            {action.action === 'confirm'
              ? 'Confirma solo los insumos efectivamente utilizados. Se seleccionarán lotes aptos mediante FEFO. La operación se conserva; una corrección requiere reversión administrativa.'
              : 'La cancelación conserva la solicitud pendiente y no modifica existencias.'}
          </Notice>
        </AdminForm>
      ) : null}
    </>
  );
}
export function PharmacyRequestsPage({ role }: { role: InventoryRole }) {
  const [params, setParams] = useSearchParams(),
    query = params.toString();
  const r = useResource(
    useCallback(
      (signal: AbortSignal) => inventoryService.pharmacy(role, query, signal),
      [role, query],
    ),
  );
  return (
    <>
      <p className="eyebrow">Prescripción conservada</p>
      <h1>Solicitudes de farmacia</h1>
      <p>
        Solicitud emitida por el veterinario responsable. No confirma entrega, pago ni salida de
        inventario. El despacho comercial se integra con caja en fase 9.
      </p>
      <InventoryNav role={role} />
      <InventoryFilters reload={r.reload} />
      <ResourceState {...r}>
        {r.data ? (
          <>
            {r.data.items.length ? (
              <ol className="inventory-records">
                {r.data.items.map((item) => (
                  <li key={item.id}>
                    <h2>
                      {item.code} · {item.petName}
                    </h2>
                    <p>
                      Propietario: {item.ownerName} · Responsable: {item.veterinarianName}
                    </p>
                    <p className="inventory-record-meta">
                      Receta solicitada, revisión {item.version} ·{' '}
                      {new Intl.DateTimeFormat('es-NI', {
                        dateStyle: 'medium',
                        timeZone: 'America/Managua',
                      }).format(new Date(item.createdAt))}
                    </p>
                    <ul>
                      {item.prescription.map((line, index) => (
                        <li key={index}>
                          <h3>{line.medication}</h3>
                          <p>
                            Cantidad prescrita: {line.quantity} {line.unit}
                          </p>
                          <p>
                            Dosis: {line.dose} · Vía: {line.route}
                          </p>
                          <p>
                            Frecuencia: {line.frequency} · Duración: {line.duration}
                          </p>
                          <p>{line.instructions}</p>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState title="Sin solicitudes de farmacia">
                Las solicitudes emitidas aparecerán con su receta original, sin expediente clínico
                completo.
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
    </>
  );
}
