import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import CarCard from '../components/CarCard'
import CarCardSkeleton from '../components/CarCardSkeleton'
import { setPageMeta } from '../lib/seo'
import { GuiaBoton } from '../components/GuiaModal'
import { EmptyState, ErrorState } from '../components/Estados'

const MARCAS = ['Toyota', 'Ford', 'Volkswagen', 'Chevrolet', 'Renault', 'Peugeot', 'Fiat', 'Honda', 'Nissan', 'Jeep', 'Citroën']
const PAGE_SIZE = 24

function sortByPriority(lista) {
  const planScore = { premium: 1000, pro: 100, basico: 10 }
  return [...lista].sort((a, b) => {
    if (a.urgente !== b.urgente) return (b.urgente ? 1 : 0) - (a.urgente ? 1 : 0)
    if (a.destacado !== b.destacado) return (b.destacado ? 1 : 0) - (a.destacado ? 1 : 0)
    const sa = planScore[a.concesionarias?.plan] || 0
    const sb = planScore[b.concesionarias?.plan] || 0
    if (sb !== sa) return sb - sa
    return new Date(b.created_at) - new Date(a.created_at)
  })
}

function applySort(lista, ord) {
  if (ord === 'precio_asc') return [...lista].sort((a, b) => (Number(a.precio_ars) || 0) - (Number(b.precio_ars) || 0))
  if (ord === 'precio_desc') return [...lista].sort((a, b) => (Number(b.precio_ars) || 0) - (Number(a.precio_ars) || 0))
  if (ord === 'anio_desc') return [...lista].sort((a, b) => b.anio - a.anio)
  if (ord === 'anio_asc') return [...lista].sort((a, b) => a.anio - b.anio)
  return sortByPriority(lista)
}

