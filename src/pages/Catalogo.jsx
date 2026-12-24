import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import CarCard from '../components/CarCard'
import CarCardSkeleton from '../components/CarCardSkeleton'
import { setPageMeta } from '../lib/seo'
import { GuiaBoton } from '../components/GuiaModal'
import PageHeader from '../components/PageHeader'
import { EmptyState, ErrorState } from '../components/Estados'
import { GRUPOS, NOMBRE_GRUPO } from '../lib/tipos'

const PAGE_SIZE = 24
const VACIO = { busqueda: '', tipo: '', grupo: '', categoria: '', marca: '', precioMin: '', precioMax: '', anioDesde: '', anioHasta: '', concesionaria: '', combustible: '', ciudad: '', kmMax: '', transmision: '' }

// La búsqueda vive también en la URL, para no perderla al entrar a un auto y volver.
function leerUrl(sp) {
  const filtros = Object.fromEntries(Object.keys(VACIO).map(k => [k, sp.get(k === 'busqueda' ? 'q' : k) || '']))
  if (!GRUPOS[filtros.grupo]) filtros.grupo = ''
  const orden = ORDENES.some(([v]) => v === sp.get('orden')) ? sp.get('orden') : 'relevancia'
  return { filtros, orden, pagina: Math.max(1, parseInt(sp.get('pagina')) || 1) }
}
function armarUrl({ filtros, orden, pagina }) {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(filtros)) if (v) sp.set(k === 'busqueda' ? 'q' : k, v)
  if (orden !== 'relevancia') sp.set('orden', orden)
  if (pagina > 1) sp.set('pagina', pagina)
  return sp.toString()
}

const pesos = n => '$' + Number(n).toLocaleString('es-AR')
const kms = n => Number(n).toLocaleString('es-AR') + ' km'
const PRECIOS = [['Hasta $10M', '', '10000000'], ['Hasta $20M', '', '20000000'], ['Hasta $30M', '', '30000000'], ['Más de $30M', '30000000', '']]
const KMS = ['30000', '50000', '100000', '150000']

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

const ORDENES = [['relevancia', 'Más relevantes'], ['precio_asc', 'Menor precio'], ['precio_desc', 'Mayor precio'], ['anio_desc', 'Más nuevos'], ['anio_asc', 'Más antiguos']]

function IconoLupa() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
}
function IconoPin() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" /></svg>
}

