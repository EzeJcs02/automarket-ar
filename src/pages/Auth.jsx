import { useRef, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { useModalA11y } from '../lib/useModalA11y'

function Marca() {
  return (
    <Link to="/" className="auth-marca" aria-label="FIORA MARKET, ir al inicio">
      <img src="/fiora_logo.png" alt="" />
      <span>FIORA <b>MARKET</b></span>
    </Link>
  )
}

// Banda negra con la marca; el mensaje a la izquierda (sólo escritorio) y el formulario en una tarjeta blanca.
export function AuthLayout({ titulo, texto, puntos, children }) {
  return (
    <div className="auth">
      <header className="auth-cabecera">
        <Marca />
        <Link to="/" className="auth-volver">← Volver al inicio</Link>
      </header>
      <div className="auth-cuerpo">
        <aside className="auth-lado" aria-hidden="true">
          <div className="auth-lado__titulo">{titulo}</div>
          <p>{texto}</p>
          {puntos && <ul className="auth-lado__puntos">{puntos.map(p => <li key={p}>{p}</li>)}</ul>}
        </aside>
        <main className="auth-form__caja">{children}</main>
      </div>
    </div>
  )
}

function Terminos({ checked, onChange }) {
  return (
    <label className="auth-terminos">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span>
        Acepto los <Link to="/legales" target="_blank">Términos y Condiciones</Link> y la <Link to="/legales" target="_blank">Política de Privacidad</Link>
      </span>
    </label>
  )
}

const LADO_COMPRADOR = {
  titulo: <>Encontrá tu próximo <span>vehículo</span></>,
  texto: 'Autos y motos de concesionarias verificadas de Salta y el NOA.',
}

export function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [resetMode, setResetMode] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetSent, setResetSent] = useState(false)
  const [resetLoading, setResetLoading] = useState(false)
  const [resetError, setResetError] = useState('')
  const resetRef = useRef(null)
  useModalA11y(resetRef, () => setResetMode(false), resetMode)

  async function handleReset(e) {
    e.preventDefault()
    setResetLoading(true)
    setResetError('')
    // Supabase responde OK aunque el email no exista (no permite enumerar cuentas);
    // sólo devuelve error por fallas reales (SMTP caído, límite de envíos).
    const { error } = await supabase.auth.resetPasswordForEmail(resetEmail, { redirectTo: 'https://fioramarket.store/restablecer-password' })
    setResetLoading(false)
    if (error) {
      setResetError('No pudimos enviar el email en este momento. Intentá de nuevo en unos minutos.')
      return
    }
    setResetSent(true)
  }

  async function handleLogin(e) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const { error } = await signIn(email, pass)
    if (error) {
      setError(/not confirmed/i.test(error.message)
        ? 'Tenés que confirmar tu email antes de iniciar sesión. Revisá tu casilla (y el spam).'
        : 'Email o contraseña incorrectos.')
      setLoading(false)
    } else {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (user?.app_metadata?.role === 'admin') {
          navigate('/admin')
        } else {
          const { data: conc } = await supabase.from('concesionarias').select('id').eq('user_id', user.id).maybeSingle()
          if (conc) {
            navigate('/panel')
          } else {
            const { data: prof } = await supabase.from('profesionales').select('id').eq('user_id', user.id).maybeSingle()
            navigate(prof ? '/panel-profesional' : '/mi-cuenta')
          }
        }
      } catch {
        // La sesión ya está iniciada: si falla sólo la redirección, mandamos a una ruta segura.
        navigate('/mi-cuenta')
      }
    }
  }

  return (
    <AuthLayout titulo={<>Tu próximo vehículo <span>te espera</span></>} texto="La plataforma de vehículos de Salta y el NOA.">
      <h1 className="auth-titulo">Bienvenido</h1>
      <p className="auth-bajada">Ingresá a tu cuenta</p>
      <form onSubmit={handleLogin}>
        <div className="form-field">
          <label>Email</label>
          <input aria-label="Email" type="email" placeholder="tu@email.com" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
        </div>
        <div className="form-field">
          <label>Contraseña</label>
          <input aria-label="Contraseña" type="password" placeholder="••••••••" autoComplete="current-password" value={pass} onChange={e => setPass(e.target.value)} required />
        </div>
        <div style={{ textAlign: 'right', marginTop: '-4px', marginBottom: '18px' }}>
          <button type="button" className="auth-link auth-link--suave" onClick={() => setResetMode(true)}>¿Olvidaste tu contraseña?</button>
        </div>
        {error && <p className="error-msg" role="alert">{error}</p>}
        <button type="submit" className="pill-btn pill-btn--negro auth-btn" disabled={loading}>
          {loading ? 'Ingresando...' : 'Ingresar'}
        </button>
      </form>
      <p className="auth-pie">¿No tenés cuenta? <Link to="/registro" className="auth-link">Registrate gratis</Link></p>

      {resetMode && (
        <div className="auth-modal" onClick={e => e.target === e.currentTarget && setResetMode(false)}>
          <div ref={resetRef} className="auth-modal__caja" role="dialog" aria-modal="true" aria-labelledby="reset-titulo">
            {resetSent ? (
              <>
                <h2 id="reset-titulo" className="auth-modal__titulo">Revisá tu email</h2>
                <p className="auth-bajada">Si existe una cuenta con ese email, te enviamos un enlace para restablecer tu contraseña.</p>
                <button className="pill-btn pill-btn--negro auth-btn" onClick={() => { setResetMode(false); setResetSent(false) }}>Cerrar</button>
              </>
            ) : (
              <>
                <h2 id="reset-titulo" className="auth-modal__titulo">Recuperar contraseña</h2>
                <p className="auth-bajada">Te enviamos un enlace a tu email.</p>
                <form onSubmit={handleReset}>
                  <div className="form-field">
                    <label>Email</label>
                    <input aria-label="Email" type="email" placeholder="tu@email.com" value={resetEmail} onChange={e => setResetEmail(e.target.value)} required />
                  </div>
                  {resetError && <p className="error-msg">{resetError}</p>}
                  <div style={{ display: 'flex', gap: '8px', marginTop: '1rem' }}>
                    <button type="submit" className="pill-btn pill-btn--negro" disabled={resetLoading} style={{ flex: 1 }}>
                      {resetLoading ? 'Enviando...' : 'Enviar enlace'}
                    </button>
                    <button type="button" className="pill-btn pill-btn--borde" onClick={() => setResetMode(false)}>Cancelar</button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </AuthLayout>
  )
}

const CATEGORIAS_PROF = [
  { id: 'gestores', label: 'Gestores automotores' },
  { id: 'escribanos', label: 'Escribanos' },
  { id: 'mecanicos', label: 'Mecánicos' },
  { id: 'repuesteros', label: 'Repuesteros' },
  { id: 'seguros', label: 'Seguros' },
  { id: 'estetica', label: 'Estética vehicular' },
  { id: 'verificacion', label: 'Verificación / inspección' },
  { id: 'transporte', label: 'Transporte / flete' },
]

const ICONO = {
  concesionaria: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21h18M5 21V8l7-5 7 5v13"/><path d="M9 21v-6h6v6"/></svg>,
  particular: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 17H3a2 2 0 01-2-2v-4l2.5-6h13L19 11v4a2 2 0 01-2 2h-2"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="17.5" r="2.5"/></svg>,
  profesional: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg>,
}

export function Registro() {
  const { signUp, signUpUsuario, signUpProfesional } = useAuth()
  const [tipo, setTipo] = useState('') // '' | 'concesionaria' | 'particular' | 'profesional'
  const [paso, setPaso] = useState(1)
  const [form, setForm] = useState({ nombre: '', responsable: '', telefono: '', ciudad: '', email: '', pass: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)
  const [necesitaConfirmar, setNecesitaConfirmar] = useState(false)
  const [aceptaTerminos, setAceptaTerminos] = useState(false)

  function setF(k, v) { setForm(p => ({ ...p, [k]: v })) }

  async function handleRegisterConcesionaria() {
    if (!aceptaTerminos) { setError('Debés aceptar los Términos y Condiciones.'); return }
    setLoading(true)
    setError('')
    const { error, needsConfirmation } = await signUp(form.email, form.pass, form)
    if (error) { setError(traducirErrorAuth(error.message)); setLoading(false) }
    else { setNecesitaConfirmar(!!needsConfirmation); setOk(true) }
  }

  async function handleRegisterProfesional(e) {
    e.preventDefault()
    if (!form.nombre || !form.categoria || !form.email || !form.pass) { setError('Completá todos los campos obligatorios.'); return }
    if (!aceptaTerminos) { setError('Debés aceptar los Términos y Condiciones.'); return }
    setLoading(true)
    setError('')
    const { error, needsConfirmation } = await signUpProfesional(form.email, form.pass, form)
    if (error) { setError(traducirErrorAuth(error.message)); setLoading(false) }
    else { setNecesitaConfirmar(!!needsConfirmation); setOk(true) }
  }

  async function handleRegisterParticular(e) {
    e.preventDefault()
    if (!form.nombre || !form.email || !form.pass) { setError('Completá todos los campos.'); return }
    if (!aceptaTerminos) { setError('Debés aceptar los Términos y Condiciones.'); return }
    setLoading(true)
    setError('')
    const { error, needsConfirmation } = await signUpUsuario(form.email, form.pass, form.nombre)
    if (error) { setError(traducirErrorAuth(error.message)); setLoading(false) }
    else { setNecesitaConfirmar(!!needsConfirmation); setOk(true) }
  }

  function siguientePaso() {
    if (paso === 1 && (!form.nombre || !form.responsable)) { setError('Completá nombre y responsable.'); return }
    if (paso === 2 && (!form.ciudad)) { setError('Completá la ciudad.'); return }
    setError('')
    setPaso(p => p + 1)
  }

  const lado = tipo === 'concesionaria'
    ? { titulo: <>Publicá tu stock <span>en minutos</span></>, texto: 'Registrate gratis y empezá a recibir consultas de compradores de Salta y el NOA.', puntos: ['Página propia para tu agencia', 'Todo tu stock en el catálogo', 'Consultas por WhatsApp y email'] }
    : tipo === 'profesional'
      ? { titulo: <>Sumá tu servicio <span>al directorio</span></>, texto: 'Conectá con compradores y vendedores de Salta y el NOA.' }
      : LADO_COMPRADOR

  const volverYYaTengo = (
    <p className="auth-pie">
      <button type="button" className="auth-link auth-link--suave" onClick={() => { setTipo(''); setError('') }}>← Elegir otro tipo de cuenta</button>
      <span aria-hidden="true"> · </span>
      <Link to="/login" className="auth-link">Ya tengo cuenta</Link>
    </p>
  )

  if (ok) return (
    <AuthLayout {...lado}>
      <div className="auth-ok" aria-hidden="true">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#15803d" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
      </div>
      <h1 className="auth-titulo">
        {necesitaConfirmar ? 'Confirmá tu email' : tipo === 'particular' ? 'Registro exitoso' : 'Solicitud enviada'}
      </h1>
      <p className="auth-bajada">
        {necesitaConfirmar
          ? 'Te enviamos un email con un link de confirmación. Confirmalo y después iniciá sesión para terminar el registro. Revisá también la carpeta de spam.'
          : tipo === 'particular'
            ? 'Tu cuenta fue creada. Ya podés iniciar sesión y explorar el catálogo.'
            : 'Tu solicitud fue enviada. Nuestro equipo la va a revisar y te notificamos por email cuando esté aprobada.'}
      </p>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <Link to="/login" className="pill-btn pill-btn--negro">Iniciar sesión</Link>
        <Link to="/" className="pill-btn pill-btn--borde">Volver al inicio</Link>
      </div>
    </AuthLayout>
  )

  /* — SELECCIÓN DE TIPO — */
  if (!tipo) return (
    <AuthLayout {...LADO_COMPRADOR}>
      <h1 className="auth-titulo">Crear cuenta</h1>
      <p className="auth-bajada">¿Cómo querés registrarte?</p>
      <div className="auth-tipos">
        <button type="button" className="auth-tipo" onClick={() => setTipo('concesionaria')}>
          <span className="auth-tipo__icono">{ICONO.concesionaria}</span>
          <span className="auth-tipo__texto">
            <strong>Soy una concesionaria</strong>
            <span>Publicá tu stock, gestioná consultas y hacé crecer tu negocio.</span>
          </span>
          <span className="auth-tipo__flecha" aria-hidden="true">→</span>
        </button>
        <button type="button" className="auth-tipo" onClick={() => setTipo('particular')}>
          <span className="auth-tipo__icono">{ICONO.particular}</span>
          <span className="auth-tipo__texto">
            <strong>Soy comprador / vendedor particular</strong>
            <span>Guardá favoritos, contactá agencias y publicá tu vehículo gratis.</span>
          </span>
          <span className="auth-tipo__flecha" aria-hidden="true">→</span>
        </button>
        <button type="button" className="auth-tipo" onClick={() => setTipo('profesional')}>
          <span className="auth-tipo__icono">{ICONO.profesional}</span>
          <span className="auth-tipo__texto">
            <strong>Soy gestor/a, mecánico/a, escribano/a…</strong>
            <span>Publicá tu perfil profesional y conectá con compradores y vendedores.</span>
          </span>
          <span className="auth-tipo__flecha" aria-hidden="true">→</span>
        </button>
      </div>
      <p className="auth-pie">¿Ya tenés cuenta? <Link to="/login" className="auth-link">Iniciá sesión</Link></p>
    </AuthLayout>
  )

  /* — REGISTRO PROFESIONAL — */
  if (tipo === 'profesional') return (
    <AuthLayout {...lado}>
      <h1 className="auth-titulo">Tu perfil profesional</h1>
      <p className="auth-bajada">Registrate como profesional del ecosistema automotor.</p>
      <form onSubmit={handleRegisterProfesional}>
        <div className="form-field">
          <label>Nombre / Empresa *</label>
          <input aria-label="Nombre / Empresa" type="text" placeholder="Ej: Gestoría López" value={form.nombre} onChange={e => setF('nombre', e.target.value)} required />
        </div>
        <div className="form-field">
          <label>Categoría *</label>
          <select aria-label="Categoría" value={form.categoria || ''} onChange={e => setF('categoria', e.target.value)} required
            style={{ color: form.categoria ? 'var(--white)' : 'var(--gray4)' }}>
            <option value="" disabled>Seleccioná tu categoría</option>
            {CATEGORIAS_PROF.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>
        <div className="form-field">
          <label>Ciudad / Zona *</label>
          <input aria-label="Ciudad / Zona" type="text" placeholder="Salta Capital" value={form.ciudad} onChange={e => setF('ciudad', e.target.value)} required />
        </div>
        <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div className="form-field">
            <label>WhatsApp</label>
            <input aria-label="WhatsApp" type="text" placeholder="+54 9 387..." value={form.whatsapp || ''} onChange={e => setF('whatsapp', e.target.value)} />
          </div>
          <div className="form-field">
            <label>Teléfono</label>
            <input aria-label="Teléfono" type="text" placeholder="(387) 421..." value={form.telefono} onChange={e => setF('telefono', e.target.value)} />
          </div>
        </div>
        <div className="form-field">
          <label>Email *</label>
          <input aria-label="Email" type="email" placeholder="tu@email.com" autoComplete="email" value={form.email} onChange={e => setF('email', e.target.value)} required />
        </div>
        <div className="form-field">
          <label>Contraseña *</label>
          <input aria-label="Contraseña" type="password" placeholder="Mínimo 6 caracteres" autoComplete="new-password" value={form.pass} onChange={e => setF('pass', e.target.value)} minLength={6} required />
        </div>
        <Terminos checked={aceptaTerminos} onChange={setAceptaTerminos} />
        {error && <p className="error-msg" role="alert">{error}</p>}
        <button type="submit" className="pill-btn pill-btn--negro auth-btn" style={{ marginTop: '1rem' }} disabled={loading}>
          {loading ? 'Enviando solicitud...' : 'Enviar solicitud'}
        </button>
      </form>
      {volverYYaTengo}
    </AuthLayout>
  )

  /* — REGISTRO PARTICULAR — */
  if (tipo === 'particular') return (
    <AuthLayout {...lado}>
      <h1 className="auth-titulo">Tu cuenta</h1>
      <p className="auth-bajada">Creá tu perfil para guardar favoritos, consultar y publicar.</p>
      <form onSubmit={handleRegisterParticular}>
        <div className="form-field">
          <label>Nombre y apellido *</label>
          <input aria-label="Nombre y apellido" type="text" placeholder="Juan Pérez" autoComplete="name" value={form.nombre} onChange={e => setF('nombre', e.target.value)} required />
        </div>
        <div className="form-field">
          <label>Email *</label>
          <input aria-label="Email" type="email" placeholder="tu@email.com" autoComplete="email" value={form.email} onChange={e => setF('email', e.target.value)} required />
        </div>
        <div className="form-field">
          <label>Contraseña *</label>
          <input aria-label="Contraseña" type="password" placeholder="Mínimo 6 caracteres" autoComplete="new-password" value={form.pass} onChange={e => setF('pass', e.target.value)} minLength={6} required />
        </div>
        <Terminos checked={aceptaTerminos} onChange={setAceptaTerminos} />
        {error && <p className="error-msg" role="alert">{error}</p>}
        <button type="submit" className="pill-btn pill-btn--negro auth-btn" style={{ marginTop: '1rem' }} disabled={loading}>
          {loading ? 'Creando cuenta...' : 'Crear cuenta'}
        </button>
      </form>
      {volverYYaTengo}
    </AuthLayout>
  )

  /* — REGISTRO CONCESIONARIA (pasos) — */
  return (
    <AuthLayout {...lado}>
      {/* INDICADOR DE PASOS */}
      <div className="auth-pasos" aria-label={`Paso ${paso} de 3`}>
        {[1, 2, 3].map(n => (
          <span key={n} style={{ display: 'contents' }}>
            <span className={`auth-paso${paso >= n ? ' is-on' : ''}`}>{n}</span>
            {n < 3 && <span className={`auth-paso__linea${paso > n ? ' is-on' : ''}`} />}
          </span>
        ))}
        <span className="auth-pasos__txt">
          {paso === 1 ? 'Datos de la empresa' : paso === 2 ? 'Ubicación y contacto' : 'Acceso a la plataforma'}
        </span>
      </div>

      {paso === 1 && (
        <>
          <h1 className="auth-titulo">Tu concesionaria</h1>
          <p className="auth-bajada">Contanos cómo se llama y quién la maneja.</p>
          <div className="form-field">
            <label>Nombre de la concesionaria *</label>
            <input aria-label="Nombre de la concesionaria" type="text" placeholder="Ej: Toyota del Norte" value={form.nombre} onChange={e => setF('nombre', e.target.value)} />
          </div>
          <div className="form-field">
            <label>Responsable *</label>
            <input aria-label="Responsable" type="text" placeholder="Nombre y apellido" value={form.responsable} onChange={e => setF('responsable', e.target.value)} />
          </div>
        </>
      )}

      {paso === 2 && (
        <>
          <h1 className="auth-titulo">Ubicación</h1>
          <p className="auth-bajada">Así te encuentran los compradores de tu zona.</p>
          <div className="form-field">
            <label>Ciudad / Provincia *</label>
            <input aria-label="Ciudad / Provincia" type="text" placeholder="Salta Capital, Salta" value={form.ciudad} onChange={e => setF('ciudad', e.target.value)} />
          </div>
          <div className="form-field">
            <label>Teléfono</label>
            <input aria-label="Teléfono" type="text" placeholder="(387) 421-0000" value={form.telefono} onChange={e => setF('telefono', e.target.value)} />
          </div>
        </>
      )}

      {paso === 3 && (
        <>
          <h1 className="auth-titulo">Tu acceso</h1>
          <p className="auth-bajada">Con este email y contraseña vas a entrar a tu panel.</p>
          <div className="form-field">
            <label>Email *</label>
            <input aria-label="Email" type="email" placeholder="ventas@tuconcesionaria.com.ar" autoComplete="email" value={form.email} onChange={e => setF('email', e.target.value)} />
          </div>
          <div className="form-field">
            <label>Contraseña *</label>
            <input aria-label="Contraseña" type="password" placeholder="Mínimo 6 caracteres" autoComplete="new-password" value={form.pass} onChange={e => setF('pass', e.target.value)} minLength={6} />
          </div>
          <Terminos checked={aceptaTerminos} onChange={setAceptaTerminos} />
        </>
      )}

      {error && <p className="error-msg" role="alert">{error}</p>}

      <div style={{ display: 'flex', gap: '10px', marginTop: '1.25rem' }}>
        {paso > 1
          ? <button type="button" className="pill-btn pill-btn--borde" style={{ flex: 1 }} onClick={() => setPaso(p => p - 1)}>← Atrás</button>
          : <button type="button" className="pill-btn pill-btn--borde" style={{ flex: 1 }} onClick={() => { setTipo(''); setError('') }}>← Volver</button>
        }
        {paso < 3
          ? <button type="button" className="pill-btn pill-btn--negro" style={{ flex: 1 }} onClick={siguientePaso}>Siguiente →</button>
          : <button type="button" className="pill-btn pill-btn--negro" style={{ flex: 1 }} onClick={handleRegisterConcesionaria} disabled={loading}>{loading ? 'Enviando...' : 'Enviar solicitud'}</button>
        }
      </div>

      <p className="auth-pie">¿Ya tenés cuenta? <Link to="/login" className="auth-link">Iniciá sesión</Link></p>
    </AuthLayout>
  )
}

function traducirErrorAuth(msg = '') {
  if (/already registered|already been registered|already exists/i.test(msg)) return 'Ya existe una cuenta con ese email. Probá iniciar sesión o recuperar tu contraseña.'
  if (/password.*(at least|characters|short)/i.test(msg)) return 'La contraseña es muy corta. Usá al menos 6 caracteres.'
  if (/invalid.*email|email.*invalid|valid email/i.test(msg)) return 'El email no es válido.'
  if (/rate limit|too many|only request this after/i.test(msg)) return 'Hiciste demasiados intentos. Esperá unos minutos y probá de nuevo.'
  if (/weak|pwned|leaked/i.test(msg)) return 'Esa contraseña es muy fácil de adivinar. Elegí otra.'
  return 'No pudimos crear la cuenta. Revisá los datos y probá de nuevo.'
}
