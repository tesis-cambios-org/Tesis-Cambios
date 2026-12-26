import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  catalogInputSchema,
  adminMutationSchema,
  type CatalogKind,
  type CatalogRecord,
  type CatalogInput,
} from '@el-flaco/contracts';
import { adminService } from '../../services/administration';
import { useResource } from '../owner/use-resource';
import { Pagination, ResourceState } from '../owner/OwnerComponents';
import { Button } from '../../components/ui/Button';
import { FormField } from '../../components/ui/FormField';
import { Notice, StatusBadge, EmptyState } from '../../components/ui/Feedback';
import { AdminFilters, AdminForm, ReasonField, CatalogReference } from './AdminComponents';
import { catalogLabels, formFlag, formText } from './admin-model';

function CatalogEditor({
  kind,
  item,
  close,
  saved,
}: {
  kind: CatalogKind;
  item: CatalogRecord | null;
  close: () => void;
  saved: () => void;
}) {
  const v = item?.value;
  async function save(f: FormData, key: string) {
    const base = {
      kind,
      code: formText(f, 'code'),
      name: formText(f, 'name'),
      active: formFlag(f, 'active'),
      demonstration: formFlag(f, 'demonstration'),
    };
    const money = (key: string) => formText(f, key) || null;
    const numeric = (key: string) => (formText(f, key) === '' ? null : Number(formText(f, key)));
    const extra =
      kind === 'services'
        ? { price: money('price') }
        : kind === 'suppliers'
          ? {
              email: formText(f, 'email'),
              phone: formText(f, 'phone'),
              address: formText(f, 'address'),
            }
          : kind === 'products'
            ? {
                categoryId: formText(f, 'categoryId'),
                supplierId: formText(f, 'supplierId') || null,
                unit: formText(f, 'unit'),
                purchasePrice: money('purchasePrice'),
                salePrice: money('salePrice'),
                minimumStock: numeric('minimumStock'),
                expiryWarningDays: numeric('expiryWarningDays'),
                perishable: formFlag(f, 'perishable'),
              }
            : {};
    const value = catalogInputSchema.parse({ ...base, ...extra });
    await adminService.saveCatalog(
      item?.id,
      adminMutationSchema.parse({
        version: item?.version ?? 0,
        reason: formText(f, 'reason'),
        value,
      }),
      key,
    );
    saved();
  }
  const product = v?.kind === 'products' ? v : null;
  const price = (
    key: 'price' | 'purchasePrice' | 'salePrice',
    label: string,
    value: string | null | undefined,
  ) => (
    <FormField
      key={key}
      label={label + ' (C$)'}
      name={key}
      inputMode="decimal"
      pattern="(0|[1-9][0-9]{0,7})(\.[0-9]{1,2})?"
      defaultValue={value ?? ''}
      hint="Opcional; vacío significa sin tarifa definida."
    />
  );
  return (
    <AdminForm
      title={(item ? 'Editar · ' : 'Crear · ') + catalogLabels[kind]}
      close={close}
      save={save}
    >
      <div className="admin-form-grid">
        <FormField
          label="Código"
          name="code"
          required
          maxLength={60}
          defaultValue={v?.code ?? ''}
          hint={
            kind === 'services'
              ? 'Minúsculas, números y guiones.'
              : 'Identificador único dentro del catálogo.'
          }
        />
        <FormField
          label="Nombre"
          name="name"
          required
          maxLength={160}
          defaultValue={v?.name ?? ''}
        />
      </div>
      <label className="admin-toggle">
        <input type="checkbox" name="active" defaultChecked={v?.active ?? true} />
        Activo
      </label>
      <label className="admin-toggle">
        <input type="checkbox" name="demonstration" defaultChecked={v?.demonstration ?? true} />
        Dato de demostración
      </label>
      {kind === 'services' ? (
        <>
          <p>
            Duración de agenda: 60 minutos. Editar aquí no publica el servicio en el portal público.
          </p>
          {price('price', 'Precio', v?.kind === 'services' ? v.price : null)}
        </>
      ) : null}
      {kind === 'diagnoses' ? (
        <p>Clasificación local de apoyo al registro profesional. No genera diagnósticos.</p>
      ) : null}
      {kind === 'suppliers' ? (
        <>
          <FormField
            label="Teléfono"
            name="phone"
            maxLength={30}
            defaultValue={v?.kind === 'suppliers' ? v.phone : ''}
          />
          <FormField
            label="Correo"
            name="email"
            type="email"
            maxLength={254}
            defaultValue={v?.kind === 'suppliers' ? v.email : ''}
          />
          <FormField
            label="Dirección"
            name="address"
            maxLength={500}
            defaultValue={v?.kind === 'suppliers' ? v.address : ''}
          />
        </>
      ) : null}
      {kind === 'products' ? (
        <>
          <CatalogReference
            kind="categories"
            name="categoryId"
            label="Categoría"
            value={product?.categoryId ?? ''}
            required
          />
          <CatalogReference
            kind="suppliers"
            name="supplierId"
            label="Proveedor"
            value={product?.supplierId ?? ''}
          />
          <FormField
            label="Unidad base"
            name="unit"
            required
            maxLength={40}
            defaultValue={product?.unit ?? ''}
            readOnly={!!item}
            hint="Ejemplo de unidad: tableta, frasco o mL. Se conserva después de crear; no hay conversiones automáticas."
          />
          <div className="admin-form-grid">
            {price('purchasePrice', 'Precio de compra', product?.purchasePrice)}
            {price('salePrice', 'Precio de venta', product?.salePrice)}
            <FormField
              label="Stock mínimo"
              name="minimumStock"
              type="number"
              min={0}
              max={1000000}
              step={1}
              defaultValue={product?.minimumStock ?? ''}
              hint="Opcional. La existencia se incorpora en fase 8."
            />
            <FormField
              label="Avisar vencimiento con días de anticipación"
              name="expiryWarningDays"
              type="number"
              min={0}
              max={3650}
              step={1}
              defaultValue={product?.expiryWarningDays ?? ''}
            />
          </div>
          <label className="admin-toggle">
            <input
              type="checkbox"
              name="perishable"
              defaultChecked={product?.perishable ?? false}
            />
            Producto perecedero
          </label>
        </>
      ) : null}
      <ReasonField />
    </AdminForm>
  );
}
function summary(v: CatalogInput) {
  if (v.kind === 'services') return v.price === null ? 'Sin tarifa definida' : `C$ ${v.price}`;
  if (v.kind === 'products')
    return `${v.unit} · ${v.salePrice === null ? 'Sin precio de venta' : `C$ ${v.salePrice}`}`;
  if (v.kind === 'suppliers') return v.phone || v.email || 'Sin contacto registrado';
  return '';
}
export default function CatalogPage({ kind }: { kind: CatalogKind }) {
  const [query, setQuery] = useSearchParams(),
    q = query.get('q') ?? '',
    status = query.get('status') ?? 'all',
    page = Math.max(1, Number(query.get('page')) || 1);
  const [editor, setEditor] = useState<{ item: CatalogRecord | null } | null>(null),
    [message, setMessage] = useState('');
  const qs = new URLSearchParams({ q, status, page: String(page) }).toString();
  const r = useResource(
    useCallback((signal: AbortSignal) => adminService.catalog(kind, qs, signal), [kind, qs]),
  );
  return (
    <>
      <p className="eyebrow">Catálogos operativos</p>
      <div className="admin-heading">
        <div>
          <h1>{catalogLabels[kind]}</h1>
          <p>Registros versionados, desactivación reversible y cambios auditados.</p>
        </div>
        <Button onClick={() => setEditor({ item: null })}>Crear registro</Button>
      </div>
      {message ? <Notice tone="success">{message}</Notice> : null}
      <AdminFilters
        key={qs}
        q={q}
        status={status}
        change={(q, status) => setQuery({ q, status })}
      />
      <ResourceState {...r}>
        {r.data?.items.length ? (
          <div
            className="admin-table-wrap"
            tabIndex={0}
            role="region"
            aria-label={catalogLabels[kind]}
          >
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Registro</th>
                  <th>Detalle</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {r.data.items.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <strong>{x.value.name}</strong>
                      <span>{x.value.code}</span>
                      {x.value.demonstration ? <small>Demostración</small> : null}
                    </td>
                    <td>{summary(x.value)}</td>
                    <td>
                      <StatusBadge tone={x.value.active ? 'success' : 'neutral'}>
                        {x.value.active ? 'Activo' : 'Inactivo'}
                      </StatusBadge>
                    </td>
                    <td>
                      <Button
                        variant="secondary"
                        onClick={() => setEditor({ item: x })}
                        aria-label={'Editar ' + x.value.name}
                      >
                        Editar
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="Sin registros">
            Crea un registro o cambia los filtros para consultar el catálogo.
          </EmptyState>
        )}
        {r.data ? (
          <Pagination
            page={page}
            total={r.data.total}
            pageSize={20}
            onPage={(p) => setQuery({ q, status, page: String(p) })}
          />
        ) : null}
      </ResourceState>
      {editor ? (
        <CatalogEditor
          key={editor.item?.id ?? 'new'}
          kind={kind}
          item={editor.item}
          close={() => setEditor(null)}
          saved={() => {
            setMessage('Registro guardado.');
            r.reload();
          }}
        />
      ) : null}
    </>
  );
}
