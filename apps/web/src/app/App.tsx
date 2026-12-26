import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { PortalLayout } from '../layouts/PortalLayout';
import { LoadingState } from '../components/ui/Feedback';
import { ContactPage, NotFoundPage } from '../features/public/BasePages';
import {
  AuthFormPage,
  VerifyEmailPage,
  ProtectedRoute,
  RoleEntryPage,
  SecurityPage,
  AcademicPolicyPage,
} from '../features/auth/AuthPages';
import { OwnerPreview } from '../features/foundation/OwnerPreview';
import HomePage from '../features/public/HomePage';
import {
  ServicesPage,
  ServiceDetailPage,
  TeamPage,
  VetDetailPage,
  BookingPendingPage,
} from '../features/public/CatalogPages';
import AboutPage from '../features/public/AboutPage';
import { updateMetadata } from './public-metadata';

const FoundationPage = lazy(() => import('../features/foundation/FoundationPage'));
const AdministrationRoutes = lazy(() => import('../features/administration/AdministrationRoutes'));
const PublicReviewsPage = lazy(() => import('../features/feedback/PublicReviews'));
const FeedbackList = lazy(() =>
  import('../features/feedback/FeedbackPages').then((m) => ({ default: m.FeedbackListPage })),
);
const FeedbackDetail = lazy(() =>
  import('../features/feedback/FeedbackPages').then((m) => ({ default: m.FeedbackDetailPage })),
);
const InventoryRoutes = lazy(() => import('../features/inventory/InventoryRoutes'));
const CommerceRoutes = lazy(() => import('../features/commerce/CommerceRoutes'));
const OwnerSales = lazy(() =>
  import('../features/commerce/CommercePages').then((m) => ({ default: m.SalesPage })),
);
const OwnerSale = lazy(() =>
  import('../features/commerce/CommercePages').then((m) => ({ default: m.SalePage })),
);
const StaffActivationPage = lazy(() =>
  import('../features/administration/InvitationPages').then((m) => ({
    default: m.StaffActivationPage,
  })),
);
const OperationalLayout = lazy(() => import('../layouts/OperationalLayout'));
const OwnerOutlet = lazy(() => import('../features/owner/OwnerOutlet'));
const OwnerHome = lazy(() =>
  import('../features/owner/OwnerPages').then((module) => ({ default: module.OwnerHome })),
);
const PetsPage = lazy(() =>
  import('../features/owner/OwnerPages').then((module) => ({ default: module.PetsPage })),
);
const NotificationsPage = lazy(() =>
  import('../features/owner/OwnerPages').then((module) => ({ default: module.NotificationsPage })),
);
const PetFormPage = lazy(() =>
  import('../features/owner/OwnerForms').then((module) => ({ default: module.PetFormPage })),
);
const OwnerProfilePage = lazy(() =>
  import('../features/owner/OwnerForms').then((module) => ({ default: module.OwnerProfilePage })),
);
const PetDetailPage = lazy(() => import('../features/owner/PetDetailPage'));
const BookingForm = lazy(() => import('../features/appointments/BookingForm'));
const ConsultationPage = lazy(() => import('../features/clinical/ConsultationPage'));
const ClinicalDashboard = lazy(() =>
  import('../features/clinical/ClinicalPages').then((m) => ({ default: m.ClinicalDashboard })),
);
const ClinicalCalendar = lazy(() =>
  import('../features/clinical/ClinicalPages').then((m) => ({ default: m.ClinicalCalendar })),
);
const ClinicalPatients = lazy(() =>
  import('../features/clinical/ClinicalPages').then((m) => ({ default: m.ClinicalPatients })),
);
const ClinicalPatient = lazy(() =>
  import('../features/clinical/ClinicalPages').then((m) => ({ default: m.ClinicalPatient })),
);
const PublishedClinicalPage = lazy(() =>
  import('../features/clinical/ClinicalPages').then((m) => ({ default: m.PublishedClinicalPage })),
);
const AppointmentDetail = lazy(() => import('../features/appointments/AppointmentDetail'));
const AppointmentsPage = lazy(() =>
  import('../features/appointments/AppointmentPages').then((module) => ({
    default: module.AppointmentsPage,
  })),
);

function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    updateMetadata(pathname);
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [pathname]);
  return null;
}