export default function Catalogo() {
  const { user, concesionaria, isAdmin } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const tipoNavegacion = useNavigationType()
  const [concesionarias, setConcesionarias] = useState([])
  const [loading, setLoading] = useState(true)
  const [favoritoIds, setFavoritoIds] = useState(new Set())
  const [page, setPage] = useState(() => leerUrl(searchParams).pagina)
  const [filtros, setFiltros] = useState(() => leerUrl(searchParams).filtros)
  const [texto, setTexto] = useState(searchParams.get('q') || '')
  const [ciudadTexto, setCiudadTexto] = useState(searchParams.get('ciudad') || '')
  const [alertaError, setAlertaError] = useState('')
  const [alertaOk, setAlertaOk] = useState(false)
  const [alertaGuardando, setAlertaGuardando] = useState(false)
  const [ordenar, setOrdenar] = useState(() => leerUrl(searchParams).orden)
  const [cargaError, setCargaError] = useState(false)
  const [autosRaw, setAutosRaw] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false)
  const [stock, setStock] = useState([]) // categoría y marca de todo lo publicado, para los conteos
  const autos = useMemo(() => applySort(autosRaw, ordenar), [autosRaw, ordenar])
  const filtrosActivos = Object.entries(filtros).filter(([, v]) => v)
  const pedido = useRef(0)
  const primeraVez = useRef(true)

  const esParticular = user && !concesionaria && !isAdmin

  useEffect(() => { setPageMeta({ title: 'Catálogo de vehículos', description: 'Autos y motos nuevos y usados en Salta y el NOA. Filtrá por marca, precio, año, ciudad y más.', path: '/catalogo' }) }, [])

  useEffect(() => {
    supabase.from('concesionarias').select('id, nombre').eq('aprobada', true).order('nombre').then(({ data }) => setConcesionarias(data || []))
    supabase.from('autos').select('categoria, marca').eq('activo', true).then(({ data }) => setStock(data || []))
  }, [])

  const enUrl = armarUrl({ filtros, orden: ordenar, pagina: page })

  useEffect(() => {
    try { sessionStorage.setItem('catalogo', enUrl && `?${enUrl}`) } catch { /* modo privado */ }
    if (enUrl !== armarUrl(leerUrl(searchParams))) setSearchParams(enUrl, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enUrl])

  // El buscador del menú o el botón Atrás cambian la URL sin desmontar la página.
  // Los cambios propios son siempre REPLACE.
  useEffect(() => {
    const url = leerUrl(searchParams)
    if (tipoNavegacion === 'REPLACE' || armarUrl(url) === enUrl) return
    /* eslint-disable react-hooks/set-state-in-effect -- sincroniza con la URL */
    setFiltros(url.filtros)
    setTexto(url.filtros.busqueda)
    setCiudadTexto(url.filtros.ciudad)
    setOrdenar(url.orden)
    setPage(url.pagina)
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { fetchAutos(page) }, [page, ordenar])

  // Los filtros se aplican solos: esperamos un momento por si el usuario sigue tocando.
  useEffect(() => {
    if (primeraVez.current) { primeraVez.current = false; return }
    const t = setTimeout(() => { if (page === 1) fetchAutos(1); else setPage(1) }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros])

  useEffect(() => {
    document.body.style.overflow = filtrosAbiertos ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [filtrosAbiertos])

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

  async function fetchAutos(targetPage = page) {
    const id = ++pedido.current
    setLoading(true)
    const f = filtros
    const from = (targetPage - 1) * PAGE_SIZE
    const to = from + PAGE_SIZE - 1
    // Si hay filtro de ciudad, usamos !inner para que el JOIN sea obligatorio
    const concSelect = f.ciudad ? 'concesionarias!inner(nombre, ciudad, plan)' : 'concesionarias(nombre, ciudad, plan)'
    let q = supabase.from('autos')
      .select(`*, ${concSelect}`, { count: 'exact' })
      .eq('activo', true)
    if (f.tipo) q = q.eq('tipo', f.tipo)
    if (f.grupo) q = q.in('categoria', GRUPOS[f.grupo])
    if (f.categoria) q = q.eq('categoria', f.categoria)
    // ilike en vez de eq: algunas marcas quedaron guardadas con espacios de más ("Toyota ")
    if (f.marca) q = q.ilike('marca', `${f.marca.replace(/[%_]/g, '\\$&')}%`)
    if (f.precioMin) q = q.gte('precio_ars', f.precioMin)
    if (f.precioMax) q = q.lte('precio_ars', f.precioMax)
    if (f.anioDesde) q = q.gte('anio', f.anioDesde)
    if (f.anioHasta) q = q.lte('anio', f.anioHasta)
    if (f.concesionaria) q = q.eq('concesionaria_id', f.concesionaria)
    if (f.combustible) q = q.eq('combustible', f.combustible)
    if (f.transmision) q = q.eq('transmision', f.transmision)
    if (f.kmMax) q = q.lte('kilometraje', f.kmMax)
    if (f.busqueda) {
      // Palabra por palabra, para que "Ford Focus" encuentre marca Ford + modelo Focus.
      for (const palabra of f.busqueda.split(/\s+/)) {
        const safe = palabra.replace(/[%_,()]/g, '\\$&')
        q = q.or(`marca.ilike.%${safe}%,modelo.ilike.%${safe}%`)
      }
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
    if (id !== pedido.current) return // llegó tarde: ya hay un pedido más nuevo
    if (error && targetPage > 1) { setPage(1); return } // una página guardada en la URL que ya no existe
    setCargaError(!!error)
    setAutosRaw(data || [])
    setTotalCount(count || 0)
    setLoading(false)
  }

  function setF(k, v) { setFiltros(p => ({ ...p, [k]: v })) }
  function alternar(k, v) { setFiltros(p => ({ ...p, [k]: p[k] === v ? '' : v })) }

  function quitar(k) {
    setF(k, '')
    if (k === 'busqueda') setTexto('')
    if (k === 'ciudad') setCiudadTexto('')
  }

  function limpiarFiltros() {
    setFiltros(VACIO)
    setTexto('')
    setCiudadTexto('')
  }

  function buscar(e) {
    e.preventDefault()
    setFiltros(p => ({ ...p, busqueda: texto.trim(), ciudad: ciudadTexto.trim() }))
  }

  async function guardarAlerta() {
    if (!user) { navigate('/login'); return }
    const activos = Object.fromEntries(filtrosActivos)
    if (Object.keys(activos).length === 0) { setAlertaError('Elegí al menos un filtro para crear la alerta.'); return }
    setAlertaError('')
    setAlertaGuardando(true)
    const { error } = await supabase.from('alertas_busqueda').insert({ email: user.email, filtros: activos, user_id: user.id })
    setAlertaGuardando(false)
    if (error) { setAlertaError('No pudimos guardar la alerta. Probá de nuevo.'); return }
    setAlertaOk(true)
    setTimeout(() => setAlertaOk(false), 4000)
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  function irAPagina(p) {
    if (p < 1 || p > totalPages) return
    setPage(p)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Conteos reales para los chips y la lista de marcas
  const conteo = useMemo(() => {
    const cat = {}, marca = {}
    for (const a of stock) {
      if (a.categoria) cat[a.categoria] = (cat[a.categoria] || 0) + 1
      const m = a.marca?.trim()
      if (m) marca[m] = (marca[m] || 0) + 1
    }
    const grupo = g => GRUPOS[g].reduce((s, c) => s + (cat[c] || 0), 0)
    return {
      grupos: ['autos', 'motos', 'nautica'].map(g => [g, grupo(g)]).filter(([, n]) => n > 0),
      categorias: Object.entries(cat).sort((a, b) => b[1] - a[1]),
      marcas: Object.entries(marca).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    }
  }, [stock])

  const etiqueta = {
    busqueda: v => `“${v}”`, tipo: v => (v === 'nuevo' ? 'Nuevos' : 'Usados'), grupo: v => NOMBRE_GRUPO[v], categoria: v => v, marca: v => v,
    precioMin: v => `Desde ${pesos(v)}`, precioMax: v => `Hasta ${pesos(v)}`, anioDesde: v => `Desde ${v}`, anioHasta: v => `Hasta ${v}`,
    concesionaria: v => concesionarias.find(c => c.id === v)?.nombre || 'Concesionaria', combustible: v => v, ciudad: v => v,
    kmMax: v => `Hasta ${kms(v)}`, transmision: v => v,
  }

  const sinGrupo = !filtros.grupo && !filtros.categoria
  const tarjetas = autos.map((a, i) => <CarCard key={a.id} prioridad={i === 0} auto={a} isFavorito={favoritoIds.has(a.id)} onToggleFavorito={esParticular ? toggleFavorito : undefined} />)
  const aviso = (
    <div className="cat-aviso">
      <div><strong>¿No encontrás lo que buscás?</strong><span>Escribile a una agencia: muchas tienen más unidades que las publicadas.</span></div>
      <Link to="/concesionarias" className="pill-btn pill-btn--negro">Ver concesionarias →</Link>
    </div>
  )

  return (
    <div className="page-wrapper">
      <PageHeader compacto titulo="Autos y motos en venta" aside={
        <form className="cat-buscador" onSubmit={buscar} role="search">
          <label className="cat-buscador__campo"><IconoLupa /><input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Marca o modelo" aria-label="Buscar por marca o modelo" /></label>
          <label className="cat-buscador__campo cat-buscador__campo--ciudad"><IconoPin /><input value={ciudadTexto} onChange={e => setCiudadTexto(e.target.value)} placeholder="Ciudad" aria-label="Ciudad o localidad" /></label>
          <button type="submit">Buscar</button>
        </form>
      }>
        <p>{stock.length > 0 ? `${stock.length} vehículo${stock.length !== 1 ? 's' : ''} publicados en Salta y el NOA` : 'Vehículos publicados en Salta y el NOA'}</p>
      </PageHeader>

      <div className="cat-contenedor">
        {/* FILTROS RÁPIDOS */}
        <div className="cat-rapidos" aria-label="Filtros rápidos">
          <button className="cat-chip" aria-pressed={sinGrupo} onClick={() => setFiltros(p => ({ ...p, grupo: '', categoria: '' }))}>Todos{stock.length > 0 && <small>{stock.length}</small>}</button>
          {conteo.grupos.length > 1 && conteo.grupos.map(([g, n]) => (
            <button key={g} className="cat-chip" aria-pressed={filtros.grupo === g} onClick={() => setFiltros(p => ({ ...p, grupo: p.grupo === g ? '' : g, categoria: '' }))}>{NOMBRE_GRUPO[g]}<small>{n}</small></button>
          ))}
          {conteo.categorias.length > 0 && <span className="cat-sep" />}
          {conteo.categorias.map(([c, n]) => (
            <button key={c} className="cat-chip" aria-pressed={filtros.categoria === c} onClick={() => setFiltros(p => ({ ...p, categoria: p.categoria === c ? '' : c, grupo: '' }))}>{c}<small>{n}</small></button>
          ))}
          <span className="cat-sep" />
          <button className="cat-chip" aria-pressed={filtros.precioMax === '15000000'} onClick={() => alternar('precioMax', '15000000')}>Hasta $15 millones</button>
          <button className="cat-chip" aria-pressed={filtros.anioDesde === '2020'} onClick={() => alternar('anioDesde', '2020')}>2020 en adelante</button>
          <button className="cat-chip" aria-pressed={filtros.kmMax === '50000'} onClick={() => alternar('kmMax', '50000')}>Menos de 50.000 km</button>
        </div>

        <div className="catalogo-layout">
          {/* FILTROS (en el celular se abren como panel) */}
          <aside className={`catalogo-filters${filtrosAbiertos ? ' is-open' : ''}`} aria-label="Filtros">
            <div className="catalogo-filters__cabeza">Filtros<button onClick={() => setFiltrosAbiertos(false)} aria-label="Cerrar filtros">×</button></div>

            <details className="cat-filtro" open>
              <summary>Precio</summary>
              <div className="cat-rango">
                <label>Desde<input className="cat-input" type="number" inputMode="numeric" min="0" placeholder="$ mín." value={filtros.precioMin} onChange={e => setF('precioMin', e.target.value)} /></label>
                <label>Hasta<input className="cat-input" type="number" inputMode="numeric" min="0" placeholder="$ máx." value={filtros.precioMax} onChange={e => setF('precioMax', e.target.value)} /></label>
              </div>
              <div className="cat-pastillas">
                {PRECIOS.map(([t, min, max]) => {
                  const on = filtros.precioMin === min && filtros.precioMax === max
                  return <button key={t} className="cat-pastilla" aria-pressed={on} onClick={() => setFiltros(p => ({ ...p, precioMin: on ? '' : min, precioMax: on ? '' : max }))}>{t}</button>
                })}
              </div>
            </details>

            {conteo.marcas.length > 0 && (
              <details className="cat-filtro" open>
                <summary>Marca</summary>
                {conteo.marcas.map(([m, n]) => (
                  <button key={m} className="cat-opcion" aria-pressed={filtros.marca === m} onClick={() => alternar('marca', m)}>{m}<small>{n}</small></button>
                ))}
              </details>
            )}

            <details className="cat-filtro" open>
              <summary>Año</summary>
              <div className="cat-rango">
                <label>Desde<input className="cat-input" type="number" inputMode="numeric" placeholder="2010" value={filtros.anioDesde} onChange={e => setF('anioDesde', e.target.value)} /></label>
                <label>Hasta<input className="cat-input" type="number" inputMode="numeric" placeholder={String(new Date().getFullYear())} value={filtros.anioHasta} onChange={e => setF('anioHasta', e.target.value)} /></label>
              </div>
            </details>

            <details className="cat-filtro">
              <summary>Kilómetros</summary>
              <div className="cat-pastillas">
                {KMS.map(k => <button key={k} className="cat-pastilla" aria-pressed={filtros.kmMax === k} onClick={() => alternar('kmMax', k)}>Hasta {kms(k)}</button>)}
              </div>
            </details>

            <details className="cat-filtro">
              <summary>Condición</summary>
              <div className="cat-pastillas">
                {[['nuevo', 'Nuevo'], ['usado', 'Usado']].map(([v, t]) => <button key={v} className="cat-pastilla" aria-pressed={filtros.tipo === v} onClick={() => alternar('tipo', v)}>{t}</button>)}
              </div>
            </details>

            <details className="cat-filtro">
              <summary>Combustible</summary>
              <div className="cat-pastillas">
                {['Nafta', 'Diesel', 'Híbrido', 'Eléctrico'].map(c => <button key={c} className="cat-pastilla" aria-pressed={filtros.combustible === c} onClick={() => alternar('combustible', c)}>{c}</button>)}
              </div>
            </details>

            <details className="cat-filtro">
              <summary>Transmisión</summary>
              <div className="cat-pastillas">
                {['Manual', 'Automática'].map(t => <button key={t} className="cat-pastilla" aria-pressed={filtros.transmision === t} onClick={() => alternar('transmision', t)}>{t}</button>)}
              </div>
            </details>

            {concesionarias.length > 0 && (
              <details className="cat-filtro">
                <summary>Concesionaria</summary>
                {concesionarias.map(c => <button key={c.id} className="cat-opcion" aria-pressed={filtros.concesionaria === c.id} onClick={() => alternar('concesionaria', c.id)}>{c.nombre}</button>)}
              </details>
            )}

            {/* ALERTA DE BÚSQUEDA */}
            <div className="cat-alerta">
              <strong>🔔 Alerta de búsqueda</strong>
              <p>Recibí un email cuando se publique un vehículo con estos filtros.</p>
              {alertaOk
                ? <div style={{ fontSize: '13px', color: '#15803d', fontWeight: 600 }}>✓ Alerta guardada</div>
                : <>
                    <button onClick={guardarAlerta} disabled={alertaGuardando} className="pill-btn pill-btn--borde" style={{ width: '100%', padding: '10px', fontSize: '13px' }}>
                      {alertaGuardando ? 'Guardando...' : user ? 'Guardar alerta' : 'Ingresá para guardar la alerta'}
                    </button>
                    {alertaError && <div role="alert" style={{ fontSize: '12px', color: '#dc2626', marginTop: '8px' }}>{alertaError}</div>}
                  </>
              }
            </div>
            <div style={{ marginTop: '14px' }}><GuiaBoton seccion="compradores" /></div>

            <div className="catalogo-filters__pie">
              {filtrosActivos.length > 0 && <button className="pill-btn pill-btn--borde" onClick={limpiarFiltros}>Limpiar</button>}
              <button className="pill-btn pill-btn--negro" onClick={() => { setFiltrosAbiertos(false); window.scrollTo({ top: 0 }) }}>
                {loading ? 'Ver resultados' : `Ver ${totalCount} resultado${totalCount !== 1 ? 's' : ''}`}
              </button>
            </div>
          </aside>

          {/* RESULTADOS */}
          <div>
            <h2 className="solo-lector">Resultados</h2>
            <div className="cat-barra">
              <div className="cat-activos">
                {!loading && <span className="cat-total">{totalCount} resultado{totalCount !== 1 ? 's' : ''}{totalPages > 1 ? ` · página ${page} de ${totalPages}` : ''}</span>}
                {filtrosActivos.map(([k, v]) => (
                  <span key={k} className="cat-activo">{etiqueta[k](v)}<button onClick={() => quitar(k)} aria-label={`Quitar filtro ${etiqueta[k](v)}`}>×</button></span>
                ))}
                {filtrosActivos.length > 0 && <button className="cat-limpiar" onClick={limpiarFiltros}>Limpiar filtros</button>}
              </div>
              <label className="cat-ordenar">Ordenar por
                <select value={ordenar} onChange={e => { setOrdenar(e.target.value); setPage(1) }}>
                  {ORDENES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </label>
            </div>

            {loading
              ? <div className="cat-grilla">{[1, 2, 3, 4, 5, 6].map(i => <CarCardSkeleton key={i} />)}</div>
              : cargaError
                ? <ErrorState texto="No pudimos cargar los vehículos. Revisá tu conexión." onRetry={() => fetchAutos(page)} />
              : autos.length === 0
                ? <EmptyState titulo="No encontramos vehículos con esos filtros" texto="Probá con menos filtros o limpialos para ver todo el stock." accion={filtrosActivos.length > 0 ? 'Limpiar filtros' : undefined} onClick={limpiarFiltros} />
                : <>
                    <div className="cat-grilla">{tarjetas.slice(0, 6)}</div>
                    {aviso}
                    {tarjetas.length > 6 && <div className="cat-grilla">{tarjetas.slice(6)}</div>}

                    {totalPages > 1 && (
                      <nav className="cat-paginas" aria-label="Páginas">
                        <button onClick={() => irAPagina(page - 1)} disabled={page === 1}>← Anterior</button>
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => {
                          const show = p === 1 || p === totalPages || Math.abs(p - page) <= 1
                          const isDot = (!show && p === 2 && page > 4) || (!show && p === totalPages - 1 && page < totalPages - 3)
                          if (!show && !isDot) return null
                          if (isDot) return <span key={p}>…</span>
                          return <button key={p} onClick={() => irAPagina(p)} aria-current={p === page ? 'page' : undefined}>{p}</button>
                        })}
                        <button onClick={() => irAPagina(page + 1)} disabled={page === totalPages}>Siguiente →</button>
                      </nav>
                    )}
                  </>
            }
          </div>
        </div>
      </div>

      {/* BARRA FLOTANTE — solo celular */}
      {!filtrosAbiertos && (
        <div className="cat-barra-movil">
          <button onClick={() => setFiltrosAbiertos(true)}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
            Filtros{filtrosActivos.length > 0 && <small>{filtrosActivos.length}</small>}
          </button>
          <label>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" /></svg>
            Ordenar
            <select value={ordenar} onChange={e => { setOrdenar(e.target.value); setPage(1) }} aria-label="Ordenar resultados">
              {ORDENES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </label>
        </div>
      )}
    </div>
  )
}
