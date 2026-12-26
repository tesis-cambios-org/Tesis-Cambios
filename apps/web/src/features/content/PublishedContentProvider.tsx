import { useCallback, type ReactNode } from 'react';
import { contentService } from '../../services/content';
import { useResource } from '../owner/use-resource';
import { PublishedContentContext, usePublishedContent } from './context';
import { Notice } from '../../components/ui/Feedback';
import { Button } from '../../components/ui/Button';
export function PublishedContentProvider({ children }: { children: ReactNode }) {
  const r = useResource(useCallback((signal: AbortSignal) => contentService.published(signal), []));
  return (
    <PublishedContentContext.Provider
      value={{ items: r.data?.items ?? [], error: r.error, reload: r.reload }}
    >
      {children}
    </PublishedContentContext.Provider>
  );
}
export function PublishedContentStatus() {
  const r = usePublishedContent();
  return r.error ? (
    <div className="container">
      <Notice tone="error">
        No pudimos comprobar los textos publicados. Se muestran las propuestas de demostración y los
        datos de contacto pendientes.{' '}
        <Button variant="secondary" onClick={r.reload}>
          Reintentar contenido
        </Button>
      </Notice>
    </div>
  ) : null;
}
