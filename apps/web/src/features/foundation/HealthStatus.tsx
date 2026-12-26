import { useEffect, useState } from 'react';
import type { Health } from '@el-flaco/contracts';
import { Button } from '../../components/ui/Button';
import { LoadingState, Notice, StatusBadge } from '../../components/ui/Feedback';
import { healthService } from '../../services/health';

type State =
  { status: 'loading' } | { status: 'ready'; data: Health } | { status: 'error'; message: string };
export function HealthStatus() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    healthService
      .check(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ status: 'ready', data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setState({
            status: 'error',
            message: error instanceof Error ? error.message : 'No se pudo consultar el servicio.',
          });
      });
    return () => controller.abort();
  }, [attempt]);
  return (
    <section className="health-status" aria-labelledby="health-title">
      <div className="section-heading">
        <h2 id="health-title">Conexión del sistema</h2>
        <Button
          variant="secondary"
          disabled={state.status === 'loading'}
          onClick={() => {
            setState({ status: 'loading' });
            setAttempt((value) => value + 1);
          }}
        >
          Volver a comprobar
        </Button>
      </div>
      {state.status === 'loading' ? <LoadingState>Consultando el servicio…</LoadingState> : null}
      {state.status === 'error' ? <Notice tone="error">{state.message}</Notice> : null}
      {state.status === 'ready' ? (
        <div className="health-result">
          <StatusBadge tone={state.data.mode === 'demonstration' ? 'warning' : 'success'}>
            {state.data.mode === 'demonstration' ? 'Respuesta de demostración' : 'API disponible'}
          </StatusBadge>
          <p>
            {state.data.mode === 'demonstration'
              ? 'Datos locales de referencia; no se consultó el servidor.'
              : 'La interfaz recibió una respuesta válida de la API.'}{' '}
            {state.data.dependencies.database === 'ready'
              ? 'PostgreSQL está conectado.'
              : state.data.dependencies.database === 'unavailable'
                ? 'PostgreSQL no está disponible.'
                : 'PostgreSQL todavía no está conectado.'}
          </p>
        </div>
      ) : null}
    </section>
  );
}