export default function Catalogo() {
  const { user, concesionaria, isAdmin } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [concesionarias, setConcesionarias] = useState([])
  const [loading, setLoading] = useState(true)
  const [favoritoIds, setFavoritoIds] = useState(new Set())
  const [page, setPage] = useState(1)
  const [filtros, setFiltros] = useState({ busqueda: searchParams.get('q') || '', tipo: '', categoria: searchParams.get('categoria') || '', marca: '', precioMin: '', precioMax: '', anioDesde: '', anioHasta: '', concesionaria: '', combustible: '', ciudad: searchParams.get('ciudad') || '', kmMax: '', transmision: '' })
  const [alertaError, setAlertaError] = useState('')
  const [alertaOk, setAlertaOk] = useState(false)
  const [alertaGuardando, setAlertaGuardando] = useState(false)
  const [ordenar, setOrdenar] = useState('relevancia')
  const [cargaError, setCargaError] = useState(false)
  const [autosRaw, setAutosRaw] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false)
  const autos = useMemo(() => applySort(autosRaw, ordenar), [autosRaw, ordenar])
  const filtrosActivosCount = Object.values(filtros).filter(Boolean).length

  const esParticular = user && !concesionaria && !isAdmin

  useEffect(() => { setPageMeta({ title: 'Catálogo de vehículos', description: 'Buscá entre miles de autos, motos y náutica nuevos y usados. Filtrá por marca, precio, año, ciudad y más.', path: '/catalogo' }) }, [])

  useEffect(() => {
    supabase.from('concesionarias').select('id, nombre').eq('aprobada', true).then(({ data }) => setConcesionarias(data || []))
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { fetchAutos(page) }, [page, ordenar])

  useEffect(() => {
    if (!user || concesionaria || isAdmin) return
    supabase.from('favoritos').select('auto_id').eq('user_id', user.id)
      .then(({ data }) => setFavoritoIds(new Set(data?.map(f => f.auto_id) || [])))
  }, [user, concesionaria, isAdmin])

  async function toggleFavorito(autoId) {
    if (!user) { navigate('/login'); return }
    if (favoritoIds.has(autoId)) {
      await supabase.from('favoritos').delete().eq('user_id', user.id).eq('auto_id', autoId)
      setFavoritoIds(prev => { const s = new Set(prev); s.delete(autoId); return s })
    } else {
      await supabase.from('favoritos').insert({ user_id: user.id, auto_id: autoId })
      setFavoritoIds(prev => new Set([...prev, autoId]))
    }
  }

  async function fetchAutos(targetPage = page, filtrosOverride = filtros) {
    setLoading(true)
    const f = filtrosOverride
    const from = (targetPage - 1) * PAGE_SIZE
    const to = from + PAGE_SIZE - 1
    // Si hay filtro de ciudad, usamos !inner para que el JOIN sea obligatorio
    const concSelect = f.ciudad ? 'concesionarias!inner(nombre, ciudad, plan)' : 'concesionarias(nombre, ciudad, plan)'
    let q = supabase.from('autos')
      .select(`*, ${concSelect}`, { count: 'exact' })
      .eq('activo', true)
    if (f.tipo) q = q.eq('tipo', f.tipo)
    if (f.categoria) q = q.eq('categoria', f.categoria)
    if (f.marca) q = q.eq('marca', f.marca)
    if (f.precioMin) q = q.gte('precio_ars', f.precioMin)
    if (f.precioMax) q = q.lte('precio_ars', f.precioMax)
    if (f.anioDesde) q = q.gte('anio', f.anioDesde)
    if (f.anioHasta) q = q.lte('anio', f.anioHasta)
    if (f.concesionaria) q = q.eq('concesionaria_id', f.concesionaria)
    if (f.combustible) q = q.eq('combustible', f.combustible)
    if (f.transmision) q = q.eq('transmision', f.transmision)
    if (f.kmMax) q = q.lte('kilometraje', f.kmMax)
    if (f.busqueda) {
      const safe = f.busqueda.replace(/[%_,()]/g, '\\$&')
      q = q.or(`marca.ilike.%${safe}%,modelo.ilike.%${safe}%`)
    }
    if (f.ciudad) {
      const safe = f.ciudad.replace(/[%_,()]/g, '\\$&')
      q = q.ilike('concesionarias.ciudad', `%${safe}%`)
    }
    if (ordenar === 'precio_asc') q = q.order('precio_ars', { ascending: true, nullsFirst: false })
    else if (ordenar === 'precio_desc') q = q.order('precio_ars', { ascending: false, nullsFirst: false })
    else if (ordenar === 'anio_desc') q = q.order('anio', { ascending: false })
    else if (ordenar === 'anio_asc') q = q.order('anio', { ascending: true })
    else q = q.order('urgente', { ascending: false, nullsFirst: false }).order('destacado', { ascending: false, nullsFirst: false })
    q = q.order('created_at', { ascending: false }).order('id')
    const { data, count, error } = await q.range(from, to)
    setCargaError(!!error)
    setAutosRaw(data || [])
    setTotalCount(count || 0)
    setLoading(false)
  }

  function aplicarFiltros() {
    if (page === 1) fetchAutos(1)
    else setPage(1)
    if (window.innerWidth <= 900) {
      setFiltrosAbiertos(false)
      setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 50)
    }
  }

  function setF(k, v) { setFiltros(p => ({ ...p, [k]: v })) }

  function limpiarFiltros() {
    const vacio = { busqueda:'',tipo:'',categoria:'',marca:'',precioMin:'',precioMax:'',anioDesde:'',anioHasta:'',concesionaria:'',combustible:'',ciudad:'',kmMax:'',transmision:'' }
    setFiltros(vacio)
    if (page === 1 && ordenar === 'relevancia') fetchAutos(1, vacio)
    setOrdenar('relevancia')
    setPage(1)
  }

  async function guardarAlerta() {
    if (!user) { navigate('/login'); return }
    const filtrosActivos = Object.fromEntries(Object.entries(filtros).filter(([, v]) => v))
    if (Object.keys(filtrosActivos).length === 0) { setAlertaError('Elegí al menos un filtro para crear la alerta.'); return }
    setAlertaError('')
    setAlertaGuardando(true)
    const { error } = await supabase.from('alertas_busqueda').insert({ email: user.email, filtros: filtrosActivos, user_id: user.id })
    setAlertaGuardando(false)
    if (error) { setAlertaError('No pudimos guardar la alerta. Probá de nuevo.'); return }
    setAlertaOk(true)
    setTimeout(() => setAlertaOk(false), 4000)
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const autosPagina = autos // ya viene paginado del server

  function irAPagina(p) {
    if (p < 1 || p > totalPages) return
    setPage(p)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const inputStyle = { width: '100%', background: 'var(--gray1)', border: '1px solid var(--gray2)', color: 'var(--white)', padding: '9px 12px', borderRadius: 'var(--radius)', fontSize: '14px', outline: 'none' }
  const chipBase = { padding: '6px 14px', borderRadius: '100px', border: '1px solid var(--gray3)', fontSize: '12px', cursor: 'pointer', transition: 'all .2s', color: 'var(--gray4)', background: 'transparent' }
  const chipActive = { ...chipBase, background: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--white)' }

  return (
    <div className="page-wrapper">
      <div className="responsive-section conc-listado-hero" style={{ padding: '4rem 4rem 3rem', borderBottom: '1px solid var(--gray2)', position: 'relative', overflow: 'hidden' }}>
        <div className="conc-listado-hero__bg" style={{ backgroundImage: 'url("/img/portada-catalogo.webp")' }} />
        <div className="conc-listado-hero__scrim" />
        <div style={{ position: 'relative' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--accent)', letterSpacing: '.18em', textTransform: 'uppercase', marginBottom: '1rem' }}>
            Vehículos nuevos y usados
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(40px,6vw,64px)', lineHeight: .95 }}>CATÁLOGO</div>
            <GuiaBoton seccion="compradores" style={{ marginBottom: '6px' }} />
          </div>
          <p style={{ fontSize: '15px', color: 'var(--gray4)', maxWidth: '480px', lineHeight: 1.7, marginBottom: '1rem' }}>
            Miles de autos, motos y náutica de concesionarias verificadas y particulares.
          </p>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--gray4)' }}>
            {loading ? 'Cargando...' : `${totalCount} resultado${totalCount !== 1 ? 's' : ''}${totalPages > 1 ? ` · Página ${page} de ${totalPages}` : ''}`}
          </div>
        </div>
      </div>
      {/* TOGGLE DE FILTROS — solo mobile */}
      <div className="catalogo-filtros-toggle">
        <button className="btn-secondary" onClick={() => setFiltrosAbiertos(o => !o)}
          style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px' }}>
          <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>
          {filtrosAbiertos ? 'Ocultar filtros' : 'Filtros'}{filtrosActivosCount > 0 ? ` · ${filtrosActivosCount}` : ''}
        </button>
      </div>
      <div className="catalogo-layout">
        {/* SIDEBAR */}
        <div className={`catalogo-filters${filtrosAbiertos ? ' is-open' : ''}`}>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '.75rem' }}>Búsqueda</div>
            <input style={inputStyle} aria-label="Buscar por marca o modelo" placeholder="Marca, modelo..." value={filtros.busqueda} onChange={e => setF('busqueda', e.target.value)} />
          </div>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '.75rem' }}>Condición</div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {['', 'nuevo', 'usado'].map(t => (
                <button key={t} style={filtros.tipo === t ? chipActive : chipBase} onClick={() => setF('tipo', t)}>
                  {t === '' ? 'Todos' : t === 'nuevo' ? 'Nuevo' : 'Usado'}
                </button>
              ))}
            </div>
          </div>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '.75rem' }}>Categoría</div>
            <select style={{ ...inputStyle, cursor: 'pointer' }} value={filtros.categoria} onChange={e => setF('categoria', e.target.value)}>
              <option value="">Todas</option>
              <optgroup label="Autos">
                {['SUV','Hatchback','Sedán','Pickup','Minivan','Coupé'].map(t => <option key={t} value={t}>{t}</option>)}
              </optgroup>
              <optgroup label="Motos">
                {['Naked','Deportiva','Touring','Scooter','Enduro','Custom'].map(t => <option key={t} value={t}>{t}</option>)}
              </optgroup>
              <optgroup label="Náutica">
                {['Lancha','Velero','Yate','Moto de Agua','Semi-rígido'].map(t => <option key={t} value={t}>{t}</option>)}
              </optgroup>
            </select>
          </div>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '.75rem' }}>Marca</div>
            <select style={inputStyle} value={filtros.marca} onChange={e => setF('marca', e.target.value)}>
              <option value="">Todas las marcas</option>
              {MARCAS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '.75rem' }}>Precio (ARS)</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--gray5)', marginBottom: '6px' }}>
              <span>{filtros.precioMin ? `$${Number(filtros.precioMin).toLocaleString('es-AR')}` : '$0'}</span>
              <span style={{ color: 'var(--white)' }}>{filtros.precioMax ? `$${Number(filtros.precioMax).toLocaleString('es-AR')}` : 'Sin límite'}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--gray4)', marginBottom: '4px' }}>Mínimo</div>
                <input type="range" min="0" max="200000000" step="500000"
                  value={filtros.precioMin || 0}
                  onChange={e => setF('precioMin', e.target.value === '0' ? '' : e.target.value)}
                  style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer' }} />
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--gray4)', marginBottom: '4px' }}>Máximo</div>
                <input type="range" min="0" max="200000000" step="500000"
                  value={filtros.precioMax || 200000000}
                  onChange={e => setF('precioMax', e.target.value === '200000000' ? '' : e.target.value)}
                  style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer' }} />
              </div>
            </div>
          </div>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '.75rem' }}>Año</div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input style={inputStyle} aria-label="Año desde" placeholder="Desde" value={filtros.anioDesde} onChange={e => setF('anioDesde', e.target.value)} />
              <input style={inputStyle} aria-label="Año hasta" placeholder="Hasta" value={filtros.anioHasta} onChange={e => setF('anioHasta', e.target.value)} />
            </div>
          </div>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '.75rem' }}>Concesionaria</div>
            <select style={inputStyle} value={filtros.concesionaria} onChange={e => setF('concesionaria', e.target.value)}>
              <option value="">Todas</option>
              {concesionarias.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '.75rem' }}>Combustible</div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {['', 'Nafta', 'Diesel', 'Híbrido', 'Eléctrico'].map(c => (
                <button key={c} style={filtros.combustible === c ? chipActive : chipBase} onClick={() => setF('combustible', c)}>
                  {c === '' ? 'Todos' : c}
                </button>
              ))}
            </div>
          </div>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '.75rem' }}>Transmisión</div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {['', 'Manual', 'Automática'].map(t => (
                <button key={t} style={filtros.transmision === t ? chipActive : chipBase} onClick={() => setF('transmision', t)}>
                  {t === '' ? 'Todas' : t}
                </button>
              ))}
            </div>
          </div>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '.75rem' }}>Kilometraje máximo</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--gray5)', marginBottom: '6px' }}>
              <span>0 km</span>
              <span style={{ color: 'var(--white)' }}>{filtros.kmMax ? `${Number(filtros.kmMax).toLocaleString('es-AR')} km` : 'Sin límite'}</span>
            </div>
            <input type="range" min="0" max="300000" step="5000"
              value={filtros.kmMax || 300000}
              onChange={e => setF('kmMax', e.target.value === '300000' ? '' : e.target.value)}
              style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer' }} />
          </div>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '.75rem' }}>Ciudad / Localidad</div>
            <input style={inputStyle} aria-label="Ciudad o localidad" placeholder="Ej: Salta, Córdoba..." value={filtros.ciudad} onChange={e => setF('ciudad', e.target.value)} />
          </div>
          <button className="btn-primary" style={{ width: '100%' }} onClick={aplicarFiltros}>Aplicar filtros</button>
          <button className="btn-secondary" style={{ width: '100%', marginTop: '8px' }} onClick={limpiarFiltros}>Limpiar</button>

          {/* ALERTA DE BÚSQUEDA */}
          <div style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid var(--gray2)' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--accent)', textTransform: 'uppercase', marginBottom: '.5rem' }}>🔔 Alerta de búsqueda</div>
            <div style={{ fontSize: '12px', color: 'var(--gray4)', marginBottom: '.75rem', lineHeight: 1.5 }}>
              Recibí un email cuando se publique un vehículo con estos filtros.
            </div>
            {alertaOk
              ? <div style={{ fontSize: '12px', color: '#4ade80', padding: '8px 12px', background: 'rgba(74,222,128,.08)', borderRadius: 'var(--radius)', border: '1px solid rgba(74,222,128,.2)' }}>✓ Alerta guardada</div>
              : <>
                  <button
                    onClick={guardarAlerta}
                    disabled={alertaGuardando}
                    className="btn-secondary"
                    style={{ width: '100%', fontSize: '12px', padding: '8px' }}>
                    {alertaGuardando ? 'Guardando...' : user ? 'Guardar alerta' : 'Ingresá para guardar la alerta'}
                  </button>
                  {alertaError && <div role="alert" style={{ fontSize: '12px', color: '#f87171', marginTop: '8px' }}>{alertaError}</div>}
                </>
            }
          </div>
        </div>
        {/* RESULTS */}
        <div className="catalogo-results">
          {!loading && totalCount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ fontSize: '13px', color: 'var(--gray4)' }}>{totalCount} resultado{totalCount !== 1 ? 's' : ''}</div>
              <select value={ordenar} onChange={e => { setOrdenar(e.target.value); setPage(1) }}
                style={{ background: 'var(--gray1)', border: '1px solid var(--gray2)', color: 'var(--white)', padding: '7px 12px', borderRadius: 'var(--radius)', fontSize: '13px', outline: 'none', cursor: 'pointer' }}>
                <option value="relevancia">Relevancia</option>
                <option value="precio_asc">Precio: menor a mayor</option>
                <option value="precio_desc">Precio: mayor a menor</option>
                <option value="anio_desc">Año: más reciente</option>
                <option value="anio_asc">Año: más antiguo</option>
              </select>
            </div>
          )}
          {loading
            ? <div className="catalogo-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(280px,100%),1fr))', gap: '1.5px', background: 'var(--gray2)' }}>
                {[1, 2, 3, 4, 5, 6].map(i => <CarCardSkeleton key={i} />)}
              </div>
            : cargaError
              ? <ErrorState texto="No pudimos cargar los vehículos. Revisá tu conexión." onRetry={() => fetchAutos(page)} />
            : autos.length === 0
              ? <EmptyState titulo="No encontramos vehículos con esos filtros" texto="Probá con menos filtros o limpialos para ver todo el stock." accion={filtrosActivosCount > 0 ? 'Limpiar filtros' : undefined} onClick={limpiarFiltros} />
              : <>
                  <div className="catalogo-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(280px,100%),1fr))', gap: '1.5px', background: 'var(--gray2)' }}>
                    {autosPagina.map(a => <CarCard key={a.id} auto={a} isFavorito={favoritoIds.has(a.id)} onToggleFavorito={esParticular ? toggleFavorito : undefined} />)}
                  </div>

                  {totalPages > 1 && (
                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px', padding: '2.5rem 0 1rem', flexWrap: 'wrap' }}>
                      <button onClick={() => irAPagina(page - 1)} disabled={page === 1}
                        style={{ padding: '8px 14px', borderRadius: 'var(--radius)', border: '1px solid var(--gray2)', background: 'transparent', color: page === 1 ? 'var(--gray3)' : 'var(--white)', cursor: page === 1 ? 'not-allowed' : 'pointer', fontSize: '13px' }}>
                        ← Anterior
                      </button>

                      {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => {
                        const show = p === 1 || p === totalPages || Math.abs(p - page) <= 1
                        const isDot = !show && (p === 2 && page > 4) || (!show && p === totalPages - 1 && page < totalPages - 3)
                        if (!show && !isDot) return null
                        if (isDot) return <span key={p} style={{ color: 'var(--gray4)', padding: '0 4px' }}>…</span>
                        return (
                          <button key={p} onClick={() => irAPagina(p)}
                            style={{ width: '36px', height: '36px', borderRadius: 'var(--radius)', border: `1px solid ${p === page ? 'var(--accent)' : 'var(--gray2)'}`, background: p === page ? 'var(--accent)' : 'transparent', color: p === page ? 'var(--white)' : 'var(--gray4)', cursor: 'pointer', fontSize: '13px', fontWeight: p === page ? 700 : 400 }}>
                            {p}
                          </button>
                        )
                      })}

                      <button onClick={() => irAPagina(page + 1)} disabled={page === totalPages}
                        style={{ padding: '8px 14px', borderRadius: 'var(--radius)', border: '1px solid var(--gray2)', background: 'transparent', color: page === totalPages ? 'var(--gray3)' : 'var(--white)', cursor: page === totalPages ? 'not-allowed' : 'pointer', fontSize: '13px' }}>
                        Siguiente →
                      </button>
                    </div>
                  )}
                </>
          }
        </div>
      </div>
    </div>
  )
}
