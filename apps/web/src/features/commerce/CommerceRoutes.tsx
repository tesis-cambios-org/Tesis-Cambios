import { lazy } from 'react';
import { Routes, Route } from 'react-router';
import { NotFoundPage } from '../public/BasePages';
import { CashPage, SalesPage, SalePage, PendingChargesPage } from './CommercePages';
const Pos = lazy(() => import('./PosPage'));
export default function CommerceRoutes({ role }: { role: 'cashier' | 'administrator' }) {
  return (
    <Routes>
      <Route index element={<CashPage role={role} />} />
      <Route path="ventas" element={<SalesPage role={role} />} />
      <Route path="ventas/:id" element={<SalePage role={role} />} />
      {role === 'cashier' ? (
        <>
          <Route path="venta" element={<Pos />} />
          <Route path="pendientes" element={<PendingChargesPage />} />
        </>
      ) : null}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
