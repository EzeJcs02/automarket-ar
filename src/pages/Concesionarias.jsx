import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Skeleton, PanelSkeleton, EmptyState } from '../components/Estados'
import { useAuth } from '../context/AuthContext'
import { setPageMeta, resetMeta } from '../lib/seo'
import { GuiaBoton } from '../components/GuiaModal'
import { ConcesionariaPortada } from '../components/ConcesionariaPortada'
import { colorDe } from '../lib/marca'
import PageHeader, { PageBuscador } from '../components/PageHeader'

const COLORS = ['var(--accent)', '#1a7a4a', '#185FA5', '#a07a1c', '#7F77DD', '#D85A30']
const PLAN = { premium: 'Plan Premium', pro: 'Plan Pro', basico: 'Plan Básico' }

function LogoConc({ c, i, size = 64 }) {
  const radio = Math.round(size / 4)
  if (c.logo_url) {
    return <img src={c.logo_url} alt="" style={{ width: size, height: size, borderRadius: radio, objectFit: 'cover', flexShrink: 0 }} />
  }
  return (
    <div aria-hidden="true" style={{ width: size, height: size, borderRadius: radio, background: COLORS[i % COLORS.length], display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: size * 0.42, flexShrink: 0, color: '#fff' }}>
      {c.nombre?.[0]?.toUpperCase()}
    </div>
  )
}

const IconoPin = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" /></svg>
const IconoCheck = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>
const IconoWa = () => <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11.99 0C5.37 0 0 5.373 0 12c0 2.117.554 4.104 1.523 5.83L.057 23.998l6.306-1.654A11.954 11.954 0 0011.99 24C18.627 24 24 18.627 24 12S18.627 0 11.99 0zm.01 21.818a9.818 9.818 0 01-5.002-1.368l-.36-.214-3.733.979 1-3.64-.234-.374a9.818 9.818 0 119.33 4.617z" /></svg>

const waLink = c => `https://wa.me/${c.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent('Hola! Vi su concesionaria en FIORA MARKET')}`

