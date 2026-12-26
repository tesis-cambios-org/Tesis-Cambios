import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import {
  Eye,
  EyeOff,
  ArrowRight,
  Mail,
  LogOut,
  ShieldCheck,
  LockKeyhole,
  Menu,
  X,
} from 'lucide-react';
import {
  registerSchema,
  signInSchema,
  emailRequestSchema,
  resetPasswordSchema,
  type Role,
} from '@el-flaco/contracts';
import { PageBanner } from '../../components/PageBanner';
import { Button, ButtonLink } from '../../components/ui/Button';
import { FormField } from '../../components/ui/FormField';
import { Notice, LoadingState, EmptyState } from '../../components/ui/Feedback';
import { AuthError, authService, roleHome } from '../../services/auth';
import { useAuth } from './context';
import { Brand } from '../../components/Brand';
import { roleLabels } from '../../app/navigation';
import { initialLinkToken, observeLinkToken } from './link-token';

function PasswordField({
  name,
  label,
  error,
  hint,
  autoComplete = 'new-password',
}: {
  name: string;
  label: string;
  error?: string;
  hint?: string;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-field">
      <FormField
        id={name}
        name={name}
        label={label}
        error={error}
        hint={hint}
        type={visible ? 'text' : 'password'}
        required
        maxLength={128}
        autoComplete={autoComplete}
        trailingControl={
          <button
            className="password-toggle"
            type="button"
            onClick={() => setVisible((value) => !value)}
            aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${label.toLowerCase()}`}
          >
            {visible ? (
              <EyeOff size={19} aria-hidden="true" />
            ) : (
              <Eye size={19} aria-hidden="true" />
            )}
          </button>
        }
      />
    </div>
  );
}
const formCopy = {
  login: {
    title: 'Iniciar sesión',
    description: 'Tu cuenta, un paso más cerca del cuidado de tus mascotas.',
    button: 'Iniciar sesión',
  },
  register: {
    title: 'Crea tu cuenta de propietario',
    description: 'Regístrate y verifica tu correo para acceder a tu espacio personal.',
    button: 'Crear mi cuenta',
  },
  forgot: {
    title: 'Recupera tu acceso',
    description: 'Te ayudamos a crear una nueva contraseña.',
    button: 'Enviar enlace de recuperación',
  },
  reset: {
    title: 'Crea una nueva contraseña',
    description: 'Elige una frase que puedas recordar y que sea difícil de adivinar.',
    button: 'Actualizar contraseña',
  },
};
type FormKind = keyof typeof formCopy;
export function AuthFormPage({ kind }: { kind: FormKind }) {
  const { state, changed, refresh } = useAuth();
  const location = useLocation();
  const returnPath = (role: Role) => {
    const from: unknown = location.state?.from;
    return role === 'owner' &&
      typeof from === 'string' &&
      (/^\/propietario\/citas\/nueva(?:\?[^#]*)?$/.test(from) || from === '/personal/activacion')
      ? from
      : roleHome[role];
  };
  const navigate = useNavigate();
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showResend, setShowResend] = useState(false);
  const [token, setToken] = useState(initialLinkToken);
  const copy = formCopy[kind];
  useEffect(() => {
    if (kind !== 'reset') return;
    return observeLinkToken((next) => {
      setToken(next);
      setMessage('');
      setSuccess(false);
      setErrors({});
    });
  }, [kind]);
  if (state.status === 'authenticated' && (kind === 'login' || kind === 'register'))
    return <Navigate to={returnPath(state.user.role)} replace />;
  const unavailable = state.status === 'unavailable' || state.status === 'error';
  function focusError(fields: Record<string, string[]>) {
    requestAnimationFrame(() => {
      const first = Object.keys(fields)[0];
      if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setErrors({});
    setMessage('');
    setSuccess(false);
    setShowResend(false);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    let input: unknown;
    if (kind === 'register')
      input = {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone,
        birthDate: data.birthDate,
        password: data.password,
        acceptTerms: data.acceptTerms === 'on',
      };
    else if (kind === 'login')
      input = { email: data.email, password: data.password, rememberMe: false };
    else if (kind === 'forgot') input = { email: data.email };
    else input = { token, newPassword: data.newPassword };
    const schema =
      kind === 'register'
        ? registerSchema
        : kind === 'login'
          ? signInSchema
          : kind === 'forgot'
            ? emailRequestSchema
            : resetPasswordSchema;
    const parsed = schema.safeParse(input);
    const fields: Record<string, string[]> = {};
    if (!parsed.success)
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        (fields[key] ??= []).push(issue.message);
      }
    if (
      (kind === 'register' && data.password !== data.confirmPassword) ||
      (kind === 'reset' && data.newPassword !== data.confirmPassword)
    )
      fields.confirmPassword = ['Las contraseñas no coinciden.'];
    if (Object.keys(fields).length) {
      setErrors(fields);
      setMessage('Revisa los campos indicados antes de continuar.');
      focusError(fields);
      return;
    }
    if (!parsed.success) return;
    setBusy(true);
    try {
      if (kind === 'login') {
        await authService.signIn(parsed.data);
        const session = await changed();
        if (session?.status === 'authenticated')
          navigate(returnPath(session.user.role), { replace: true });
        else throw new Error('No pudimos confirmar la sesión. Vuelve a intentar.');
      } else {
        const result =
          kind === 'register'
            ? await authService.register(parsed.data)
            : kind === 'forgot'
              ? await authService.forgot(String(data.email))
              : await authService.reset(parsed.data);
        setMessage(result.message);
        setSuccess(true);
        form.current?.reset();
        if (kind === 'reset') await changed();
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No pudimos completar la solicitud.');
      if (error instanceof AuthError) {
        setErrors(error.fields);
        focusError(error.fields);
        setShowResend(error.code === 'EMAIL_NOT_VERIFIED');
      }
    } finally {
      setBusy(false);
    }
  }
  async function resend() {
    const email = String(new FormData(form.current!).get('email') ?? '');
    setBusy(true);
    try {
      const result = await authService.resend(email);
      setSuccess(true);
      setMessage(result.message);
      setShowResend(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo solicitar el mensaje.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageBanner title={copy.title} description={copy.description} variant="compact" />
      <section
        className={`container section auth-section ${kind === 'register' ? 'auth-section--register' : ''}`}
      >
        <div className="auth-card">
          <span className="eyebrow">
            <LockKeyhole size={15} aria-hidden="true" /> Tu acceso a El Flaco
          </span>
          {unavailable ? (
            <Notice tone="error">
              {state.message}
              <Button variant="secondary" onClick={() => void refresh()}>
                Volver a comprobar
              </Button>
            </Notice>
          ) : null}
          {kind === 'reset' && !token ? (
            <EmptyState
              title="Necesitas un enlace de recuperación"
              action={<ButtonLink to="/recuperar-contrasena">Solicitar otro enlace</ButtonLink>}
            >
              Abre el enlace del mensaje de recuperación para crear una nueva contraseña.
            </EmptyState>
          ) : (
            <form ref={form} onSubmit={(event) => void submit(event)} noValidate aria-busy={busy}>
              {message ? (
                <div className="auth-message" tabIndex={-1}>
                  <Notice tone={success ? 'success' : 'error'}>{message}</Notice>
                </div>
              ) : null}
              <div className="auth-fields">
                {kind === 'register' ? (
                  <>
                    <FormField
                      id="firstName"
                      name="firstName"
                      label="Nombres"
                      required
                      autoComplete="given-name"
                      maxLength={80}
                      error={errors.firstName?.[0]}
                    />
                    <FormField
                      id="lastName"
                      name="lastName"
                      label="Apellidos"
                      required
                      autoComplete="family-name"
                      maxLength={100}
                      error={errors.lastName?.[0]}
                    />
                  </>
                ) : null}
                {kind !== 'reset' ? (
                  <div className="auth-full">
                    <FormField
                      id="email"
                      name="email"
                      label="Correo electrónico"
                      type="email"
                      required
                      autoComplete="email"
                      inputMode="email"
                      maxLength={254}
                      error={errors.email?.[0]}
                    />
                  </div>
                ) : null}
                {kind === 'register' ? (
                  <>
                    <FormField
                      id="phone"
                      name="phone"
                      label="Teléfono"
                      type="tel"
                      inputMode="tel"
                      required
                      autoComplete="tel"
                      maxLength={25}
                      error={errors.phone?.[0]}
                    />
                    <FormField
                      id="birthDate"
                      name="birthDate"
                      label="Fecha de nacimiento"
                      type="date"
                      required
                      autoComplete="bday"
                      error={errors.birthDate?.[0]}
                    />
                  </>
                ) : null}
                {kind !== 'forgot' ? (
                  <div className="auth-full">
                    <PasswordField
                      name={kind === 'reset' ? 'newPassword' : 'password'}
                      label={kind === 'login' ? 'Contraseña' : 'Nueva contraseña'}
                      hint={
                        kind === 'login'
                          ? undefined
                          : 'De 15 a 128 caracteres. Se permiten espacios y frases.'
                      }
                      autoComplete={kind === 'login' ? 'current-password' : 'new-password'}
                      error={errors[kind === 'reset' ? 'newPassword' : 'password']?.[0]}
                    />
                  </div>
                ) : null}
                {kind === 'register' || kind === 'reset' ? (
                  <div className="auth-full">
                    <PasswordField
                      name="confirmPassword"
                      label="Confirmar contraseña"
                      error={errors.confirmPassword?.[0]}
                    />
                  </div>
                ) : null}
              </div>
              {kind === 'register' ? (
                <div className="auth-consent">
                  <div>
                    <input
                      id="acceptTerms"
                      name="acceptTerms"
                      type="checkbox"
                      required
                      aria-invalid={errors.acceptTerms ? true : undefined}
                      aria-describedby={errors.acceptTerms ? 'acceptTerms-error' : 'academic-terms'}
                    />
                    <label htmlFor="acceptTerms">
                      Acepto las condiciones del prototipo académico.
                    </label>
                  </div>
                  <p id="academic-terms">
                    Lee las{' '}
                    <Link to="/terminos" target="_blank" rel="noopener">
                      condiciones
                    </Link>{' '}
                    y la{' '}
                    <Link to="/privacidad" target="_blank" rel="noopener">
                      información de privacidad
                    </Link>{' '}
                    (se abren en otra pestaña). Utiliza únicamente datos de prueba.
                  </p>
                  {errors.acceptTerms ? (
                    <p id="acceptTerms-error" className="field-error">
                      {errors.acceptTerms[0]}
                    </p>
                  ) : null}
                </div>
              ) : null}
              <Button type="submit" disabled={busy || unavailable || state.status === 'loading'}>
                {busy ? 'Procesando…' : copy.button}
                <ArrowRight size={17} aria-hidden="true" />
              </Button>
              {showResend ? (
                <Button variant="secondary" disabled={busy} onClick={() => void resend()}>
                  Solicitar otro enlace de verificación
                </Button>
              ) : null}
              {kind === 'login' ? (
                <div className="auth-links">
                  <Link to="/recuperar-contrasena">Olvidé mi contraseña</Link>
                  <span>
                    ¿Aún no tienes cuenta? <Link to="/registro">Regístrate</Link>
                  </span>
                </div>
              ) : (
                <p className="auth-return">
                  <Link to="/acceso">Volver a iniciar sesión</Link>
                </p>
              )}
            </form>
          )}
        </div>
        <aside className="auth-aside">
          <Mail size={26} aria-hidden="true" />
          <h2>
            {kind === 'register'
              ? 'Un espacio que empieza contigo.'
              : 'Te acompañamos en el acceso.'}
          </h2>
          <p>
            {kind === 'register'
              ? 'Verifica tu correo antes de gestionar tus mascotas y solicitar citas.'
              : 'Los enlaces de verificación y recuperación caducan a los 30 minutos y solo pueden usarse una vez.'}
          </p>
          <p className="auth-development">
            Entorno académico. Utiliza únicamente datos de prueba.
            {(state.status === 'anonymous' || state.status === 'authenticated') &&
            state.emailDelivery === 'local'
              ? ' Los mensajes se guardan en el buzón de desarrollo y no se envían a direcciones reales.'
              : ''}
          </p>
          {kind !== 'register' ? (
            <Link className="text-link" to="/verificar-correo">
              Necesito verificar mi correo <ArrowRight size={17} aria-hidden="true" />
            </Link>
          ) : null}
        </aside>
      </section>
    </>
  );
}

export function VerifyEmailPage() {
  const { state } = useAuth();
  const [token, setToken] = useState(initialLinkToken);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);
  const [showResend, setShowResend] = useState(!token);
  useEffect(
    () =>
      observeLinkToken((next) => {
        setToken(next);
        setMessage('');
        setSuccess(false);
        setShowResend(false);
      }),
    [],
  );
  async function verify() {
    setBusy(true);
    setSuccess(false);
    try {
      const result = await authService.verify(token);
      setMessage(result.message);
      setSuccess(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo verificar el correo.');
    } finally {
      setBusy(false);
    }
  }
  async function resend(event: FormEvent) {
    event.preventDefault();
    const result = emailRequestSchema.safeParse({ email });
    if (!result.success) {
      setSuccess(false);
      setMessage('Escribe un correo válido.');
      return;
    }
    setBusy(true);
    try {
      const response = await authService.resend(result.data.email);
      setMessage(response.message);
      setSuccess(true);
    } catch (error) {
      setSuccess(false);
      setMessage(error instanceof Error ? error.message : 'No se pudo solicitar el mensaje.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageBanner
        title="Verifica tu correo electrónico"
        description="Confirma que este correo te pertenece antes de entrar al portal."
        variant="compact"
      />
      <section className="container section auth-single">
        <div className="auth-card">
          <Mail size={30} className="auth-mark" aria-hidden="true" />
          {message ? <Notice tone={success ? 'success' : 'error'}>{message}</Notice> : null}
          {token && !showResend ? (
            <>
              <h2>{success ? 'Correo confirmado' : 'Tu enlace está listo para comprobarse'}</h2>
              <p>
                La confirmación se realiza al pulsar el botón. Abrir esta página por sí solo no
                verifica tu cuenta.
              </p>
              {!success ? (
                <>
                  <Button disabled={busy} onClick={() => void verify()}>
                    {busy ? 'Comprobando…' : 'Confirmar mi correo'}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setShowResend(true);
                      setMessage('');
                      setSuccess(false);
                    }}
                  >
                    Solicitar otro enlace
                  </Button>
                </>
              ) : (
                <ButtonLink to="/acceso">Iniciar sesión</ButtonLink>
              )}
            </>
          ) : (
            <>
              <h2>Revisa tu mensaje de verificación.</h2>
              <p>
                Abre el enlace que recibiste. Si necesitas otro, escribe el correo de tu cuenta.
              </p>
              <form onSubmit={(event) => void resend(event)} noValidate>
                <FormField
                  id="verifyEmail"
                  label="Correo electrónico"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  autoComplete="email"
                />
                <Button type="submit" disabled={busy}>
                  {busy ? 'Solicitando…' : 'Solicitar enlace de verificación'}
                </Button>
              </form>
            </>
          )}
          <p className="auth-return">
            <Link to="/acceso">Volver al acceso</Link>
          </p>
          {(state.status === 'anonymous' || state.status === 'authenticated') &&
          state.emailDelivery === 'local' ? (
            <p className="auth-development">
              En este entorno los mensajes se consultan en el buzón de desarrollo.
            </p>
          ) : null}
        </div>
      </section>
    </>
  );
}

export function ProtectedRoute({ role, children }: { role?: Role; children: React.ReactNode }) {
  const { state, refresh } = useAuth();
  const location = useLocation();
  const [check, setCheck] = useState<{
    key: string;
    status: 'ready' | 'error';
    message?: string;
  }>();
  useEffect(() => {
    if (state.status !== 'authenticated' || !role || state.user.role !== role) return;
    const controller = new AbortController();
    authService
      .access(role, controller.signal)
      .then(() => {
        if (!controller.signal.aborted) setCheck({ key: role, status: 'ready' });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setCheck({
            key: role,
            status: 'error',
            message: error instanceof Error ? error.message : 'No se pudo comprobar el permiso.',
          });
      });
    return () => controller.abort();
  }, [role, state]);
  if (state.status === 'anonymous')
    return <Navigate to="/acceso" state={{ from: location.pathname + location.search }} replace />;
  let feedback: React.ReactNode;
  if (state.status === 'loading')
    feedback = (
      <div className="container section">
        <LoadingState>Comprobando tu sesión…</LoadingState>
      </div>
    );
  else if (state.status === 'unavailable' || state.status === 'error')
    feedback = (
      <div className="container section">
        <Notice tone="error">{state.message}</Notice>
        <Button onClick={() => void refresh()}>Reintentar comprobación</Button>
      </div>
    );
  else if (role && state.user.role !== role)
    feedback = (
      <>
        <PageBanner
          title="No tienes acceso a este espacio"
          description="Tu cuenta tiene un rol diferente."
          variant="compact"
        />
        <div className="container section">
          <ButtonLink to={roleHome[state.user.role]}>Ir a mi espacio</ButtonLink>
        </div>
      </>
    );
  else if (role && (!check || check.key !== role))
    feedback = (
      <div className="container section">
        <LoadingState>Comprobando permisos en el servidor…</LoadingState>
      </div>
    );
  else if (check?.status === 'error')
    feedback = (
      <div className="container section">
        <Notice tone="error">{check.message}</Notice>
        <Button onClick={() => void refresh()}>Volver a comprobar</Button>
      </div>
    );
  if (feedback)
    return role && role !== 'owner' ? (
      <main id="main-content" tabIndex={-1}>
        {feedback}
      </main>
    ) : (
      feedback
    );
  return children;
}

export function RoleEntryPage({ role, children }: { role: Role; children?: React.ReactNode }) {
  const { state } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [role]);
  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [open]);
  const content = (
    <>
      <p className="eyebrow">Acceso verificado · {roleLabels[role]}</p>
      <h1>{role === 'owner' ? 'Tu espacio en El Flaco' : roleLabels[role]}</h1>
      <p>
        Hola, {state.status === 'authenticated' ? state.user.displayName : ''}. Tu sesión y tu
        permiso han sido comprobados en el servidor.
      </p>
      <div className="role-entry-note">
        <ShieldCheck size={26} aria-hidden="true" />
        <div>
          <h2>Tu acceso ya está preparado.</h2>
          <p>
            {role === 'owner'
              ? 'El portal del propietario se desarrollará en la fase 4.'
              : 'Las herramientas operativas se habilitarán en las fases de su módulo.'}{' '}
            Por ahora puedes revisar y cerrar las sesiones de tu cuenta.
          </p>
          <ButtonLink to="/seguridad" variant="secondary">
            Gestionar mis sesiones
          </ButtonLink>
        </div>
      </div>
    </>
  );
  if (role === 'owner') return <div className="container section role-entry">{content}</div>;
  return (
    <div className={`operational-shell ${open ? 'operational-shell--open' : ''}`}>
      <a className="skip-link" href="#main-content">
        Saltar al contenido
      </a>
      <aside className="operational-sidebar" id="account-operational-navigation">
        <Brand inverse />
        <p className="operational-role">{roleLabels[role]}</p>
        <nav aria-label="Acceso del personal">
          <Link
            to={roleHome[role]}
            className={location.pathname === roleHome[role] ? 'active' : undefined}
            aria-current={location.pathname === roleHome[role] ? 'page' : undefined}
            onClick={() => setOpen(false)}
          >
            Mi espacio
          </Link>
          {role === 'veterinarian' ? (
            <>
              {(
                [
                  ['/veterinario/agenda', 'Agenda'],
                  ['/veterinario/pacientes', 'Pacientes y expedientes'],
                  ['/veterinario/inventario', 'Farmacia e insumos'],
                ] as const
              ).map(([to, label]) => (
                <Link
                  key={to}
                  to={to}
                  className={location.pathname.startsWith(to) ? 'active' : undefined}
                  aria-current={location.pathname.startsWith(to) ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  {label}
                </Link>
              ))}
              <Link
                to="/veterinario/citas"
                className={
                  location.pathname.startsWith('/veterinario/citas') ? 'active' : undefined
                }
                aria-current={
                  location.pathname.startsWith('/veterinario/citas') ? 'page' : undefined
                }
                onClick={() => setOpen(false)}
              >
                Solicitudes y citas
              </Link>
            </>
          ) : null}
          {role === 'administrator'
            ? [
                ['/administracion/personal', 'Personal'],
                ['/administracion/invitaciones', 'Altas de personal'],
                ['/administracion/propietarios', 'Propietarios'],
                ['/administracion/mascotas', 'Mascotas'],
                ['/administracion/catalogos/services', 'Servicios'],
                ['/administracion/catalogos/diagnoses', 'Diagnósticos'],
                ['/administracion/catalogos/specialties', 'Especialidades'],
                ['/administracion/catalogos/categories', 'Categorías'],
                ['/administracion/catalogos/products', 'Productos'],
                ['/administracion/inventario', 'Inventario y lotes'],
                ['/administracion/caja', 'Cajas y ventas'],
                ['/administracion/reportes', 'Reportes y supervisión'],
                ['/administracion/opiniones', 'Valoraciones y quejas'],
                ['/administracion/contenido', 'Contenido público'],
                ['/administracion/catalogos/suppliers', 'Proveedores'],
                ['/administracion/auditoria', 'Auditoría'],
              ].map(([to, label]) => (
                <Link
                  key={to}
                  to={to!}
                  className={location.pathname.startsWith(to!) ? 'active' : undefined}
                  aria-current={location.pathname.startsWith(to!) ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  {label}
                </Link>
              ))
            : null}
          {role === 'cashier'
            ? [
                ['/caja/pendientes', 'Atenciones sin cobrar'],
                ['/caja/venta', 'Nueva venta'],
                ['/caja/ventas', 'Historial de ventas'],
              ].map(([to, label]) => {
                const active = location.pathname === to || location.pathname.startsWith(to + '/');
                return (
                  <Link
                    key={to}
                    to={to!}
                    onClick={() => setOpen(false)}
                    className={active ? 'active' : undefined}
                    aria-current={active ? 'page' : undefined}
                  >
                    {label}
                  </Link>
                );
              })
            : null}
          {role === 'cashier' ? (
            <Link
              to="/caja/inventario"
              onClick={() => setOpen(false)}
              className={location.pathname.startsWith('/caja/inventario') ? 'active' : undefined}
              aria-current={location.pathname.startsWith('/caja/inventario') ? 'page' : undefined}
            >
              Farmacia y disponibilidad
            </Link>
          ) : null}
          <Link to="/seguridad" onClick={() => setOpen(false)}>
            Mis sesiones
          </Link>
          <Link to="/" onClick={() => setOpen(false)}>
            Portal público
          </Link>
        </nav>
      </aside>
      <header className="operational-header">
        <Button
          ref={toggle}
          className="operational-toggle"
          variant="quiet"
          aria-label={open ? 'Cerrar navegación operativa' : 'Abrir navegación operativa'}
          aria-expanded={open}
          aria-controls="account-operational-navigation"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </Button>
        {roleLabels[role]}
        <Link to="/seguridad">Mi cuenta</Link>
      </header>
      <main
        id="main-content"
        className="operational-workspace operational-main role-entry"
        tabIndex={-1}
      >
        <div key={state.status === 'authenticated' ? state.user.id : 'anonymous'}>
          {children ?? content}
        </div>
      </main>
    </div>
  );
}

export function SecurityPage() {
  const { state, changed } = useAuth();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<
    Awaited<ReturnType<typeof authService.sessions>>['sessions']
  >([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  async function load() {
    setLoading(true);
    setError('');
    try {
      setSessions((await authService.sessions()).sessions);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudieron cargar las sesiones.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    authService
      .sessions(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setSessions(result.sessions);
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setError(error instanceof Error ? error.message : 'No se pudieron cargar las sesiones.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);
  async function signOut() {
    setBusy(true);
    setError('');
    try {
      await authService.signOut();
      await changed();
      navigate('/acceso', { replace: true });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudo cerrar la sesión.');
    } finally {
      setBusy(false);
    }
  }
  async function revoke(id: string) {
    setBusy(true);
    setError('');
    try {
      const result = await authService.revoke(id);
      setMessage(result.message);
      await load();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudo cerrar la sesión.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageBanner
        title="Seguridad de tu cuenta"
        description="Revisa tus sesiones y cierra el acceso de otros dispositivos."
        variant="compact"
      />
      <section className="container section security-section">
        <div className="security-heading">
          <div>
            <span className="eyebrow">Sesiones activas</span>
            <h2>{state.status === 'authenticated' ? state.user.displayName : 'Tu cuenta'}</h2>
            <p>Solo puedes consultar y cerrar sesiones de tu propia cuenta.</p>
          </div>
          <Button variant="secondary" disabled={busy} onClick={() => void signOut()}>
            <LogOut size={17} aria-hidden="true" />
            Cerrar sesión
          </Button>
        </div>
        {error ? (
          <Notice tone="error">
            {error}
            <Button variant="secondary" onClick={() => void load()}>
              Reintentar
            </Button>
          </Notice>
        ) : null}
        {message ? <Notice tone="success">{message}</Notice> : null}
        {loading ? (
          <LoadingState>Cargando sesiones…</LoadingState>
        ) : sessions.length ? (
          <ul className="session-list">
            {sessions.map((session) => (
              <li key={session.id}>
                <div>
                  <h3>{session.current ? 'Este dispositivo' : 'Otro dispositivo'}</h3>
                  <p>
                    Inicio:{' '}
                    {new Intl.DateTimeFormat('es-NI', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                      timeZone: 'America/Managua',
                    }).format(new Date(session.createdAt))}
                  </p>
                  <p>
                    Válida hasta:{' '}
                    {new Intl.DateTimeFormat('es-NI', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                      timeZone: 'America/Managua',
                    }).format(new Date(session.expiresAt))}
                  </p>
                  <details>
                    <summary>Información del navegador</summary>
                    <p className="device-name">{session.device}</p>
                  </details>
                </div>
                {!session.current ? (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void revoke(session.id)}
                  >
                    Cerrar esta sesión
                  </Button>
                ) : (
                  <span className="status-badge">Sesión actual</span>
                )}
              </li>
            ))}
          </ul>
        ) : !error ? (
          <EmptyState title="No hay sesiones que mostrar">Vuelve a comprobar tu acceso.</EmptyState>
        ) : null}
        <Link
          className="text-link"
          to={state.status === 'authenticated' ? roleHome[state.user.role] : '/acceso'}
        >
          Volver a mi espacio <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </section>
    </>
  );
}

export function AcademicPolicyPage({ privacy = false }: { privacy?: boolean }) {
  return (
    <>
      <PageBanner
        title={privacy ? 'Privacidad del prototipo' : 'Condiciones del prototipo académico'}
        description="Información para utilizar el entorno de desarrollo con datos de prueba."
        variant="compact"
      />
      <article className="container section policy-page">
        <Notice>
          Contenido académico provisional. Las políticas institucionales definitivas requieren
          validación antes de cualquier uso real o publicación.
        </Notice>
        <h2>{privacy ? 'Qué guarda este entorno' : 'Uso del prototipo'}</h2>
        <p>
          {privacy
            ? 'El registro guarda nombres, apellidos, correo, teléfono, fecha de nacimiento y constancia de aceptación. El portal guarda perfiles y fotografías de mascotas, antecedentes declarados, citas, notificaciones y auditoría de cambios. El módulo veterinario guarda consultas, revisiones, recetas, prevención y resultados adjuntos de prueba; el propietario solo accede a los documentos publicados para sus mascotas. La contraseña se conserva mediante hash; estos datos y las sesiones se almacenan en el servidor. Utiliza únicamente información ficticia.'
            : 'Utiliza únicamente datos ficticios y una contraseña exclusiva para pruebas. Puedes crear una cuenta de propietario, verificar el correo, iniciar sesión, recuperar el acceso, gestionar sesiones y mantener perfiles de mascotas de prueba.'}
        </p>
        <h2>Mensajes y sesiones</h2>
        <p>
          Los mensajes del entorno local se guardan en un buzón de desarrollo. Las sesiones usan una
          cookie necesaria para mantener el acceso; no se guardan credenciales en el almacenamiento
          del navegador. Puedes cerrar tu sesión desde Seguridad de tu cuenta.
        </p>
        <h2>Alcance de esta versión</h2>
        <p>
          La agenda guarda solicitudes y reservas de prueba. No ofrece cobros ni atención clínica
          real. No ingreses datos clínicos, documentos privados o información de terceros. Las
          tarifas, perfiles e imágenes públicas son de demostración.
        </p>
        <h2>Información pendiente</h2>
        <p>
          Los responsables institucionales, datos de contacto, plazos de conservación y
          procedimientos de ejercicio de derechos deben confirmarse antes de publicar o usar el
          sistema con datos reales. Esta página no sustituye esa validación.
        </p>
        <p className="muted">Versión de aceptación: prototipo-2026-12-v1.</p>
        <ButtonLink to="/registro" variant="secondary">
          Volver al registro
        </ButtonLink>
      </article>
    </>
  );
}
