import { Link } from 'react-router';

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link to="/" className={`brand ${inverse ? 'brand--inverse' : ''}`} title="Ir al inicio">
      <span className="brand__mark" aria-hidden="true" />
      <span>
        <strong>El Flaco</strong>
        <small>Clínica y Farmacia Veterinaria</small>
      </span>
    </Link>
  );
}
