import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/Feedback';
import { modulePlan } from './reference-data';

const pageSize = 4;
export function ModuleTable() {
  const [filter, setFilter] = useState<'all' | 'pending'>('all');
  const [page, setPage] = useState(1);
  const rows =
    filter === 'pending' ? modulePlan.filter((item) => item.status === 'Pendiente') : modulePlan;
  const pages = Math.ceil(rows.length / pageSize);
  return (
    <section aria-labelledby="plan-title">
      <div className="section-heading">
        <h2 id="plan-title">Construcción por etapas</h2>
        <div className="segmented" aria-label="Filtrar etapas">
          <button
            aria-pressed={filter === 'all'}
            onClick={() => {
              setFilter('all');
              setPage(1);
            }}
          >
            Todas
          </button>
          <button
            aria-pressed={filter === 'pending'}
            onClick={() => {
              setFilter('pending');
              setPage(1);
            }}
          >
            Pendientes
          </button>
        </div>
      </div>
      <DataTable
        caption="Plan de módulos del sistema"
        rows={rows.slice((page - 1) * pageSize, page * pageSize)}
        rowKey={(row) => row.phase}
        columns={[
          { key: 'name', title: 'Área de trabajo', render: (row) => row.name },
          { key: 'phase', title: 'Fase', render: (row) => row.phase },
          {
            key: 'status',
            title: 'Estado',
            render: (row) => (
              <StatusBadge tone={row.status === 'Disponible para revisión' ? 'success' : 'neutral'}>
                {row.status}
              </StatusBadge>
            ),
          },
        ]}
      />
      <div className="pagination">
        <span role="status">
          Página {page} de {pages} · {rows.length} etapas
        </span>
        <div className="button-group">
          <Button
            variant="secondary"
            aria-label="Página anterior"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </Button>
          <Button
            variant="secondary"
            aria-label="Página siguiente"
            disabled={page === pages}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </Button>
        </div>
      </div>
    </section>
  );
}
