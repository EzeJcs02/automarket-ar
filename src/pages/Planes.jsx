import { Link, useNavigate } from 'react-router-dom'
import { useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { setPageMeta } from '../lib/seo'
import PageHeader from '../components/PageHeader'

const EXTRAS_AGENCIA = [
  { tipo: 'banner_home', nombre: 'Tu agencia en la home', precio: '50.000', dur: '/ 30 días', desc: 'Tu showroom y tu logo en el inicio, con botón directo a tu stock.', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18"/></svg> },
  { tipo: 'fijado_home', nombre: 'Vehículo fijado en la home', precio: '25.000', dur: '/ 30 días', desc: 'Uno de tus vehículos fijo en la sección destacada del inicio.', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg> },
  { tipo: 'destacado', nombre: 'Destacado', precio: '15.000', dur: '/ 30 días', desc: 'Fondo diferenciado y sello en el catálogo.', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg> },
  { tipo: 'urgente', nombre: 'Urgente', precio: '20.000', dur: '/ 30 días', desc: 'Sello rojo “Urgente” en tu publicación.', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg> },
  { tipo: 'subir_tope', nombre: 'Subir al tope', precio: '10.000', dur: '/ cada vez', desc: 'Tu vehículo vuelve a aparecer como recién publicado, después de los urgentes y destacados.', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg> },
]

const EXTRAS_PARTICULAR = [
  { nombre: 'Subir al tope', precio: '10.000', desc: 'Aparece como recién publicada, después de los urgentes y destacados.' },
  { nombre: 'Destacado', precio: '15.000', desc: 'Fondo diferenciado y sello en el catálogo.' },
  { nombre: 'Urgente', precio: '20.000', desc: 'Sello rojo “Urgente”, máxima visibilidad.' },
  { nombre: 'Renovar 30 días', precio: '10.000', desc: 'Extendé tu publicación y volvé arriba.' },
]

async function pagarConMP(tipo, { profesional_id = null, concesionaria_id = null, user_id = null, user_email = null, origen = 'planes' } = {}, onError = (m) => console.error(m)) {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/mp-create-preference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ tipo, profesional_id, concesionaria_id, user_id, user_email, origen }),
    })
    const data = await res.json()
    if (data.init_point) window.location.href = data.init_point
    else onError((res.status < 500 && data.error) || 'Error al iniciar el pago. Intentá nuevamente.')
  } catch {
    onError('Error de conexión. Intentá nuevamente.')
  }
}