export function Concesionarias() {
  const [lista, setLista] = useState([])
  const [stock, setStock] = useState({})
  const [resenas, setResenas] = useState({})
  const [loading, setLoading] = useState(true)
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => {
    setPageMeta({ title: 'Concesionarias', description: 'Encontrá la concesionaria ideal. Agencias verificadas de Salta y el NOA con catálogo online, reseñas y contacto directo.', path: '/concesionarias' })
    Promise.all([
      supabase.from('concesionarias').select('*').eq('aprobada', true).order('destacada', { ascending: false }).order('nombre'),
      supabase.from('autos').select('concesionaria_id, fotos').eq('activo', true).order('destacado', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }),
      supabase.from('resenas').select('concesionaria_id, rating'),
    ]).then(([conc, autos, res]) => {
      // Cantidad de vehículos publicados y las primeras fotos de cada agencia
      const s = {}
      for (const a of autos.data || []) {
        const x = (s[a.concesionaria_id] ||= { n: 0, fotos: [] })
        x.n++
        if (a.fotos?.[0] && x.fotos.length < 3) x.fotos.push(a.fotos[0])
      }
      const r = {}
      for (const x of res.data || []) {
        const y = (r[x.concesionaria_id] ||= { suma: 0, n: 0 })
        y.suma += x.rating; y.n++
      }
      setStock(s)
      setResenas(r)
      setLista(conc.data || [])
      setLoading(false)
    })
  }, [])

  const q = busqueda.trim().toLowerCase()
  const filtradas = q ? lista.filter(c => c.nombre?.toLowerCase().includes(q) || c.ciudad?.toLowerCase().includes(q)) : lista
  const destacadas = q ? [] : lista.filter(c => c.destacada)
  const totalAutos = Object.values(stock).reduce((s, x) => s + x.n, 0)
  const datos = c => ({ stock: stock[c.id] || { n: 0, fotos: [] }, resena: resenas[c.id] })

  return (
    <div className="page-wrapper">
      <PageHeader compacto titulo="Concesionarias de Salta" aside={
        <PageBuscador value={busqueda} onChange={setBusqueda} placeholder="Buscar agencia por nombre o ciudad" label="Buscar concesionarias por nombre o ciudad" />
      }>
        <p>{loading ? 'Agencias verificadas de Salta y el NOA' : `${lista.length} agencia${lista.length !== 1 ? 's' : ''} verificada${lista.length !== 1 ? 's' : ''} · ${totalAutos} vehículo${totalAutos !== 1 ? 's' : ''} publicado${totalAutos !== 1 ? 's' : ''}`}</p>
      </PageHeader>

      <div className="cat-contenedor">
        {loading ? (
          <div className="ag-grilla" style={{ marginTop: '32px' }}>
            {[1, 2, 3].map(i => <Skeleton key={i} h={260} r="20px" />)}
          </div>
        ) : (
          <>
            {destacadas.length > 0 && (
              <section>
                <div className="sec-titulo"><h2>{destacadas.length > 1 ? 'Destacadas' : 'Destacada'}</h2></div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {destacadas.map(c => <AgenciaCard key={c.id} c={c} i={lista.indexOf(c)} {...datos(c)} destacada />)}
                </div>
              </section>
            )}

            <section>
              <div className="sec-titulo">
                <h2>{q ? `${filtradas.length} resultado${filtradas.length !== 1 ? 's' : ''}` : 'Todas las agencias'}</h2>
                <GuiaBoton seccion="agencias" />
              </div>
              {q && filtradas.length === 0
                ? <p style={{ color: 'var(--gray4)', fontSize: '15px', margin: '0 0 56px' }}>No hay agencias que coincidan con “{busqueda.trim()}”.</p>
                : (
                  <div className="ag-grilla">
                    {filtradas.map(c => <AgenciaCard key={c.id} c={c} i={lista.indexOf(c)} {...datos(c)} />)}
                    {!q && (
                      <div className="ag-sumate">
                        <strong>¿Tenés una agencia en Salta o el NOA?</strong>
                        <ul>
                          <li><IconoCheck /> Publicá tu stock con fotos y precios</li>
                          <li><IconoCheck /> Tu propia página con tu logo</li>
                          <li><IconoCheck /> Consultas directas por WhatsApp</li>
                        </ul>
                        <Link to="/registro" className="pill-btn pill-btn--blanco">Sumar mi agencia →</Link>
                      </div>
                    )}
                  </div>
                )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}

function AgenciaCard({ c, i, stock, resena, destacada = false }) {
  const url = `/concesionaria/${c.id}`
  const n = stock.n
  const vehiculos = `${n} vehículo${n !== 1 ? 's' : ''}`
  return (
    <article className={`ag-card${destacada ? ' ag-card--destacada' : ''}`}>
      <div className="ag-card__info">
        <div className="ag-card__cabeza">
          <LogoConc c={c} i={i} size={destacada ? 72 : 54} />
          <div>
            <Link to={url} className="ag-card__nombre">{c.nombre}</Link>
            {(c.direccion || c.ciudad) && (
              <div className="ag-card__dir"><IconoPin />{destacada ? [c.direccion, c.ciudad].filter(Boolean).join(' · ') : c.ciudad || c.direccion}</div>
            )}
          </div>
        </div>
        <div className="ag-sellos">
          <span className="ag-sello ag-sello--ok"><IconoCheck /> Verificada</span>
          {resena && <span className="ag-sello">★ {(resena.suma / resena.n).toFixed(1).replace('.', ',')} · {resena.n} reseña{resena.n !== 1 ? 's' : ''}</span>}
          <span className="ag-sello">{vehiculos}</span>
          {PLAN[c.plan] && <span className="ag-sello">{PLAN[c.plan]}</span>}
        </div>
        {c.descripcion && <p className="ag-card__desc">{c.descripcion}</p>}
        {!destacada && <Fotos stock={stock} />}
        <div className="ag-acciones">
          <Link to={url} className={`pill-btn ${destacada ? 'pill-btn--negro' : 'pill-btn--borde'}`}>{destacada && n > 0 ? `Ver los ${vehiculos}` : 'Ver stock'}{destacada && ' →'}</Link>
          {c.whatsapp && (
            <a href={waLink(c)} target="_blank" rel="noopener noreferrer" className={`pill-btn pill-btn--wa${destacada ? '' : ' pill-btn--icono'}`} aria-label={`WhatsApp de ${c.nombre}`}>
              <IconoWa />{destacada && 'WhatsApp'}
            </a>
          )}
        </div>
      </div>
      {destacada && <Fotos stock={stock} />}
    </article>
  )
}

function Fotos({ stock }) {
  if (stock.fotos.length === 0) return <div className="ag-fotos ag-fotos--vacio">Todavía no publicó vehículos</div>
  const resto = stock.n - stock.fotos.length
  return (
    <div className="ag-fotos">
      {stock.fotos.map(f => <img key={f} src={f} alt="" loading="lazy" />)}
      {resto > 0 && <span>+{resto}</span>}
    </div>
  )
}

export function ConcesionariaDetalle() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [c, setC] = useState(null)
  const [autos, setAutos] = useState([])
  const [resenas, setResenas] = useState([])
  const [loading, setLoading] = useState(true)
  const [resenaForm, setResenaForm] = useState({ nombre: '', rating: 5, comentario: '' })
  const [resenaEnviando, setResenaEnviando] = useState(false)
  const [resenaOk, setResenaOk] = useState(false)
  const [resenaError, setResenaError] = useState('')

  const { id } = useParams()

  useEffect(() => {
    supabase.from('concesionarias').select('*').eq('id', id).single().then(({ data }) => {
      setC(data)
      if (data) {
        setPageMeta({
          title: data.nombre,
          description: `${data.nombre} en ${data.ciudad || 'Argentina'}. ${data.descripcion?.slice(0, 120) || 'Catálogo online de vehículos nuevos y usados.'}`,
          image: data.logo_url || data.portada_url || undefined,
          path: `/concesionaria/${data.id}`,
        })
      }
    })
    supabase.from('autos').select('*').eq('concesionaria_id', id).eq('activo', true).then(({ data }) => {
      setAutos(data || [])
      setLoading(false)
    })
    supabase.from('resenas').select('*').eq('concesionaria_id', id).order('created_at', { ascending: false }).then(({ data }) => setResenas(data || []))
    return () => resetMeta()
  }, [id])

  async function enviarResena() {
    if (!resenaForm.nombre.trim() || !resenaForm.comentario.trim()) return
    setResenaEnviando(true)
    setResenaError('')
    const { error } = await supabase.from('resenas').insert({
      concesionaria_id: id,
      user_id: user?.id || null,
      nombre: resenaForm.nombre.trim(),
      rating: resenaForm.rating,
      comentario: resenaForm.comentario.trim(),
    })
    setResenaEnviando(false)
    if (error) {
      setResenaError('No se pudo publicar la reseña. Intentá nuevamente.')
      return
    }
    setResenaOk(true)
    setResenaForm({ nombre: '', rating: 5, comentario: '' })
    const { data } = await supabase.from('resenas').select('*').eq('concesionaria_id', id).order('created_at', { ascending: false })
    setResenas(data || [])
  }

  const promedioRating = resenas.length > 0 ? (resenas.reduce((s, r) => s + r.rating, 0) / resenas.length).toFixed(1) : null

  function formatPrice(n) {
    if (!n) return 'Consultar'
    return '$' + Number(n).toLocaleString('es-AR')
  }

  if (loading) return <div className="page-wrapper"><div className="responsive-section" style={{ padding: '2.5rem 4rem' }}><PanelSkeleton stats={0} filas={4} /></div></div>
  if (!c) return <div className="page-wrapper"><div className="responsive-section" style={{ padding: '4rem' }}><EmptyState titulo="Concesionaria no encontrada" texto="Puede que ya no esté disponible en FIORA MARKET." accion="Ver concesionarias" to="/concesionarias" /></div></div>

  return (
    <div className="page-wrapper">
      {/* VOLVER */}
      <div className="responsive-section" style={{ padding: '1.5rem 4rem', borderBottom: '1px solid var(--gray2)' }}>
        <button onClick={() => navigate('/concesionarias')} style={{ fontSize: '13px', color: 'var(--gray4)', cursor: 'pointer', fontFamily: 'var(--font-mono)', letterSpacing: '.05em', background: 'none', border: 'none', padding: 0 }}
          onMouseEnter={e => e.currentTarget.style.color = 'var(--white)'}
          onMouseLeave={e => e.currentTarget.style.color = 'var(--gray4)'}>
          ← Volver a concesionarias
        </button>
      </div>

      {/* PORTADA PERSONALIZABLE */}
      <ConcesionariaPortada key={c.id} c={c} onUpdate={datos => setC(prev => ({ ...prev, ...datos }))} />

      {/* DATOS DE CONTACTO + MÉTRICAS */}
      <div className="conc-datos responsive-section">
        <div className="conc-datos__contacto">
          {(c.direccion || c.ciudad) && (
            <div className="conc-datos__dir">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={colorDe(c)} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" /></svg>
              {[c.direccion, c.ciudad].filter(Boolean).join(', ')}
            </div>
          )}
          {c.descripcion && <p className="conc-datos__desc">{c.descripcion}</p>}
          <div className="conc-datos__btns">
            {c.whatsapp && (
              <a className="conc-chip conc-chip--wa" target="_blank" rel="noopener noreferrer"
                href={`https://wa.me/${c.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent('Hola! Vi su concesionaria en FIORA MARKET')}`}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M11.99 0C5.37 0 0 5.373 0 12c0 2.117.554 4.104 1.523 5.83L.057 23.998l6.306-1.654A11.954 11.954 0 0011.99 24C18.627 24 24 18.627 24 12S18.627 0 11.99 0zm.01 21.818a9.818 9.818 0 01-5.002-1.368l-.36-.214-3.733.979 1-3.64-.234-.374a9.818 9.818 0 119.33 4.617z" /></svg>
                WhatsApp
              </a>
            )}
            {c.telefono && (
              <a className="conc-chip" href={`tel:${c.telefono}`}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={colorDe(c)} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.81a19.79 19.79 0 01-3.07-8.68A2 2 0 012 .18h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L6.09 7.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 14.92z" /></svg>
                <span style={{ fontFamily: 'var(--font-mono)', letterSpacing: '.04em' }}>{c.telefono}</span>
              </a>
            )}
            {c.email && (
              <a className="conc-chip" href={`mailto:${c.email}`}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={colorDe(c)} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></svg>
                {c.email}
              </a>
            )}
          </div>
        </div>

        <div className="conc-datos__metricas">
          <div>
            <div className="conc-metrica__n">{autos.length}</div>
            <div className="conc-metrica__l">Autos publicados</div>
          </div>
          <div>
            <div className="conc-metrica__n">{autos.filter(a => a.tipo === 'nuevo').length}</div>
            <div className="conc-metrica__l">Nuevos</div>
          </div>
          <div>
            <div className="conc-metrica__n">{autos.filter(a => a.tipo === 'usado').length}</div>
            <div className="conc-metrica__l">Usados</div>
          </div>
          {promedioRating && (
            <div>
              <div className="conc-metrica__n" style={{ color: '#a07a1c' }}>{promedioRating} <span style={{ fontSize: '24px' }}>★</span></div>
              <div className="conc-metrica__l">{resenas.length} reseña{resenas.length !== 1 ? 's' : ''}</div>
            </div>
          )}
        </div>
      </div>

      {/* STOCK */}
      <div className="responsive-section" style={{ padding: '2rem 4rem', borderBottom: '1px solid var(--gray2)' }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '1.5rem' }}>Stock disponible</div>
        {autos.length === 0
          ? <p style={{ color: 'var(--gray4)', fontSize: '15px' }}>Esta concesionaria no tiene autos publicados todavía.</p>
          : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(300px,100%),1fr))', gap: '1.5rem' }}>
              {autos.map(a => (
                <div key={a.id} className="car-card" onClick={() => navigate(`/auto/${a.id}`)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/auto/${a.id}`) } }}
                  role="link"
                  tabIndex={0}
                  aria-label={`Ver ${a.marca} ${a.modelo}`}
                >
                  {a.fotos?.[0]
                    ? <img className="car-img-real" src={a.fotos[0]} alt={a.modelo} />
                    : <div className="car-img-placeholder">🚗</div>
                  }
                  <span className={`car-badge ${a.tipo === 'nuevo' ? 'badge-new' : 'badge-used'}`}>{a.tipo === 'nuevo' ? 'Nuevo' : 'Usado'}</span>
                  <div className="car-body">
                    <div className="car-brand">{a.marca}</div>
                    <div className="car-name">{a.modelo}</div>
                    <div className="car-specs"><span>{a.anio}</span><span>{a.kilometraje === 0 ? '0 km' : `${Number(a.kilometraje).toLocaleString('es-AR')} km`}</span></div>
                    <div className="car-price">{formatPrice(a.precio_ars)}</div>
                  </div>
                </div>
              ))}
            </div>
        }
      </div>

      {/* RESEÑAS */}
      <div className="responsive-section" style={{ padding: '3rem 4rem' }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.12em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '2rem' }}>
          Reseñas{resenas.length > 0 ? ` · ${resenas.length}` : ''}
        </div>

        {/* FORM */}
        <div style={{ background: 'var(--gray1)', border: '1px solid var(--gray2)', borderRadius: 'var(--radius-lg)', padding: '2rem', marginBottom: '2rem', maxWidth: '560px' }}>
          <div style={{ fontSize: '15px', fontWeight: 600, marginBottom: '1.5rem' }}>{resenaOk ? '¡Gracias por tu reseña!' : 'Dejá tu reseña'}</div>
          {!resenaOk ? (
            <>
              <div style={{ marginBottom: '12px' }}>
                <div style={{ fontSize: '12px', color: 'var(--gray4)', marginBottom: '6px' }}>Tu nombre</div>
                <input aria-label="Tu nombre" value={resenaForm.nombre} onChange={e => setResenaForm(p => ({ ...p, nombre: e.target.value }))}
                  maxLength={200}
                  placeholder="Juan Pérez" style={{ width: '100%', background: 'var(--gray2)', border: '1px solid var(--gray3)', color: 'var(--white)', padding: '9px 12px', borderRadius: 'var(--radius)', fontSize: '14px', outline: 'none' }} />
              </div>
              <div style={{ marginBottom: '12px' }}>
                <div style={{ fontSize: '12px', color: 'var(--gray4)', marginBottom: '6px' }}>Puntuación</div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[1,2,3,4,5].map(n => (
                    <button key={n} type="button" aria-label={`${n} estrella${n > 1 ? 's' : ''}`} aria-pressed={n <= resenaForm.rating} onClick={() => setResenaForm(p => ({ ...p, rating: n }))}
                      style={{ fontSize: '22px', background: 'none', border: 'none', cursor: 'pointer', opacity: n <= resenaForm.rating ? 1 : 0.3, transition: 'opacity .15s' }}>★</button>
                  ))}
                </div>
              </div>
              <div style={{ marginBottom: '16px' }}>
                <div style={{ fontSize: '12px', color: 'var(--gray4)', marginBottom: '6px' }}>Comentario</div>
                <textarea aria-label="Tu comentario" value={resenaForm.comentario} onChange={e => setResenaForm(p => ({ ...p, comentario: e.target.value }))}
                  maxLength={2000}
                  placeholder="Contá tu experiencia..." rows={3}
                  style={{ width: '100%', background: 'var(--gray2)', border: '1px solid var(--gray3)', color: 'var(--white)', padding: '9px 12px', borderRadius: 'var(--radius)', fontSize: '14px', outline: 'none', resize: 'vertical', fontFamily: 'var(--font-body)' }} />
              </div>
              {resenaError && <div style={{ color: 'var(--accent)', fontSize: '13px', marginBottom: '12px' }}>{resenaError}</div>}
              <button className="btn-primary" onClick={enviarResena} disabled={resenaEnviando || !resenaForm.nombre.trim() || !resenaForm.comentario.trim()} style={{ padding: '10px 24px', fontSize: '13px' }}>
                {resenaEnviando ? 'Enviando...' : 'Publicar reseña'}
              </button>
            </>
          ) : (
            <p style={{ color: 'var(--gray4)', fontSize: '14px' }}>Tu reseña fue publicada. ¡Gracias!</p>
          )}
        </div>

        {/* LISTADO */}
        {resenas.length === 0
          ? <p style={{ color: 'var(--gray4)', fontSize: '14px' }}>Todavía no hay reseñas. ¡Sé el primero!</p>
          : <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxWidth: '680px' }}>
              {resenas.map(r => (
                <div key={r.id} style={{ background: 'var(--gray1)', border: '1px solid var(--gray2)', borderRadius: 'var(--radius-lg)', padding: '1.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '2px' }}>{r.nombre}</div>
                      <div style={{ color: '#a07a1c', fontSize: '14px' }}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</div>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)' }}>{new Date(r.created_at).toLocaleDateString('es-AR')}</div>
                  </div>
                  {r.comentario && <p style={{ fontSize: '14px', color: 'var(--gray5)', lineHeight: 1.7, margin: 0 }}>{r.comentario}</p>}
                </div>
              ))}
            </div>
        }
      </div>
    </div>
  )
}