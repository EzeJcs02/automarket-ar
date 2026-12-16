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
import { GuiaBoton } from '../components/GuiaModal'
import { FONDO_SHOWROOM_DEFAULT } from '../lib/marca'

// Íconos de línea para los tipos: se leen bien sobre fondo claro.
const RUEDAS = <><circle cx="10" cy="21" r="3.5" /><circle cx="33" cy="21" r="3.5" /></>
const ICONOS = {
  SUV: <><path d="M3 20v-7l4-2 5-7h18l6 7 5 1v8h-4M14 20h15M14 4v7" />{RUEDAS}</>,
  Hatchback: <><path d="M3 20v-5l5-2 6-7h14l7 7 6 1v6h-4M14 20h15" />{RUEDAS}</>,
  Sedán: <><path d="M2 20v-5l7-2 6-6h12l7 6 8 2v5h-4M14 20h15" />{RUEDAS}</>,
  Pickup: <><path d="M3 20v-7h4l4-7h10v7h20v7h-4M21 13H7M14 20h15" />{RUEDAS}</>,
  Minivan: <><path d="M3 20V9l5-5h24l9 9v7h-4M14 20h15M3 11h38" />{RUEDAS}</>,
  Coupé: <><path d="M2 20v-4l9-3 7-6h9l9 6 6 2v5h-4M14 20h15" />{RUEDAS}</>,
  moto: <><circle cx="9" cy="20" r="6" /><circle cx="35" cy="20" r="6" /><path d="M9 20l8-10h8l4 4h-9M25 10l10 10M14 10h6" /></>,
  nautica: <><path d="M3 18h38l-5 6H8zM22 18V3l12 13H22M22 6L12 16h10" /></>,
}

