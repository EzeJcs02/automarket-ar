import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { linkWhatsapp } from '../lib/whatsapp'
import { DetalleSkeleton, EmptyState } from '../components/Estados'
import { useAuth } from '../context/AuthContext'
import { useComparador } from '../context/ComparadorContext'
import CarCard from '../components/CarCard'
import { setMeta, setCanonical, setPageMeta, resetMeta } from '../lib/seo'
import { fotoProps } from '../lib/imagen'
import { useModalA11y } from '../lib/useModalA11y'
import { getDolarBlue } from '../lib/dolarBlue'

// La key reinicia todo (foto elegida, consulta enviada) al pasar de un auto a otro similar.
export default function AutoDetalle() {
  const { id } = useParams()
  return <Detalle key={id} id={id} />
}

function Detalle({ id }) {
  const navigate = useNavigate()
  const { user, concesionaria, isAdmin } = useAuth()
  const [auto, setAuto] = useState(null)
  const [loading, setLoading] = useState(true)
  const [fotoIdx, setFotoIdx] = useState(0)
  const [zoom, setZoom] = useState(false)
  const zoomRef = useRef(null)
  useModalA11y(zoomRef, () => setZoom(false), zoom)
  const [consulta, setConsulta] = useState({ nombre: '', email: '', telefono: '', mensaje: '' })
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [isFavorito, setIsFavorito] = useState(false)
  const [dolarBlue, setDolarBlue] = useState(null)
  const [autosSimilares, setAutosSimilares] = useState([])
  const [linkCopiado, setLinkCopiado] = useState(false)
  const [erroresConsulta, setErroresConsulta] = useState({})
  const [telCopiado, setTelCopiado] = useState(false)
  const [fetchError, setFetchError] = useState(null)
  const [errorConsulta, setErrorConsulta] = useState(null)

  const esParticular = user && !concesionaria && !isAdmin
  const { agregar, quitar, estaEnLista, lista } = useComparador()
  const [cuotasMeses, setCuotasMeses] = useState(24)
  const [cuotasTNA, setCuotasTNA] = useState(80)

  useEffect(() => {
    getDolarBlue().then(v => { if (v) setDolarBlue(v) })
  }, [])

  useEffect(() => {
    let mounted = true

    async function loadAuto() {
      const { data, error } = await supabase
        .from('autos').select('*, concesionarias(*)').eq('id', id).single()
      if (!mounted) return
      if (error) {
        if (error.code === 'PGRST116') {
          setAuto(null)
          setPageMeta({ title: 'Vehículo no encontrado', path: `/auto/${id}`, noindex: true })
        } else {
          setFetchError('No pudimos cargar este vehículo. Revisá tu conexión e intentá de nuevo.')
        }
        setLoading(false)
        return
      }
      setAuto(data)
      setLoading(false)
      if (data) {
        const title = `${data.marca} ${data.modelo} ${data.anio} — FIORA MARKET`
        const desc = `${data.tipo === 'nuevo' ? 'Nuevo' : 'Usado'} · ${Number(data.kilometraje).toLocaleString('es-AR')} km · ${data.combustible}. ${data.descripcion?.slice(0, 120) || 'Consultá precio y condiciones.'}`
        const img = data.fotos?.[0] || 'https://fioramarket.store/og-image.jpg'
        const url = `https://fioramarket.store/auto/${data.id}`
        document.title = title
        setMeta('description', desc)
        setMeta('robots', 'index, follow')
        setMeta('og:type', 'product')
        setMeta('og:title', title)
        setMeta('og:description', desc)
        setMeta('og:image', img)
        setMeta('og:url', url)
        setMeta('twitter:title', title)
        setMeta('twitter:description', desc)
        setMeta('twitter:image', img)
        setCanonical(`/auto/${data.id}`)

        // JSON-LD Schema.org
        const jsonld = {
          '@context': 'https://schema.org',
          '@type': 'Car',
          name: `${data.marca} ${data.modelo} ${data.anio}`,
          brand: { '@type': 'Brand', name: data.marca },
          model: data.modelo,
          modelDate: String(data.anio),
          mileageFromOdometer: { '@type': 'QuantitativeValue', value: data.kilometraje, unitCode: 'KMT' },
          fuelType: data.combustible,
          color: data.color,
          vehicleTransmission: data.transmision,
          description: data.descripcion || '',
          image: data.fotos?.[0] || '',
          url,
          offers: Number(data.precio_ars || data.precio_usd) > 0 ? {
            '@type': 'Offer',
            price: data.precio_ars || data.precio_usd,
            priceCurrency: data.precio_ars ? 'ARS' : 'USD',
            availability: 'https://schema.org/InStock',
            seller: data.concesionarias ? { '@type': 'AutoDealer', name: data.concesionarias.nombre, address: data.concesionarias.ciudad } : undefined,
          } : undefined,
        }
        let ldEl = document.getElementById('jsonld-auto')
        if (!ldEl) { ldEl = document.createElement('script'); ldEl.id = 'jsonld-auto'; ldEl.type = 'application/ld+json'; document.head.appendChild(ldEl) }
        ldEl.textContent = JSON.stringify(jsonld)

        // Autos similares (misma marca, excluir el actual)
        if (data.marca) {
          const { data: sim } = await supabase.from('autos').select('*, concesionarias(nombre, ciudad, plan)')
            .eq('activo', true).eq('marca', data.marca).neq('id', id).limit(4)
          if (mounted) setAutosSimilares(sim || [])
        }
      }
    }

    loadAuto()
    // Dedupe: 1 vista por auto por sesión del navegador
    // (sin .then() supabase-js arma el pedido pero nunca lo manda)
    const sumarVista = () => supabase.rpc('incrementar_vistas', { auto_id: id }).then(({ error }) => { if (error) console.error('No se pudo contar la vista:', error.message) })
    try {
      const key = `viewed:${id}`
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1')
        sumarVista()
      }
    } catch {
      sumarVista()
    }
    return () => {
      mounted = false
      resetMeta()
    }
  }, [id])

  useEffect(() => {
    if (!esParticular) return
    supabase.from('favoritos').select('id').eq('user_id', user.id).eq('auto_id', id).single()
      .then(({ data }) => setIsFavorito(!!data))
  }, [user, id, esParticular])

  async function toggleFavorito() {
    if (!user) { navigate('/login'); return }
    if (isFavorito) {
      await supabase.from('favoritos').delete().eq('user_id', user.id).eq('auto_id', id)
      setIsFavorito(false)
    } else {
      await supabase.from('favoritos').insert({ user_id: user.id, auto_id: id })
      setIsFavorito(true)
    }
  }

  async function enviarConsulta() {
    const errs = {}
    if (!consulta.nombre.trim()) errs.nombre = 'El nombre es requerido'
    if (!consulta.email.trim()) errs.email = 'El email es requerido'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(consulta.email)) errs.email = 'Ingresá un email válido'
    if (!consulta.mensaje.trim()) errs.mensaje = 'El mensaje es requerido'
    setErroresConsulta(errs)
    if (Object.keys(errs).length > 0) return
    setEnviando(true)
    setErrorConsulta(null)
    const { error: insertError } = await supabase.from('consultas').insert({
      auto_id: auto.id,
      concesionaria_id: auto.concesionaria_id,
      nombre_comprador: consulta.nombre,
      email_comprador: consulta.email,
      telefono_comprador: consulta.telefono || null,
      mensaje: consulta.mensaje,
      canal: 'formulario'
    })
    if (insertError) {
      setEnviando(false)
      setErrorConsulta('No pudimos enviar tu consulta. Intentá de nuevo en unos minutos.')
      return
    }
    // Notificar al vendedor por email
    fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'consulta', auto_id: auto.id, nombre: consulta.nombre, email: consulta.email, mensaje: consulta.mensaje, telefono: consulta.telefono || null }),
    }).catch(() => {})
    // Confirmación al comprador
    fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'confirma',
        email: consulta.email,
        nombre: consulta.nombre,
        auto: `${auto.marca} ${auto.modelo} ${auto.anio}`,
        concesionaria: auto.concesionarias?.nombre || 'el vendedor',
        auto_id: auto.id,
      }),
    }).catch(() => {})
    setEnviando(false)
    setEnviado(true)
  }

  function formatPrice(n) {
    if (!n) return 'Consultar'
    return '$' + Number(n).toLocaleString('es-AR')
  }

  if (loading) return <div className="page-wrapper"><div className="responsive-section" style={{ padding: '0 4rem' }}><DetalleSkeleton /></div></div>
  if (fetchError) return (
    <div className="page-wrapper" style={{ padding: '4rem', textAlign: 'center' }}>
      <p style={{ color: '#dc2626', marginBottom: '1rem' }}>⚠ {fetchError}</p>
      <button className="btn-secondary" onClick={() => window.location.reload()}>Reintentar</button>
    </div>
  )
  if (!auto) return <div className="page-wrapper"><div className="responsive-section" style={{ padding: '4rem' }}><EmptyState titulo="Vehículo no encontrado" texto="Puede que la publicación haya sido pausada o eliminada." accion="Ver el catálogo" to="/catalogo" /></div></div>

  const fotos = auto.fotos || []
  const c = auto.concesionarias
  const whatsapp = c ? (c.whatsapp || c.telefono) : auto.whatsapp
  const telefono = c?.telefono ? c.telefono.replace(/[^\d+]/g, '') : ''
  const numero = c ? (c.whatsapp || c.telefono || '') : ''
  const waHref = linkWhatsapp(whatsapp, `Hola! Me interesa el ${auto.marca} ${auto.modelo} ${auto.anio} que vi en FIORA MARKET: ${window.location.href}`)

  return (
    <div className="page-wrapper">
      {/* ZOOM MODAL */}
      {zoom && (
        <div ref={zoomRef} role="dialog" aria-modal="true" aria-label="Foto ampliada" className="zona-oscura" onClick={() => setZoom(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.92)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'zoom-out' }}>
          <img src={fotos[fotoIdx]} alt={auto.modelo} style={{ maxWidth: '90vw', maxHeight: '90vh', objectFit: 'contain', borderRadius: 'var(--radius-lg)' }} />
          <button type="button" aria-label="Cerrar" style={{ position: 'absolute', top: '2rem', right: '2rem', color: 'var(--white)', fontSize: '24px', cursor: 'pointer', background: 'rgba(255,255,255,.1)', border: 0, padding: 0, width: '44px', height: '44px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
          {fotos.length > 1 && (
            <div style={{ position: 'absolute', bottom: '1.5rem', display: 'flex' }}>
              {fotos.map((_, i) => (
                <button type="button" key={i} aria-label={`Ver foto ${i + 1}`} aria-pressed={i === fotoIdx} onClick={e => { e.stopPropagation(); setFotoIdx(i) }} style={{ width: '26px', height: '32px', padding: 0, border: 0, background: 'none', cursor: 'pointer', display: 'grid', placeItems: 'center' }}>
                  <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: i === fotoIdx ? 'var(--white)' : 'rgba(255,255,255,.35)', transition: 'background .2s' }} />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="cat-contenedor ad-volver">
        <button onClick={() => navigate(`/catalogo${sessionStorage.getItem('catalogo') || ''}`)} className="ad-volver__btn">← Volver al catálogo</button>
      </div>

      <div className="autodetalle-layout">
        {/* FOTOS */}
        <div className="autodetalle-photos">

          {/* FOTO PRINCIPAL */}
          <div onClick={() => fotos.length > 0 && setZoom(true)}
            onKeyDown={e => { if (fotos.length > 0 && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setZoom(true) } }}
            role={fotos.length > 0 ? 'button' : undefined}
            tabIndex={fotos.length > 0 ? 0 : undefined}
            aria-label={fotos.length > 0 ? 'Ampliar foto' : undefined}
            style={{ width: '100%', height: 'clamp(200px, 45vw, 450px)', background: 'linear-gradient(135deg, var(--gray2), var(--gray1))', borderRadius: 'var(--radius-lg)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem', overflow: 'hidden', cursor: fotos.length > 0 ? 'zoom-in' : 'default', position: 'relative' }}>
            {fotos.length > 0
              ? <img {...fotoProps(fotos[fotoIdx], 1280)} fetchPriority="high" alt={auto.modelo} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%' }}><svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="var(--gray3)" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" opacity=".2"><path d="M5 17H3a2 2 0 01-2-2v-4l2.5-6h13L19 11v4a2 2 0 01-2 2h-2"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="17.5" r="2.5"/></svg></div>
            }
            {fotos.length > 0 && (
              <div style={{ position: 'absolute', bottom: '12px', right: '12px', background: 'rgba(20,20,20,.75)', color: '#fff', fontSize: '12px', fontWeight: 600, padding: '5px 12px', borderRadius: '100px' }}>
                {fotos.length > 1 ? `${fotoIdx + 1} / ${fotos.length} · Ampliar` : 'Ampliar'}
              </div>
            )}
          </div>

          {/* MINIATURAS */}
          {fotos.length > 1 && (
            <div className="ad-minis">
              {fotos.map((f, i) => (
                <div key={i} onClick={() => setFotoIdx(i)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFotoIdx(i) } }}
                  role="button"
                  tabIndex={0}
                  aria-label={`Ver foto ${i + 1}`}
                  aria-pressed={i === fotoIdx}
                  style={{ width: '90px', height: '65px', flexShrink: 0, borderRadius: 'var(--radius)', overflow: 'hidden', border: `2px solid ${i === fotoIdx ? 'var(--accent)' : 'transparent'}`, cursor: 'pointer', opacity: i === fotoIdx ? 1 : 0.6, transition: 'all .2s' }}
                  onMouseEnter={e => e.currentTarget.style.opacity = 1}
                  onMouseLeave={e => e.currentTarget.style.opacity = i === fotoIdx ? 1 : 0.6}>
                  <img {...fotoProps(f, 160)} loading="lazy" fetchPriority="low" alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* COLUMNA DERECHA: precio y contacto primero */}
        <aside className="autodetalle-sidebar">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <span className="ad-pill">{auto.tipo === 'nuevo' ? 'Nuevo' : 'Usado'}</span>
                <span style={{ fontSize: '14px', color: 'var(--gray4)' }}>{auto.marca} · {auto.anio}</span>
              </div>
              <h1 className="ad-titulo">{auto.modelo}</h1>
            </div>
            {esParticular && (
              <button onClick={toggleFavorito} aria-pressed={isFavorito}
                style={{ background: isFavorito ? 'var(--accent)' : '#fff', color: isFavorito ? '#fff' : 'var(--white)', border: 0, borderRadius: '50%', width: '42px', height: '42px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontSize: '18px', transition: 'all .2s', flexShrink: 0 }}
                title={isFavorito ? 'Quitar de favoritos' : 'Guardar en favoritos'} aria-label={isFavorito ? 'Quitar de favoritos' : 'Guardar en favoritos'}>
                {isFavorito ? '♥' : '♡'}
              </button>
            )}
          </div>

          {/* PRECIO + CONTACTO */}
          <div className="ad-caja">
            {(Number(auto.precio_ars) > 0 || Number(auto.precio_usd) > 0) ? (
              <div style={{ marginBottom: '16px' }}>
                {Number(auto.precio_ars) > 0 && <div className="ad-precio">{formatPrice(auto.precio_ars)}</div>}
                {(() => {
                  const usd = Number(auto.precio_usd)
                  const ars = Number(auto.precio_ars)
                  const usdCalc = (!usd && ars > 0 && dolarBlue && isFinite(ars / dolarBlue)) ? Math.round(ars / dolarBlue) : usd
                  const esAprox = !usd && !!usdCalc
                  if (!usdCalc) return null
                  return (
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: ars > 0 ? '4px' : '0' }}>
                      <div className={ars > 0 ? '' : 'ad-precio'} style={ars > 0 ? { fontSize: '15px', color: 'var(--gray4)', fontWeight: 600 } : undefined}>
                        USD {usdCalc.toLocaleString('es-AR')}
                      </div>
                      {esAprox && <div style={{ fontSize: '12px', color: 'var(--gray4)' }}>(aprox. dólar blue)</div>}
                    </div>
                  )
                })()}
              </div>
            ) : (
              <div className="ad-precio" style={{ marginBottom: '16px' }}>Precio a consultar</div>
            )}

            {waHref ? (
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="pill-btn pill-btn--wa ad-btn-principal">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11.99 0C5.37 0 0 5.373 0 12c0 2.117.554 4.104 1.523 5.83L.057 23.998l6.306-1.654A11.954 11.954 0 0011.99 24C18.627 24 24 18.627 24 12S18.627 0 11.99 0zm.01 21.818a9.818 9.818 0 01-5.002-1.368l-.36-.214-3.733.979 1-3.64-.234-.374a9.818 9.818 0 119.33 4.617z"/></svg>
                Consultar por WhatsApp
              </a>
            ) : (
              <a href="#consulta" className="pill-btn pill-btn--negro ad-btn-principal">Enviar consulta</a>
            )}
            {numero && (
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                {telefono && <a href={`tel:${telefono}`} className="pill-btn pill-btn--borde" style={{ flex: 1, padding: '10px' }}>Llamar</a>}
                <button onClick={() => { navigator.clipboard.writeText(numero); setTelCopiado(true); setTimeout(() => setTelCopiado(false), 2000) }}
                  className="pill-btn pill-btn--borde" style={{ flex: 1, padding: '10px', color: telCopiado ? '#15803d' : undefined }}>
                  {telCopiado ? '✓ Copiado' : 'Copiar número'}
                </button>
              </div>
            )}
            {waHref && <a href="#consulta" className="ad-enlace">o dejá tu consulta por escrito ↓</a>}
          </div>

          {/* PUBLICADO POR */}
          {(() => {
            const contenido = (
              <>
                {c?.logo_url
                  ? <img src={c.logo_url} alt="" style={{ width: '44px', height: '44px', borderRadius: '12px', objectFit: 'cover', flexShrink: 0 }} />
                  : <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: c ? '#141414' : 'var(--gray2)', color: c ? '#fff' : 'var(--gray4)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '18px' }}>
                      {c ? (c.nombre?.[0]?.toUpperCase() || 'C') : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>}
                    </div>
                }
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '12px', color: 'var(--gray4)' }}>Publicado por</div>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--white)' }}>{c ? c.nombre : (auto.nombre_vendedor || 'Particular')}</div>
                  {c?.ciudad && <div style={{ fontSize: '13px', color: 'var(--gray4)' }}>{c.ciudad}</div>}
                </div>
                {c && <span style={{ fontSize: '13px', fontWeight: 700, whiteSpace: 'nowrap' }}>Ver agencia →</span>}
              </>
            )
            return c
              ? <Link to={`/concesionaria/${auto.concesionaria_id}`} className="ad-vendedor">{contenido}</Link>
              : <div className="ad-vendedor">{contenido}</div>
          })()}

          {/* COMPARADOR Y COMPARTIR */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
            {estaEnLista(auto.id) ? (
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', width: '100%' }}>
                <span style={{ fontSize: '13px', color: '#15803d', fontWeight: 600 }}>✓ En el comparador</span>
                <button onClick={() => quitar(auto.id)} style={{ fontSize: '13px', color: 'var(--gray4)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>Quitar</button>
                {lista.length >= 2 && (
                  <button onClick={() => navigate('/comparador')} style={{ fontSize: '13px', color: 'var(--accent)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700 }}>Ver comparación →</button>
                )}
              </div>
            ) : (
              <button onClick={() => agregar(auto)} disabled={lista.length >= 3} className="pill-btn pill-btn--borde" style={{ flex: '1 1 100%', padding: '10px', fontSize: '13.5px' }}>
                {lista.length >= 3 ? 'Comparador lleno (máx. 3)' : '⇄ Agregar al comparador'}
              </button>
            )}
            <button onClick={() => {
              const url = window.location.href
              const txt = `${auto.marca} ${auto.modelo} ${auto.anio} — ${auto.tipo === 'nuevo' ? 'Nuevo' : 'Usado'}`
              window.open(`https://wa.me/?text=${encodeURIComponent(txt + '\n' + url)}`, '_blank')
            }} className="ad-compartir">Compartir</button>
            <button onClick={() => {
              navigator.clipboard.writeText(window.location.href)
              setLinkCopiado(true)
              setTimeout(() => setLinkCopiado(false), 2000)
            }} className="ad-compartir" style={{ color: linkCopiado ? '#15803d' : undefined }}>
              {linkCopiado ? '✓ Copiado' : 'Copiar link'}
            </button>
            <button onClick={() => window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(`${auto.marca} ${auto.modelo} ${auto.anio} en FIORA MARKET`)}&url=${encodeURIComponent(window.location.href)}`, '_blank')}
              className="ad-compartir" aria-label="Compartir en X" style={{ flex: '0 0 auto' }}>
              𝕏
            </button>
          </div>

          {/* CALCULADORA DE CUOTAS */}
          {Number(auto.precio_ars) > 0 && (() => {
            const capital = Number(auto.precio_ars)
            const safeTNA = Math.min(Math.max(Number(cuotasTNA) || 0, 0), 500)
            const tnaDecimal = safeTNA / 100
            const tem = tnaDecimal / 12
            const cuota = tem === 0 ? capital / cuotasMeses : capital * (tem * Math.pow(1 + tem, cuotasMeses)) / (Math.pow(1 + tem, cuotasMeses) - 1)
            const cuotaDisplay = isFinite(cuota) && cuota > 0 ? `$${Math.round(cuota).toLocaleString('es-AR')}` : '—'
            return (
              <div className="ad-caja">
                <div className="ad-subtitulo">Calculadora de cuotas</div>
                <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
                  <label style={{ fontSize: '12px', color: 'var(--gray4)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    Plazo
                    <select value={cuotasMeses} onChange={e => setCuotasMeses(Number(e.target.value))} className="cat-input">
                      {[6,12,18,24,36,48,60].map(m => <option key={m} value={m}>{m} meses</option>)}
                    </select>
                  </label>
                  <label style={{ fontSize: '12px', color: 'var(--gray4)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    TNA %
                    <input type="number" value={cuotasTNA} className="cat-input"
                      onChange={e => {
                        const v = Number(e.target.value)
                        if (!isFinite(v)) return
                        setCuotasTNA(Math.min(Math.max(v, 0), 500))
                      }}
                      min="0" max="500" />
                  </label>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--fondo)', padding: '12px 14px', borderRadius: 'var(--radius)' }}>
                  <div style={{ fontSize: '13px', color: 'var(--gray4)' }}>{cuotasMeses} cuotas de</div>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '20px', color: 'var(--white)' }}>{cuotaDisplay}</div>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--gray4)', marginTop: '6px' }}>Estimación orientativa. Consultá con tu banco o financiera.</div>
              </div>
            )
          })()}
        </aside>

        {/* DETALLES */}
        <div className="autodetalle-detalles">
          <h2 className="ad-seccion">Especificaciones</h2>
          <dl className="ad-bloque ad-specs">
            {[['Año', auto.anio],
              ['Kilometraje', auto.kilometraje === 0 ? '0 km' : `${Number(auto.kilometraje).toLocaleString('es-AR')} km`],
              ['Combustible', auto.combustible],
              ['Transmisión', auto.transmision],
              ['Color', auto.color],
              ['Estado', auto.tipo === 'nuevo' ? 'Nuevo' : 'Usado']]
              .filter(([, v]) => v).map(([label, val]) => (
              <div key={label}><dt>{label}</dt><dd>{val}</dd></div>
            ))}
          </dl>

          {auto.descripcion && (
            <>
              <h2 className="ad-seccion">Descripción</h2>
              <p className="ad-bloque ad-descripcion">
                {auto.descripcion}
              </p>
            </>
          )}

          {/* CONSULTA POR ESCRITO */}
          <div id="consulta" className="ad-consulta">
            <h2 className="ad-seccion" style={{ marginTop: 0 }}>Enviá tu consulta</h2>
            {enviado
              ? <div style={{ padding: '1rem', background: '#ecfdf3', color: '#166534', borderRadius: 'var(--radius)', textAlign: 'center', fontWeight: 600 }}>✓ Mensaje enviado. {c ? 'La agencia' : 'El vendedor'} te va a responder por email.</div>
              : <>
                  <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px' }}>
                    <div className="form-field">
                      <label>Nombre *</label>
                      <input aria-label="Nombre" type="text" placeholder="Ej: Juan Pérez" value={consulta.nombre} onChange={e => { setConsulta(p => ({ ...p, nombre: e.target.value })); setErroresConsulta(p => ({ ...p, nombre: '' })) }} style={erroresConsulta.nombre ? { borderColor: '#dc2626' } : {}} />
                      {erroresConsulta.nombre && <div role="alert" style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>⚠ {erroresConsulta.nombre}</div>}
                    </div>
                    <div className="form-field">
                      <label>Email *</label>
                      <input aria-label="Email" type="email" placeholder="tu@email.com" value={consulta.email} onChange={e => { setConsulta(p => ({ ...p, email: e.target.value })); setErroresConsulta(p => ({ ...p, email: '' })) }} style={erroresConsulta.email ? { borderColor: '#dc2626' } : {}} />
                      {erroresConsulta.email && <div role="alert" style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>⚠ {erroresConsulta.email}</div>}
                    </div>
                  </div>
                  <div className="form-field">
                    <label>Teléfono (opcional)</label>
                    <input aria-label="Teléfono (opcional)" type="tel" placeholder="Ej: +54 387 000-0000" value={consulta.telefono} onChange={e => setConsulta(p => ({ ...p, telefono: e.target.value }))} />
                  </div>
                  <div className="form-field">
                    <label>Mensaje *</label>
                    <textarea aria-label="Mensaje" placeholder="Hola, me interesa este vehículo..." value={consulta.mensaje} onChange={e => { setConsulta(p => ({ ...p, mensaje: e.target.value })); setErroresConsulta(p => ({ ...p, mensaje: '' })) }} style={{ minHeight: '100px', ...(erroresConsulta.mensaje ? { borderColor: '#dc2626' } : {}) }} />
                    {erroresConsulta.mensaje && <div role="alert" style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>⚠ {erroresConsulta.mensaje}</div>}
                  </div>
                  <button className="pill-btn pill-btn--negro" onClick={enviarConsulta} disabled={enviando} style={{ marginTop: '0.5rem' }}>
                    {enviando ? 'Enviando...' : 'Enviar consulta'}
                  </button>
                  {errorConsulta && (
                    <div role="alert" style={{ color: '#dc2626', fontSize: '13px', marginTop: '8px' }}>⚠ {errorConsulta}</div>
                  )}
                </>
            }
          </div>
        </div>
      </div>

      {/* AUTOS SIMILARES */}
      {autosSimilares.length > 0 && (
        <section className="cat-contenedor" style={{ paddingBottom: '56px' }}>
          <h2 className="ad-seccion" style={{ fontSize: '24px' }}>También te puede interesar</h2>
          <div className="cat-grilla">
            {autosSimilares.map(a => <CarCard key={a.id} auto={a} />)}
          </div>
        </section>
      )}
    </div>
  )
}
