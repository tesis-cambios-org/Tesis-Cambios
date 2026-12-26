import { useState } from 'react';
import { ArrowRight, Stethoscope, Wallet, Settings2, HeartHandshake } from 'lucide-react';
import { Link } from 'react-router';
import { PageBanner } from '../../components/PageBanner';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { ReferenceForm } from './ReferenceForm';
import { ModuleTable } from './ModuleTable';
import { HealthStatus } from './HealthStatus';

const spaces = [
  {
    to: '/base/propietario',
    Icon: HeartHandshake,
    name: 'Portal del propietario',
    description: 'Una continuación cercana del portal público.',
  },
  {
    to: '/base/veterinario',
    Icon: Stethoscope,
    name: 'Panel veterinario',
    description: 'Un espacio de trabajo centrado en la atención.',
  },
  {
    to: '/base/caja',
    Icon: Wallet,
    name: 'Caja y ventas',
    description: 'Una estructura clara para las operaciones diarias.',
  },
  {
    to: '/base/administracion',
    Icon: Settings2,
    name: 'Administración',
    description: 'Organización y supervisión en un mismo entorno.',
  },
];
export default function FoundationPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  return (
    <>
      <PageBanner
        title="Una base común para cada experiencia."
        description="Identidad, navegación y componentes compartidos para construir El Flaco, paso a paso."
        variant="compact"
      />
      <div className="container section foundation-grid">
        <section aria-labelledby="spaces-title">
          <h2 id="spaces-title">Espacios de referencia</h2>
          <p className="muted measure">
            Estas vistas permiten revisar la estructura visual. No representan sesiones autenticadas
            ni contienen información clínica.
          </p>
          <div className="space-list">
            {spaces.map(({ to, Icon, name, description }) => (
              <Link to={to} key={to} className="space-link">
                <Icon size={23} strokeWidth={1.5} aria-hidden="true" />
                <div>
                  <h3>{name}</h3>
                  <p>{description}</p>
                </div>
                <ArrowRight size={20} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
        <aside className="foundation-note">
          <span className="status-badge">Fase 1 · Base técnica</span>
          <h2>Primero, una estructura sólida.</h2>
          <p>
            Los próximos módulos se construirán sobre estos controles, estilos y layouts. El portal
            público de la fase 2 ya está disponible desde el inicio.
          </p>
          <Button variant="secondary" onClick={() => setDialogOpen(true)}>
            Qué incluye esta entrega
          </Button>
        </aside>
      </div>
      <div className="container foundation-sections">
        <section className="section-rule" aria-labelledby="controls-title">
          <div className="section-intro">
            <h2 id="controls-title">Controles que hablan el mismo idioma</h2>
            <p>
              Campos claros, mensajes comprensibles y acciones consistentes en todas las pantallas.
            </p>
          </div>
          <ReferenceForm />
        </section>
        <div className="section-rule">
          <ModuleTable />
        </div>
        <div className="section-rule">
          <HealthStatus />
        </div>
      </div>
      <Dialog title="Base técnica · Fase 1" open={dialogOpen} onClose={() => setDialogOpen(false)}>
        <p>
          Incluye tipografía local, estilos compartidos, navegación adaptable, tres layouts,
          componentes accesibles y conexión de comprobación con la API.
        </p>
        <p>
          Autenticación, citas, gestión clínica, inventario y caja se implementarán en sus fases. No
          se guardan datos en estas vistas.
        </p>
        <Button onClick={() => setDialogOpen(false)}>Entendido</Button>
      </Dialog>
    </>
  );
}