export default function Planes() {
  const navigate = useNavigate()
  const { user, concesionaria, profesional } = useAuth()
  const { toast } = useToast()
  const pay = (tipo, opts) => pagarConMP(tipo, opts, msg => toast(msg, 'error'))

  useEffect(() => { setPageMeta({ title: 'Planes y Precios', description: 'Publicá en FIORA MARKET. Plan gratuito para particulares, planes para profesionales y publicidad en la plataforma.', path: '/planes' }) }, [])

  function handleBannerHome() {
    if (concesionaria) {
      pay('banner_home', { concesionaria_id: concesionaria.id, user_id: user?.id, user_email: user?.email })
    } else {
      navigate('/login')
    }
  }

  function handleFijadoHome() {
    if (concesionaria) navigate('/panel')
    else navigate('/login')
  }

  function handleBoost() {
    if (!user) { navigate('/login'); return }
    if (concesionaria) navigate('/panel')
    else navigate('/mi-cuenta')
  }

  function handleExtrasIndividual() {
    if (!user) { navigate('/login'); return }
    if (concesionaria) navigate('/panel')
    else navigate('/mi-cuenta')
  }

  function handlePlanProfesional(tipo) {
    if (profesional) {
      pay(tipo, { profesional_id: profesional.id, user_id: user?.id, user_email: user?.email, origen: 'panel-profesional' })
    } else {
      navigate('/registro')
    }
  }

  return (
    <div className="page-wrapper">

      <PageHeader etiqueta="Planes y precios" titulo={<>Visibilidad <span>que vende</span></>}>
        <p>Publicar es gratis. Pagás sólo si querés más visibilidad, por 30 días y sin contratos ni permanencia.</p>
        <nav className="pl-saltos" aria-label="Ir a los precios de">
          <a href="#agencias" className="pill-btn pill-btn--blanco">Concesionarias</a>
          <a href="#particulares" className="pill-btn pill-btn--blanco">Particulares</a>
          <a href="#profesionales" className="pill-btn pill-btn--blanco">Profesionales</a>
        </nav>
      </PageHeader>

      <div className="cat-contenedor">

        {/* CONCESIONARIAS */}
        <section id="agencias" className="pl-seccion">
          <h2 className="pub-titulo">Para concesionarias</h2>
          <p className="pub-bajada">Tu agencia con página propia y todo el stock en el catálogo, sin costo. Los extras se pagan con MercadoPago y se activan solos.</p>
          <div className="pl-agencias">
            <article className="pub-producto pub-producto--principal">
              <span className="pub-producto__tag">Para empezar</span>
              <h3>Publicar tu stock</h3>
              <div className="pub-precio">Gratis</div>
              <ul className="pub-lista">
                <li>Página de tu agencia con portada y logo</li>
                <li>Todos tus vehículos en el catálogo</li>
                <li>Consultas por WhatsApp, teléfono y email</li>
                <li>Reseñas de tus clientes</li>
              </ul>
              <button className="pill-btn pill-btn--negro" onClick={() => navigate(concesionaria ? '/panel' : '/registro')}>
                {concesionaria ? 'Ir a mi panel →' : 'Sumar mi agencia →'}
              </button>
            </article>

            <div className="pl-extras">
              {EXTRAS_AGENCIA.map(x => (
                <article key={x.tipo} className="pl-extra">
                  <div className="pl-extra__icono" aria-hidden="true">{x.icon}</div>
                  <div className="pl-extra__texto">
                    <h3>{x.nombre}</h3>
                    <p>{x.desc}</p>
                  </div>
                  <div className="pl-extra__precio">${x.precio}<small>{x.dur}</small></div>
                  <button className="pill-btn pill-btn--borde" onClick={() => x.tipo === 'banner_home' ? handleBannerHome() : x.tipo === 'fijado_home' ? handleFijadoHome() : handleBoost()}>
                    {concesionaria ? (x.tipo === 'banner_home' ? 'Contratar' : 'Desde mi panel') : 'Iniciar sesión'}
                  </button>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* PARTICULARES */}
        <section id="particulares" className="pl-seccion">
          <h2 className="pub-titulo">Para particulares</h2>
          <p className="pub-bajada">¿Vendés tu auto? Publicalo gratis. Si querés que se vea más, sumale un extra.</p>
          <div className="pub-productos">
            <article className="pub-producto">
              <span className="pub-producto__tag">Cuenta particular</span>
              <h3>Publicación básica</h3>
              <div className="pub-precio">Gratis</div>
              <ul className="pub-lista">
                <li>Hasta 4 publicaciones activas por 30 días</li>
                <li>Consultas directas de compradores</li>
                <li>Favoritos y comparador</li>
              </ul>
              <button className="pill-btn pill-btn--negro" onClick={() => navigate(user ? '/mi-cuenta' : '/registro')}>
                {user ? 'Ir a Mi Cuenta →' : 'Crear cuenta gratis →'}
              </button>
            </article>
            <article className="pub-producto pub-producto--dealer">
              <span className="pub-producto__tag">Extras por publicación</span>
              <h3>Más visibilidad</h3>
              <ul className="pl-tabla">
                {EXTRAS_PARTICULAR.map(x => (
                  <li key={x.nombre}>
                    <div><strong>{x.nombre}</strong><span>{x.desc}</span></div>
                    <b>${x.precio}</b>
                  </li>
                ))}
              </ul>
              <button className="pill-btn pill-btn--borde" onClick={handleExtrasIndividual}>
                {user ? 'Comprar desde Mi Cuenta →' : 'Iniciar sesión para comprar →'}
              </button>
            </article>
          </div>
        </section>

        {/* PROFESIONALES */}
        <section id="profesionales" className="pl-seccion">
          <h2 className="pub-titulo">Para profesionales</h2>
          <p className="pub-bajada">Gestores, mecánicos, escribanos, aseguradoras y más: aparecé en el directorio que consultan compradores y vendedores de Salta y el NOA.</p>
          <div className="pl-prof">
            <article className="pub-producto">
              <span className="pub-producto__tag">Base</span>
              <div className="pub-precio">$10.000 <small>/ mes</small></div>
              <p>Tu perfil activo en el directorio.</p>
              <ul className="pub-lista">
                <li>Perfil visible en Profesionales</li>
                <li>WhatsApp, teléfono y email visibles</li>
                <li>Descripción y horarios</li>
                <li className="pl-no">Sin prioridad en los resultados</li>
              </ul>
              <button className="pill-btn pill-btn--borde" onClick={() => handlePlanProfesional('plan_profesional_base')}>
                {profesional ? 'Contratar con MercadoPago →' : 'Registrarme como profesional →'}
              </button>
            </article>
            <article className="pub-producto pub-producto--principal">
              <span className="pub-producto__tag">Destacado · más visible</span>
              <div className="pub-precio">$20.000 <small>/ mes</small></div>
              <p>Primero en tu categoría.</p>
              <ul className="pub-lista">
                <li>Todo lo del plan Base</li>
                <li>Aparecés primero en tu categoría</li>
                <li>Sello “Recomendado” en tu perfil</li>
                <li>Tarjeta con borde diferenciado</li>
              </ul>
              <button className="pill-btn pill-btn--negro" onClick={() => handlePlanProfesional('plan_profesional_destacado')}>
                {profesional ? 'Contratar con MercadoPago →' : 'Registrarme como profesional →'}
              </button>
            </article>
          </div>
        </section>

        <p className="pl-nota">Precios en pesos argentinos, se pagan con MercadoPago. ¿Tenés un comercio y querés anunciar en la home? Mirá <Link to="/publicitate">Publicitá acá</Link>.</p>

        {/* CIERRE */}
        <div className="pub-cierre">
          <div>
            <h2>¿Dudas con los planes?</h2>
            <p>Escribinos a contacto@fioramarket.store y te respondemos.</p>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <a href="mailto:contacto@fioramarket.store?subject=Consulta%20por%20planes" className="pill-btn pill-btn--blanco">Escribinos</a>
            {!user && <button className="pill-btn pill-btn--negro" onClick={() => navigate('/registro')}>Crear cuenta gratis</button>}
          </div>
        </div>
      </div>
    </div>
  )
}
