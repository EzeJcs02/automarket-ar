import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import CarCard from '../components/CarCard'
import HomeHero from '../components/HomeHero'
import './Home.css'
import CarCardSkeleton from '../components/CarCardSkeleton'
import { ErrorState, Skeleton } from '../components/Estados'
import { setPageMeta } from '../lib/seo'
import { fotoProps } from '../lib/imagen'
import { GuiaBoton } from '../components/GuiaModal'
import SiluetaTipo from '../components/SiluetaTipo'
import { GRUPOS, NOMBRE_GRUPO } from '../lib/tipos'

// Rangos para entrar directo por presupuesto: [texto, desde, hasta]
const PRESUPUESTOS = [
  ['Hasta $15 millones', 0, 15000000],
  ['$15 a $20 millones', 15000000, 20000000],
  ['$20 a $30 millones', 20000000, 30000000],
  ['Más de $30 millones', 30000000, Infinity],
]

const colors = ['var(--accent)', '#1a7a4a', '#185FA5', '#a07a1c', '#5b52c4', '#c2471c']

function LogoConcesionaria({ c, i }) {
  if (c.logo_url) return <img src={c.logo_url} alt="" className="home-dealer__logo" />
  return <div className="home-dealer__logo" style={{ background: colors[i % colors.length] }} aria-hidden="true">{c.nombre?.[0]?.toUpperCase()}</div>
}