const TIPOS = [
  ...['SUV', 'Hatchback', 'Sedán', 'Pickup', 'Minivan', 'Coupé'].map(tipo => ({ tipo, icono: tipo, grupo: 'autos' })),
  ...['Naked', 'Deportiva', 'Touring', 'Scooter', 'Enduro', 'Custom'].map(tipo => ({ tipo, icono: 'moto', grupo: 'motos' })),
  ...['Lancha', 'Velero', 'Yate', 'Moto de Agua', 'Semi-rígido'].map(tipo => ({ tipo, icono: 'nautica', grupo: 'nautica' })),
]
const NOMBRES = { autos: ['auto', 'autos'], motos: ['moto', 'motos'], nautica: ['embarcación', 'embarcaciones'] }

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
  const [stockPorTipo, setStockPorTipo] = useState(null)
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
        const [rAutos, rConc, rBanners, rAds, rFijado, rCategorias] = await Promise.all([
          // Los pagos (urgente/destacado) van primero; después lo más nuevo, para que la sección nunca quede casi vacía.
          supabase.from('autos').select('*, concesionarias(nombre, ciudad)').eq('activo', true).order('urgente', { ascending: false, nullsFirst: false }).order('destacado', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).limit(6),
          supabase.from('concesionarias').select('*').eq('aprobada', true).limit(6),
          supabase.from('concesionarias').select('id, nombre, portada_url, logo_url').eq('banner_activo', true).limit(10),
          supabase.from('publicidades').select('id, nombre, imagen_url, link_url, fondo').eq('activo', true).order('created_at', { ascending: false }),
          supabase.from('autos').select('*, concesionarias(nombre, ciudad)').eq('fijado_home', true).eq('activo', true).limit(20),
          supabase.from('autos').select('categoria').eq('activo', true)
        ])
        if (rAutos.error || rConc.error) throw rAutos.error || rConc.error

        setAutos(rAutos.data || [])
        if (!rCategorias.error) {
          const conteo = new Map()
          for (const { categoria } of rCategorias.data || []) conteo.set(categoria, (conteo.get(categoria) || 0) + 1)
          setStockPorTipo(conteo)
        }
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

  const total = stockPorTipo ? [...stockPorTipo.values()].reduce((s, n) => s + n, 0) : null
  // Solo tipos con vehículos publicados, para no mandar a nadie a un catálogo vacío.
  const tiposConStock = stockPorTipo ? TIPOS.filter(t => stockPorTipo.get(t.tipo) > 0) : []
  const principal = autoFijado || autos[0] || null
  const secundarios = autos.filter(a => a.id !== principal?.id).slice(0, 2)
  const publicarHref = concesionaria ? '/panel' : user ? '/mi-cuenta' : '/registro'

  return (
    <div className="market-home">
      {configMissing && (
        <div style={{ background: 'var(--accent)', color: 'white', padding: '10px', textAlign: 'center', fontSize: '13px', fontWeight: 600, position: 'sticky', top: '58px', zIndex: 1000 }}>
          ⚠️ Configuración de Supabase incompleta. Revisa tu archivo .env para ver los vehículos reales.
        </div>
      )}

      <HomeHero principal={principal} secundarios={secundarios} esFijado={!!autoFijado} total={total} loading={loading} publicarHref={publicarHref} />

      {/* TIPOS */}
      {tiposConStock.length > 0 && (
        <section className="home-section" aria-labelledby="home-tipos">
          <h2 id="home-tipos" className="home-titulo">¿Qué estás buscando?</h2>
          <div className="home-tipos">
            {tiposConStock.map(({ tipo, icono, grupo }) => {
              const n = stockPorTipo.get(tipo)
              return (
                <Link key={tipo} to={`/catalogo?categoria=${encodeURIComponent(tipo)}`} className="home-tipo">
                  <svg width="44" height="28" viewBox="0 0 44 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONOS[icono]}</svg>
                  <span className="home-tipo__nombre">{tipo}</span>
                  <span className="home-tipo__cantidad">{n} {NOMBRES[grupo][n === 1 ? 0 : 1]}</span>
                </Link>
              )
            })}
            <Link to="/catalogo" className="home-tipo home-tipo--todo">
              <svg width="44" height="28" viewBox="0 0 44 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M10 14h24M22 3v22" /></svg>
              <span className="home-tipo__nombre">Ver todo</span>
              <span className="home-tipo__cantidad">{total} {total === 1 ? 'vehículo' : 'vehículos'}</span>
            </Link>
          </div>
        </section>
      )}

      {/* DOS BANNERS: comprador y agencia */}
      <section className="home-section home-promos">
        <Link to="/catalogo" className="home-promo home-promo--rojo">
          <strong>¿Cuánto pagarías por mes?</strong>
          <span>Cada publicación tiene simulador de cuotas: elegí plazo y tasa y mirá la cuota antes de llamar.</span>
          <span className="home-promo__cta">Elegir un vehículo →</span>
        </Link>
        <div className="home-promo home-promo--negro">
          <strong>¿Tenés una concesionaria?</strong>
          <span>Publicá tu stock gratis y recibí consultas de compradores de Salta y el NOA.</span>
          <div className="home-promo__acciones">
            <Link to={publicarHref} className="home-promo__cta">Sumar mi agencia →</Link>
            <GuiaBoton seccion="vendedores" style={{ color: '#d6d6d6', borderColor: '#555', borderRadius: '100px' }} />
          </div>
        </div>
      </section>

      {/* RECIÉN PUBLICADOS */}
      <section className="home-section" aria-labelledby="home-recientes">
        <div className="home-section__cabecera">
          <h2 id="home-recientes" className="home-titulo">Recién publicados</h2>
          <Link to="/catalogo" className="home-link">{total ? `Ver los ${total} vehículos →` : 'Ver todos →'}</Link>
        </div>
        {loading ? (
          <div className="market-vehicle-grid">
            {[1, 2, 3, 4, 5, 6].map(i => <CarCardSkeleton key={i} />)}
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
            <Link to={`/concesionaria/${banners[bottomIdx]?.id}`} className="market-banner" style={{ backgroundImage: `url("${banners[bottomIdx]?.portada_url || FONDO_SHOWROOM_DEFAULT}")` }}>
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
      <section className="home-banda" aria-labelledby="home-dealers">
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
                {concesionarias.map((c, i) => (
                  <Link key={c.id} to={`/concesionaria/${c.id}`} className="home-dealer">
                    <LogoConcesionaria c={c} i={i} />
                    <div className="home-dealer__datos">
                      <strong>{c.nombre}</strong>
                      {c.ciudad && <span>{c.ciudad}</span>}
                    </div>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#15803d" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Verificada"><path d="M20 6L9 17l-5-5" /></svg>
                  </Link>
                ))}
              </div>
          }
        </div>
      </section>
    </div>
  )
}
