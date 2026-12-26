import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main className="container section error-screen">
          <h1>No pudimos mostrar esta página</h1>
          <p>
            Recarga la página para volver a intentarlo. Si el problema continúa, regresa más tarde.
          </p>
          <button className="button button--primary" onClick={() => window.location.reload()}>
            Recargar página
          </button>
        </main>
      );
    return this.props.children;
  }
}
