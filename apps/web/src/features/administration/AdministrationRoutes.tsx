import { lazy } from 'react';
import { Route, Routes, useParams } from 'react-router';
import { catalogKindSchema } from '@el-flaco/contracts';
import { NotFoundPage } from '../public/BasePages';
const Home = lazy(() => import('./AdminPages').then((m) => ({ default: m.AdminHome })));
const Audit = lazy(() => import('./AdminPages').then((m) => ({ default: m.AdminAuditPage })));
const Accounts = lazy(() => import('./AccountPages').then((m) => ({ default: m.AccountsPage })));
const Pets = lazy(() => import('./AccountPages').then((m) => ({ default: m.AdminPetsPage })));
const Invitations = lazy(() =>
  import('./InvitationPages').then((m) => ({ default: m.InvitationsPage })),
);
const Schedule = lazy(() => import('./SchedulePage'));
const Catalog = lazy(() => import('./CatalogPage'));
const Inventory = lazy(() => import('../inventory/InventoryRoutes'));
const Commerce = lazy(() => import('../commerce/CommerceRoutes'));
const Reports = lazy(() => import('../reporting/ReportsPage'));
const Content = lazy(() => import('../content/ContentPage'));
const FeedbackList = lazy(() =>
  import('../feedback/FeedbackPages').then((m) => ({ default: m.FeedbackListPage })),
);
const FeedbackDetail = lazy(() =>
  import('../feedback/FeedbackPages').then((m) => ({ default: m.FeedbackDetailPage })),
);
function CatalogRoute() {
  const { kind } = useParams();
  const parsed = catalogKindSchema.safeParse(kind);
  return parsed.success ? <Catalog key={parsed.data} kind={parsed.data} /> : <NotFoundPage />;
}
export default function AdministrationRoutes() {
  return (
    <Routes>
      <Route index element={<Home />} />
      <Route path="personal" element={<Accounts key="staff" scope="staff" />} />
      <Route path="propietarios" element={<Accounts key="owners" scope="owners" />} />
      <Route path="mascotas" element={<Pets />} />
      <Route path="invitaciones" element={<Invitations />} />
      <Route path="horarios/:id" element={<Schedule />} />
      <Route path="catalogos/:kind" element={<CatalogRoute />} />
      <Route path="auditoria" element={<Audit />} />
      <Route path="inventario/*" element={<Inventory role="administrator" />} />
      <Route path="caja/*" element={<Commerce role="administrator" />} />
      <Route path="reportes" element={<Reports />} />
      <Route path="contenido" element={<Content />} />
      <Route path="opiniones" element={<FeedbackList role="administrator" />} />
      <Route path="opiniones/:id" element={<FeedbackDetail role="administrator" />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
