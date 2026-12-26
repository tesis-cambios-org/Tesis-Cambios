import { useCallback, useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react';
import { z } from 'zod';
import type { CatalogKind } from '@el-flaco/contracts';
import { Button } from '../../components/ui/Button';
import { FormField, SelectField } from '../../components/ui/FormField';
import { Notice } from '../../components/ui/Feedback';
import { Dialog } from '../../components/ui/Dialog';
import { adminService } from '../../services/administration';
import { useResource } from '../owner/use-resource';
import { Pagination, ResourceState } from '../owner/OwnerComponents';
import '../../styles/administration.css';
import { formText } from './admin-model';
export function AdminForm({
  title,
  children,
  save,
  close,
  submitLabel = 'Guardar cambios',
}: {
  title: string;
  children: ReactNode;
  save: (data: FormData, key: string) => Promise<unknown>;
  close: () => void;
  submitLabel?: string;
}) {
  const [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const attempt = useRef({ body: '', key: '' }),
    errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);
  const discard = () => {
    if (!busy && (!dirty || window.confirm('Hay cambios sin guardar. ¿Quieres descartarlos?')))
      close();
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget),
      body = JSON.stringify([...data]);
    if (attempt.current.body !== body) attempt.current = { body, key: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      await save(data, attempt.current.key);
      setDirty(false);
      close();
    } catch (error) {
      setError(
        error instanceof z.ZodError
          ? error.issues.map((i) => i.path.join(' › ') + ': ' + i.message).join(' ')
          : error instanceof Error
            ? error.message
            : 'No se pudo guardar.',
      );
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onClose={discard} title={title}>
      <form
        className="admin-form"
        onSubmit={submit}
        onChange={() => setDirty(true)}
        onClick={(e) => {
          if (e.target instanceof Element && e.target.closest('fieldset button[type="button"]'))
            setDirty(true);
        }}
      >
        {error ? (
          <div ref={errorRef} tabIndex={-1}>
            <Notice tone="error">{error}</Notice>
          </div>
        ) : null}
        <fieldset disabled={busy}>{children}</fieldset>
        <div className="admin-actions">
          <Button type="submit" disabled={busy}>
            {busy ? 'Guardando…' : submitLabel}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={discard}>
            Cancelar
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
export function ReasonField() {
  return (
    <FormField
      label="Motivo del cambio"
      name="reason"
      required
      maxLength={500}
      hint="Se conservará en la auditoría administrativa."
    />
  );
}
export function AdminFilters({
  q,
  status,
  change,
}: {
  q: string;
  status: string;
  change: (q: string, status: string) => void;
}) {
  return (
    <form
      className="admin-filters"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        change(formText(f, 'q'), formText(f, 'status'));
      }}
    >
      <FormField label="Buscar" name="q" defaultValue={q} maxLength={80} type="search" />
      <SelectField label="Estado" name="status" defaultValue={status}>
        <option value="all">Todos</option>
        <option value="active">Activos</option>
        <option value="inactive">Inactivos</option>
      </SelectField>
      <Button type="submit" variant="secondary">
        Aplicar filtros
      </Button>
    </form>
  );
}
export function CatalogReference({
  kind,
  name,
  label,
  value,
  required = false,
}: {
  kind: CatalogKind;
  name: string;
  label: string;
  value: string;
  required?: boolean;
}) {
  const [q, setQ] = useState(''),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState(value);
  const r = useResource(
    useCallback(
      (signal: AbortSignal) =>
        adminService.catalog(
          kind,
          new URLSearchParams({ q, page: String(page), status: 'active' }).toString(),
          signal,
        ),
      [kind, q, page],
    ),
  );
  return (
    <div className="admin-reference">
      <FormField
        label={'Buscar ' + label.toLowerCase()}
        type="search"
        value={q}
        maxLength={80}
        onChange={(e) => {
          setQ(e.target.value);
          setPage(1);
        }}
      />
      <ResourceState {...r}>
        <SelectField
          label={label}
          name={name}
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          required={required}
        >
          <option value="">Sin seleccionar</option>
          {selected && !r.data?.items.some((x) => x.id === selected) ? (
            <option value={selected}>Selección conservada · {selected}</option>
          ) : null}
          {r.data?.items.map((x) => (
            <option key={x.id} value={x.id}>
              {x.value.name}
              {x.value.demonstration ? ' · Demostración' : ''}
            </option>
          ))}
        </SelectField>
        {r.data ? (
          <Pagination page={page} total={r.data.total} pageSize={20} onPage={setPage} />
        ) : null}
      </ResourceState>
    </div>
  );
}
export function OwnerReference() {
  const [q, setQ] = useState(''),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState('');
  const r = useResource(
    useCallback(
      (signal: AbortSignal) =>
        adminService.accounts(
          'owners',
          new URLSearchParams({ q, page: String(page), status: 'active' }).toString(),
          signal,
        ),
      [q, page],
    ),
  );
  return (
    <div className="admin-reference">
      <FormField
        label="Buscar propietario"
        type="search"
        maxLength={80}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setPage(1);
        }}
      />
      <ResourceState {...r}>
        <SelectField
          label="Propietario de la mascota"
          name="ownerId"
          required
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
        >
          <option value="">Selecciona una cuenta verificada</option>
          {selected && !r.data?.items.some((x) => x.id === selected) ? (
            <option value={selected}>Propietario seleccionado · {selected}</option>
          ) : null}
          {r.data?.items.map((x) => (
            <option key={x.id} value={x.id} disabled={!x.verified}>
              {x.firstName} {x.lastName} · {x.email}
              {!x.verified ? ' · Sin verificar' : ''}
            </option>
          ))}
        </SelectField>
        {r.data ? (
          <Pagination page={page} total={r.data.total} pageSize={20} onPage={setPage} />
        ) : null}
      </ResourceState>
    </div>
  );
}
export function CatalogChecks({
  kind,
  label,
  selected,
  change,
}: {
  kind: CatalogKind;
  label: string;
  selected: string[];
  change: (ids: string[]) => void;
}) {
  const [q, setQ] = useState(''),
    [page, setPage] = useState(1);
  const r = useResource(
    useCallback(
      (signal: AbortSignal) =>
        adminService.catalog(
          kind,
          new URLSearchParams({ q, page: String(page) }).toString(),
          signal,
        ),
      [kind, q, page],
    ),
  );
  return (
    <fieldset className="admin-checks">
      <legend>{label}</legend>
      <FormField
        label={'Buscar ' + label.toLowerCase()}
        value={q}
        maxLength={80}
        type="search"
        onChange={(e) => {
          setQ(e.target.value);
          setPage(1);
        }}
      />
      <p>{selected.length} seleccionados. Las selecciones se conservan al cambiar de página.</p>
      <ResourceState {...r}>
        {r.data?.items.map((x) => (
          <label key={x.id}>
            <input
              type="checkbox"
              checked={selected.includes(x.id)}
              disabled={!x.value.active && !selected.includes(x.id)}
              onChange={(e) =>
                change(
                  e.target.checked ? [...selected, x.id] : selected.filter((id) => id !== x.id),
                )
              }
            />
            {x.value.name}
            {!x.value.active ? ' · Inactivo' : ''}
          </label>
        ))}
        {r.data ? (
          <Pagination page={page} total={r.data.total} pageSize={20} onPage={setPage} />
        ) : null}
      </ResourceState>
    </fieldset>
  );
}
