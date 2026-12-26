import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { StockProduct } from '@el-flaco/contracts';
import { inventoryService, type InventoryRole } from '../../services/inventory';
import { useResource } from '../owner/use-resource';
import { ResourceState, Pagination } from '../owner/OwnerComponents';
import { Button } from '../../components/ui/Button';
import { FormField, SelectField } from '../../components/ui/FormField';
import '../../styles/administration.css';
import '../../styles/inventory.css';
import { inventoryHome, quantityLabel } from './inventory-model';
export function InventoryNav({ role }: { role: InventoryRole }) {
  const home = inventoryHome(role);
  return (
    <nav className="inventory-nav" aria-label="Farmacia e inventario">
      <Link to={home}>Existencias y alertas</Link>
      <Link to={home + '/lotes'}>Lotes</Link>
      {role === 'administrator' ? (
        <Link to={home + '/movimientos'}>Movimientos</Link>
      ) : (
        <Link to={home + '/solicitudes'}>Solicitudes de farmacia</Link>
      )}
      {role === 'veterinarian' ? <Link to={home + '/consumos'}>Mis consumos</Link> : null}
    </nav>
  );
}
export function InventoryFilters({
  states = false,
  statuses = false,
  reload,
}: {
  states?: boolean;
  statuses?: boolean;
  reload: () => void;
}) {
  const [params, setParams] = useSearchParams();
  return (
    <form
      className="inventory-filters"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget),
          next = new URLSearchParams(params);
        next.set('q', String(data.get('q') ?? ''));
        if (states) next.set('state', String(data.get('state')));
        if (statuses) next.set('status', String(data.get('status')));
        next.delete('page');
        setParams(next);
      }}
    >
      <FormField
        label="Buscar"
        name="q"
        type="search"
        defaultValue={params.get('q') ?? ''}
        maxLength={80}
      />
      {states ? (
        <SelectField label="Existencias" name="state" defaultValue={params.get('state') ?? 'all'}>
          <option value="all">Todas</option>
          <option value="low">En el mínimo o por debajo</option>
          <option value="out">Sin existencias aptas</option>
          <option value="expiring">Próximas a vencer</option>
          <option value="expired">Con lotes vencidos</option>
        </SelectField>
      ) : null}
      {statuses ? (
        <SelectField
          label="Estado del producto"
          name="status"
          defaultValue={params.get('status') ?? 'active'}
        >
          <option value="active">Activos</option>
          <option value="inactive">Inactivos</option>
          <option value="all">Todos</option>
        </SelectField>
      ) : null}
      <Button type="submit" variant="secondary">
        Aplicar filtros
      </Button>
      <Button variant="quiet" onClick={reload}>
        Actualizar
      </Button>
    </form>
  );
}
export function QuantityField({ name = 'quantity', value }: { name?: string; value?: string }) {
  return (
    <FormField
      label="Cantidad"
      name={name}
      required
      type="text"
      inputMode="decimal"
      maxLength={20}
      defaultValue={value}
      hint="Unidad base indicada. Hasta tres decimales con punto; ejemplo: 0.250. Sin conversiones."
    />
  );
}
export function StockProductReference({
  role,
  name = 'productId',
  onSelect,
}: {
  role: InventoryRole;
  name?: string;
  onSelect?: (item: StockProduct | null) => void;
}) {
  const [q, setQ] = useState(''),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState<StockProduct | null>(null);
  const r = useResource(
    useCallback(
      (signal: AbortSignal) =>
        inventoryService.products(
          role,
          new URLSearchParams({ q, page: String(page) }).toString(),
          signal,
        ),
      [role, q, page],
    ),
  );
  return (
    <fieldset className="inventory-product-reference">
      <legend>Producto y unidad base</legend>
      <FormField
        label="Buscar producto"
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
          label="Producto"
          required
          name={name}
          value={selected?.id ?? ''}
          onChange={(e) => {
            const item = r.data?.items.find((p) => p.id === e.target.value) ?? null;
            setSelected(item);
            onSelect?.(item);
          }}
        >
          <option value="">Sin seleccionar</option>
          {selected && !r.data?.items.some((p) => p.id === selected.id) ? (
            <option value={selected.id}>
              {selected.name} · {selected.unit}
            </option>
          ) : null}
          {r.data?.items.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} · {p.name} · {p.unit} · Apto: {quantityLabel(p.available)}
            </option>
          ))}
        </SelectField>
        {r.data ? (
          <Pagination page={page} total={r.data.total} pageSize={20} onPage={setPage} />
        ) : null}
      </ResourceState>
      {selected ? (
        <p>
          Unidad: <strong>{selected.unit}</strong>. Existencia apta:{' '}
          {quantityLabel(selected.available)}.{' '}
          {selected.perishable
            ? 'Perecedero: requiere lote y vencimiento.'
            : 'Producto no perecedero.'}
        </p>
      ) : null}
    </fieldset>
  );
}
