import { lazy } from 'react';
import { Route, Routes } from 'react-router';
import type { InventoryRole } from '../../services/inventory';
import { NotFoundPage } from '../public/BasePages';
const Products = lazy(() =>
  import('./InventoryPages').then((m) => ({ default: m.InventoryProductsPage })),
);
const Lots = lazy(() => import('./InventoryPages').then((m) => ({ default: m.InventoryLotsPage })));
const Operations = lazy(() =>
  import('./InventoryPages').then((m) => ({ default: m.InventoryOperationsPage })),
);
const Consumptions = lazy(() =>
  import('./ConsumptionPages').then((m) => ({ default: m.ConsumptionsPage })),
);
const Pharmacy = lazy(() =>
  import('./ConsumptionPages').then((m) => ({ default: m.PharmacyRequestsPage })),
);
export default function InventoryRoutes({ role }: { role: InventoryRole }) {
  return (
    <Routes>
      <Route index element={<Products role={role} />} />
      <Route path="lotes" element={<Lots role={role} />} />
      {role === 'administrator' ? (
        <Route path="movimientos" element={<Operations />} />
      ) : (
        <Route path="solicitudes" element={<Pharmacy role={role} />} />
      )}
      {role === 'veterinarian' ? <Route path="consumos" element={<Consumptions />} /> : null}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