export default function Home() {
  const { user, concesionaria } = useAuth()
  const [autos, setAutos] = useState([])
  const [concesionarias, setConcesionarias] = useState([])
  // null = todavía no sabemos qué hay en stock
  const [stock, setStock] = useState(null)
  const [banners, setBanners] = useState([])
  const [rightAds, setRightAds] = useState([])
  const [autoFijado, setAutoFijado] = useState(null)
  const [rightIdx, setRightIdx] = useState(0)
  const [bottomIdx, setBottomIdx] = useState(0)
  const [adsPaused, setAdsPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [loading, setLoading] = useState(true)
  const [configMissing] = useState(!import.meta.env.VITE_SUPABASE_URL)
  const [cargaError, setCargaError] = useState(false)

  useEffect(() => {
    setPageMeta({ title: null, description: 'La plataforma de vehículos del NOA. Autos y motos de concesionarias verificadas de Salta: filtrá, compará y contactá directo.', path: '/' })
    fetchAll()
  }, [])

  async function fetchAll() {
      setLoading(true)
      setCargaError(false)
      try {
        const [rAutos, rConc, rBanners, rAds, rFijado, rStock] = await Promise.all([
          // Los pagos (urgente/destacado) van primero; después lo más nuevo, para que la sección nunca quede casi vacía.
          supabase.from('autos').select('*, concesionarias(nombre, ciudad)').eq('activo', true).order('urgente', { ascending: false, nullsFirst: false }).order('destacado', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).limit(8),
          supabase.from('concesionarias').select('*').eq('aprobada', true).limit(6),
          supabase.from('concesionarias').select('id, nombre, portada_url, logo_url').eq('banner_activo', true).limit(10),
          supabase.from('publicidades').select('id, nombre, imagen_url, link_url, fondo').eq('activo', true).order('created_at', { ascending: false }),
          supabase.from('autos').select('*, concesionarias(nombre, ciudad)').eq('fijado_home', true).eq('activo', true).limit(20),
          supabase.from('autos').select('categoria, marca, modelo, precio_ars, concesionaria_id, concesionarias(ciudad)').eq('activo', true)
        ])
        if (rAutos.error || rConc.error) throw rAutos.error || rConc.error

        setAutos(rAutos.data || [])
        if (!rStock.error) setStock(rStock.data || [])
        setConcesionarias(rConc.data || [])
        setBanners(rBanners.data || [])
        setRightAds(rAds.data || [])
        // Un solo lugar en el home: si pagaron varios, rota al azar en cada visita.
        const fijados = rFijado.data || []
        setAutoFijado(fijados.length ? fijados[Math.floor(Math.random() * fijados.length)] : null)
      } catch (err) {
        console.error("Error fetching home data:", err)
        setCargaError(true)
      } finally {
        setLoading(false)
      }
  }

  useEffect(() => {
    if (rightAds.length <= 1 || adsPaused) return
    const t = setInterval(() => setRightIdx(i => (i + 1) % rightAds.length), 3500)
    return () => clearInterval(t)
  }, [rightAds.length, adsPaused])

  useEffect(() => {
    if (banners.length <= 1 || adsPaused) return
    const t = setInterval(() => setBottomIdx(i => (i + 1) % Math.max(banners.length, 1)), 4000)
    return () => clearInterval(t)
  }, [banners.length, adsPaused])

  const total = stock ? stock.length : null
  const cuantos = filtro => (stock || []).filter(filtro).length
  // Solo tipos con vehículos publicados, para no mandar a nadie a un catálogo vacío.
  const tipos = [
    ...GRUPOS.autos.map(t => ({ clave: t, nombre: t, href: `/catalogo?categoria=${encodeURIComponent(t)}`, n: cuantos(a => a.categoria === t) })),
    ...['motos', 'nautica'].map(g => ({ clave: g, nombre: NOMBRE_GRUPO[g], href: `/catalogo?grupo=${g}`, n: cuantos(a => GRUPOS[g].includes(a.categoria)) })),
  ].filter(t => t.n > 0)
  const presupuestos = PRESUPUESTOS.map(([texto, min, max]) => ({
    texto,
    href: `/catalogo?${new URLSearchParams({ ...(min && { precioMin: min }), ...(max !== Infinity && { precioMax: max }) })}`,
    n: cuantos(a => a.precio_ars && Number(a.precio_ars) >= min && Number(a.precio_ars) <= max),
  })).filter(p => p.n > 0)
  const principal = autoFijado || autos[0] || null
  const publicarHref = concesionaria ? '/panel' : user ? '/mi-cuenta' : '/registro'

  return (
    <div className="market-home">
      {configMissing && (
        <div style={{ background: 'var(--accent)', color: 'white', padding: '10px', textAlign: 'center', fontSize: '13px', fontWeight: 600, position: 'sticky', top: '58px', zIndex: 1000 }}>
          ⚠️ Configuración de Supabase incompleta. Revisa tu archivo .env para ver los vehículos reales.
        </div>
      )}

      <HomeHero principal={principal} esFijado={!!autoFijado} stock={stock} loading={loading} />

      {/* TIPO Y PRESUPUESTO */}
      {tipos.length > 0 && (
        <section className="home-section" aria-labelledby="home-tipos">
          <h2 id="home-tipos" className="home-titulo">Elegí por tipo</h2>
          <div className="home-tipos">
            {tipos.map(t => (
              <Link key={t.clave} to={t.href} className="home-tipo">
                <SiluetaTipo tipo={t.clave} />
                <span className="home-tipo__nombre">{t.nombre}</span>
                <span className="home-tipo__cantidad">{t.n}</span>
              </Link>
            ))}
          </div>
          {presupuestos.length > 1 && (
            <div className="home-presupuestos" aria-label="Por presupuesto">
              {presupuestos.map(p => <Link key={p.texto} to={p.href}>{p.texto}<small>{p.n}</small></Link>)}
            </div>
          )}
        </section>
      )}

      {/* ÚLTIMOS PUBLICADOS */}
      <section className="home-section" aria-labelledby="home-recientes">
        <div className="home-section__cabecera">
          <h2 id="home-recientes" className="home-titulo">Últimos publicados</h2>
          <Link to="/catalogo" className="home-link">{total ? `Ver los ${total} vehículos →` : 'Ver todos →'}</Link>
        </div>
        {loading ? (
          <div className="market-vehicle-grid">
            {[1, 2, 3, 4, 5, 6, 7, 8].map(i => <CarCardSkeleton key={i} />)}
          </div>
        ) : cargaError ? (
          <ErrorState onRetry={fetchAll} />
        ) : autos.length === 0 ? (
          <p className="home-vacio">Todavía no hay vehículos publicados.</p>
        ) : (
          <div className="market-vehicle-grid">
            {autos.map(a => <CarCard key={a.id} auto={a} />)}
          </div>
        )}
        {autos.length > 0 && (
          <div className="home-ver-todos">
            <Link to="/catalogo" className="home-boton-borde">{total ? `Ver los ${total} vehículos` : 'Ver todos los vehículos'}</Link>
          </div>
        )}
      </section>

      {(rightAds.length > 0 || banners.length > 0) && (
        <aside className="market-partners" aria-label="Publicidad">
          <div className="market-partners-label"><span>Publicidad</span><strong>Conectá con los que <br />conocen el camino.</strong><Link to="/publicitate">Tu marca, acá ↗</Link>
            {(rightAds.length > 1 || banners.length > 1) && <button className="market-ad-pause" onClick={() => setAdsPaused(!adsPaused)}>{adsPaused ? 'Reanudar publicidad' : 'Pausar publicidad'}</button>}
          </div>
          {rightAds.length > 0 && (
            <div className="market-ad">
              {rightAds.map((ad, i) => (
                <a key={ad.id} href={ad.link_url || undefined} target="_blank" rel="noopener noreferrer" tabIndex={i === rightIdx ? 0 : -1} aria-hidden={i !== rightIdx} className={i === rightIdx ? 'is-active' : ''} style={{ background: ad.fondo === 'claro' ? '#fff' : '#101113' }}>
                  <img src={ad.imagen_url} alt={ad.nombre} loading="lazy" />
                </a>
              ))}
              {rightAds.length > 1 && <div className="market-ad-dots">{rightAds.map((ad, i) => <button key={ad.id} aria-label={`Ver publicidad de ${ad.nombre}`} aria-pressed={i === rightIdx} onClick={() => setRightIdx(i)} />)}</div>}
            </div>
          )}
          {banners.length > 0 && (
            <Link to={`/concesionaria/${banners[bottomIdx]?.id}`} className="market-banner" style={banners[bottomIdx]?.portada_url ? { backgroundImage: `url("${banners[bottomIdx].portada_url}")` } : undefined}>
              {banners[bottomIdx]?.logo_url
                ? <img className="market-banner__logo" src={banners[bottomIdx].logo_url} alt="" />
                : <span className="market-banner__logo market-banner__logo--inicial" aria-hidden="true">{banners[bottomIdx]?.nombre?.[0]?.toUpperCase()}</span>}
              <span className="market-banner__texto">
                <span className="market-banner__tag">Concesionaria destacada</span>
                <strong>{banners[bottomIdx]?.nombre}</strong>
                <span className="market-banner__cta">Ver sus vehículos →</span>
              </span>
            </Link>
          )}
        </aside>
      )}

      {/* CONCESIONARIAS */}
      <section className="home-agencias" aria-labelledby="home-dealers">
        <div className="home-section">
          <div className="home-section__cabecera">
            <h2 id="home-dealers" className="home-titulo">Concesionarias verificadas</h2>
            <Link to="/concesionarias" className="home-link">Ver todas →</Link>
          </div>
          {loading || cargaError
            ? <div className="home-dealers">{[1, 2].map(i => <Skeleton key={i} h={82} r="16px" />)}</div>
            : concesionarias.length === 0
            ? <p className="home-vacio">Todavía no hay concesionarias registradas.</p>
            : <div className="home-dealers">
                {concesionarias.map((c, i) => {
                  const n = cuantos(a => a.concesionaria_id === c.id)
                  const foto = c.portada_url || autos.find(a => a.concesionaria_id === c.id && a.fotos?.[0])?.fotos[0]
                  return (
                    <Link key={c.id} to={`/concesionaria/${c.id}`} className="home-dealer">
                      {foto ? <img className="home-dealer__portada" {...fotoProps(foto, 640)} alt="" loading="lazy" /> : <div className="home-dealer__portada" />}
                      <LogoConcesionaria c={c} i={i} />
                      <div className="home-dealer__datos">
                        <strong>{c.nombre}</strong>
                        <span>{[c.ciudad?.split(',')[0], n > 0 && `${n} ${n === 1 ? 'vehículo' : 'vehículos'}`].filter(Boolean).join(' · ')}</span>
                      </div>
                    </Link>
                  )
                })}
                <div className="home-sumate zona-oscura">
                  <strong>¿Tenés una agencia?</strong>
                  <span>Publicá tu stock gratis y recibí consultas de compradores de Salta y el NOA.</span>
                  <div>
                    <Link to={publicarHref} className="pill-btn pill-btn--blanco">Sumar mi agencia</Link>
                    <GuiaBoton seccion="vendedores" style={{ color: '#d6d6d6', borderColor: '#555', borderRadius: '100px' }} />
                  </div>
                </div>
              </div>
          }
        </div>
      </section>
    </div>
  )
}
