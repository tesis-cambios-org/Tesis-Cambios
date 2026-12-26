import { useEffect, useState, useCallback } from 'react';
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{
    data?: T;
    error?: string;
    loading: boolean;
    source?: unknown;
    revision?: number;
  }>({ loading: true });
  const reload = useCallback(() => setRevision((v) => v + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, source: load, revision });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({
            error: error instanceof Error ? error.message : 'No se pudieron cargar los datos.',
            loading: false,
            source: load,
            revision,
          });
      });
    return () => controller.abort();
  }, [load, revision]);
  return {
    ...state,
    loading: state.source !== load || state.revision !== revision || state.loading,
    reload,
  };
}