export function App() {
  return (
    <Suspense
      fallback={
        <main className="container section" id="main-content" tabIndex={-1}>
          <LoadingState>Cargando vista…</LoadingState>
        </main>
      }
    >
      <RouteEffects />
      <Routes>
        <Route element={<PortalLayout />}>
          <Route index element={<HomePage />} />
          <Route path="base" element={<FoundationPage />} />
          <Route path="servicios" element={<ServicesPage />} />
          <Route path="servicios/:slug" element={<ServiceDetailPage />} />
          <Route path="equipo" element={<TeamPage />} />
          <Route path="equipo/:slug" element={<VetDetailPage />} />
          <Route path="nosotros" element={<AboutPage />} />
          <Route path="agendar" element={<BookingPendingPage />} />
          <Route path="contacto" element={<ContactPage />} />
          <Route path="acceso" element={<AuthFormPage key="login" kind="login" />} />
          <Route path="registro" element={<AuthFormPage key="register" kind="register" />} />
          <Route
            path="recuperar-contrasena"
            element={<AuthFormPage key="forgot" kind="forgot" />}
          />
          <Route
            path="restablecer-contrasena"
            element={<AuthFormPage key="reset" kind="reset" />}
          />
          <Route path="verificar-correo" element={<VerifyEmailPage />} />
          <Route
            path="personal/activacion"
            element={
              <ProtectedRoute role="owner">
                <StaffActivationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="seguridad"
            element={
              <ProtectedRoute>
                <SecurityPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="propietario"
            element={
              <ProtectedRoute role="owner">
                <OwnerOutlet />
              </ProtectedRoute>
            }
          >
            <Route index element={<OwnerHome />} />
            <Route path="opiniones" element={<FeedbackList role="owner" />} />
            <Route path="opiniones/:id" element={<FeedbackDetail role="owner" />} />
            <Route path="mascotas" element={<PetsPage />} />
            <Route path="mascotas/nueva" element={<PetFormPage />} />
            <Route path="mascotas/:id" element={<PetDetailPage />} />
            <Route path="mascotas/:id/editar" element={<PetFormPage />} />
            <Route
              path="mascotas/:id/registros/payments"
              element={<Navigate to="/propietario/pagos" replace />}
            />
            <Route path="mascotas/:id/registros/:section" element={<PublishedClinicalPage />} />
            <Route path="perfil" element={<OwnerProfilePage />} />
            <Route path="notificaciones" element={<NotificationsPage />} />
            <Route path="citas" element={<AppointmentsPage />} />
            <Route path="citas/nueva" element={<BookingForm />} />
            <Route path="citas/:id" element={<AppointmentDetail />} />
            <Route path="pagos" element={<OwnerSales role="owner" />} />
            <Route path="pagos/:id" element={<OwnerSale role="owner" />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
          <Route path="privacidad" element={<AcademicPolicyPage privacy />} />
          <Route path="opiniones" element={<PublicReviewsPage />} />
          <Route path="terminos" element={<AcademicPolicyPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        <Route
          path="veterinario"
          element={
            <ProtectedRoute role="veterinarian">
              <RoleEntryPage role="veterinarian">
                <ClinicalDashboard />
              </RoleEntryPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="veterinario/agenda"
          element={
            <ProtectedRoute role="veterinarian">
              <RoleEntryPage role="veterinarian">
                <ClinicalCalendar />
              </RoleEntryPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="veterinario/pacientes"
          element={
            <ProtectedRoute role="veterinarian">
              <RoleEntryPage role="veterinarian">
                <ClinicalPatients />
              </RoleEntryPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="veterinario/pacientes/:id"
          element={
            <ProtectedRoute role="veterinarian">
              <RoleEntryPage role="veterinarian">
                <ClinicalPatient />
              </RoleEntryPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="veterinario/consultas/:id"
          element={
            <ProtectedRoute role="veterinarian">
              <RoleEntryPage role="veterinarian">
                <ConsultationPage />
              </RoleEntryPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="veterinario/citas"
          element={
            <ProtectedRoute role="veterinarian">
              <RoleEntryPage role="veterinarian">
                <AppointmentsPage staff />
              </RoleEntryPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="veterinario/citas/:id"
          element={
            <ProtectedRoute role="veterinarian">
              <RoleEntryPage role="veterinarian">
                <AppointmentDetail staff />
              </RoleEntryPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="veterinario/*"
          element={
            <ProtectedRoute role="veterinarian">
              <RoleEntryPage role="veterinarian">
                <NotFoundPage />
              </RoleEntryPage>
            </ProtectedRoute>
          }
        />
        {(['veterinarian', 'cashier'] as const).map((role) => (
          <Route
            key={role}
            path={(role === 'veterinarian' ? 'veterinario' : 'caja') + '/inventario/*'}
            element={
              <ProtectedRoute role={role}>
                <RoleEntryPage role={role}>
                  <InventoryRoutes role={role} />
                </RoleEntryPage>
              </ProtectedRoute>
            }
          />
        ))}
        <Route
          path="caja/*"
          element={
            <ProtectedRoute role="cashier">
              <RoleEntryPage role="cashier">
                <CommerceRoutes role="cashier" />
              </RoleEntryPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="administracion/*"
          element={
            <ProtectedRoute role="administrator">
              <RoleEntryPage role="administrator">
                <AdministrationRoutes />
              </RoleEntryPage>
            </ProtectedRoute>
          }
        />
        <Route element={<PortalLayout owner />}>
          <Route path="base/propietario/*" element={<OwnerPreview />} />
        </Route>
        <Route path="base/veterinario/*" element={<OperationalLayout role="veterinarian" />} />
        <Route path="base/caja/*" element={<OperationalLayout role="cashier" />} />
        <Route path="base/administracion/*" element={<OperationalLayout role="administrator" />} />
      </Routes>
    </Suspense>
  );
}
