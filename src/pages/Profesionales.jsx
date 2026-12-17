import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { linkWhatsapp } from '../lib/whatsapp'
import { Skeleton } from '../components/Estados'
import { setPageMeta } from '../lib/seo'
import { GuiaBoton } from '../components/GuiaModal'
import PageHeader, { PageBuscador } from '../components/PageHeader'

const CATEGORIAS = [
  { id: 'gestores', label: 'Gestores automotores', color: '#e63329', desc: 'Transferencias, 08, informes de dominio y patentes.',
    icono: <><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></> },
  { id: 'escribanos', label: 'Escribanos', color: '#185FA5', desc: 'Certificación de firmas y boletos de compraventa.',
    icono: <path d="M4 20h16M6 20V9l6-5 6 5v11M10 20v-6h4v6" /> },
  { id: 'mecanicos', label: 'Mecánicos', color: '#a07a1c', desc: 'Revisión antes de comprar, service y reparaciones.',
    icono: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" /> },
  { id: 'repuesteros', label: 'Repuesteros', color: '#D85A30', desc: 'Repuestos nuevos y usados para autos y motos.',
    icono: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></> },
  { id: 'seguros', label: 'Seguros', color: '#7F77DD', desc: 'Cotizá el seguro del auto que estás por comprar.',
    icono: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></> },
  { id: 'estetica', label: 'Estética vehicular', color: '#1a7a4a', desc: 'Lavado, pulido, tratamiento cerámico y polarizados.',
    icono: <><path d="m12 3 1.8 4.7L18 9.5l-4.2 1.8L12 16l-1.8-4.7L6 9.5l4.2-1.8z" /><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" /></> },
  { id: 'verificacion', label: 'Verificación e inspección', color: '#2a8a6a', desc: 'VTV, verificación policial y peritajes.',
    icono: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="m8 12 3 3 5-6" /></> },
  { id: 'transporte', label: 'Transporte y flete', color: '#185FA5', desc: 'Traslado de vehículos dentro y fuera de Salta.',
    icono: <><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></> },
]

const COLORS = ['#e63329', '#185FA5', '#a07a1c', '#D85A30', '#7F77DD', '#1a7a4a', '#2a8a6a', '#c94c4c']

function Avatar({ nombre, i, size = 44 }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: '12px', flexShrink: 0,
      background: COLORS[i % COLORS.length],
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: size * 0.45, color: '#fff'
    }}>
      {nombre?.[0]?.toUpperCase()}
    </div>
  )
}

function IconPhone() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 8.81a19.79 19.79 0 01-3.07-8.63A2 2 0 012 0h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L6.09 7.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z"/>
    </svg>
  )
}

function IconMail() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>
    </svg>
  )
}

function ProfesionalCard({ p, i }) {
  const categoria = CATEGORIAS.find(c => c.id === p.categoria)
  const catColor = categoria?.color || COLORS[i % COLORS.length]
  const waLink = p.whatsapp
    ? linkWhatsapp(p.whatsapp, 'Hola, te contacto desde Fiora Market.')
    : null

  return (
    <div style={{
      background: 'var(--gray1)',
      border: `1px solid ${p.destacado ? 'rgba(201,168,76,.5)' : 'var(--gray2)'}`,
      borderRadius: 'var(--radius-lg)',
      display: 'flex', flexDirection: 'column',
      position: 'relative', overflow: 'hidden',
      transition: 'border-color .2s, transform .2s',
    }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = p.destacado ? 'rgba(201,168,76,.7)' : 'var(--gray3)'; e.currentTarget.style.transform = 'translateY(-1px)' }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = p.destacado ? 'rgba(201,168,76,.5)' : 'var(--gray2)'; e.currentTarget.style.transform = 'none' }}>

      {/* Barra de color superior por categoría */}
      <div style={{ height: '3px', background: catColor, flexShrink: 0 }} />

      <div style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '.875rem', flex: 1 }}>

        {p.destacado && (
          <div style={{
            position: 'absolute', top: '16px', right: '14px',
            background: '#fdf6e3', color: '#8a6514',
            fontSize: '12px', fontWeight: 700, padding: '4px 10px', borderRadius: '100px'
          }}>
            Recomendado
          </div>
        )}

        {/* Header */}
        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
          <Avatar nombre={p.nombre} i={i} />
          <div style={{ flex: 1, minWidth: 0, paddingTop: '2px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--white)', lineHeight: 1.3 }}>{p.nombre}</span>
              {p.verificado && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" title="Verificado">
                  <circle cx="12" cy="12" r="10" fill="#1a7a4a" opacity=".2"/>
                  <path d="M9 12l2 2 4-4" stroke="#15803d" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
            </div>
            <div style={{ fontSize: '11px', color: catColor, marginTop: '3px', fontWeight: 500, letterSpacing: '.02em' }}>
              {categoria?.label || p.categoria}
            </div>
          </div>
        </div>

        {/* Ubicación */}
        {p.ciudad && (
          <div style={{ fontSize: '12px', color: 'var(--gray4)', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            {p.ciudad}
          </div>
        )}

        {/* Descripción */}
        {p.descripcion && (
          <p style={{ fontSize: '12.5px', color: 'var(--gray4)', lineHeight: 1.65, margin: 0 }}>
            {p.descripcion.length > 120 ? p.descripcion.slice(0, 117) + '...' : p.descripcion}
          </p>
        )}

        {/* Precio */}
        {p.precio_aproximado && (
          <div style={{ fontSize: '11px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', letterSpacing: '.03em' }}>
            Desde {p.precio_aproximado}
          </div>
        )}

        {/* Contacto */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', marginTop: 'auto', paddingTop: '.25rem' }}>
          {waLink && (
            <a href={waLink} target="_blank" rel="noopener noreferrer"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                background: '#25D366', color: '#fff', borderRadius: 'var(--radius)',
                padding: '9px 16px', fontSize: '13px', fontWeight: 600,
                textDecoration: 'none', transition: 'opacity .15s'
              }}
              onMouseEnter={e => e.currentTarget.style.opacity = '.88'}
              onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg>
              Contactar por WhatsApp
            </a>
          )}
          <div style={{ display: 'flex', gap: '7px' }}>
            {p.telefono && (
              <a href={`tel:${p.telefono}`}
                style={{
                  flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                  border: '1px solid var(--gray2)', color: 'var(--gray4)', borderRadius: 'var(--radius)',
                  padding: '8px 10px', fontSize: '12px', textDecoration: 'none', transition: 'all .15s'
                }}
                onMouseEnter={e => { e.currentTarget.style.color = 'var(--white)'; e.currentTarget.style.borderColor = 'var(--gray3)' }}
                onMouseLeave={e => { e.currentTarget.style.color = 'var(--gray4)'; e.currentTarget.style.borderColor = 'var(--gray2)' }}>
                <IconPhone /> {p.telefono}
              </a>
            )}
            {p.email && (
              <a href={`mailto:${p.email}`}
                style={{
                  flex: p.telefono ? '0 0 auto' : 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                  border: '1px solid var(--gray2)', color: 'var(--gray4)', borderRadius: 'var(--radius)',
                  padding: '8px 14px', fontSize: '12px', textDecoration: 'none', transition: 'all .15s'
                }}
                onMouseEnter={e => { e.currentTarget.style.color = 'var(--white)'; e.currentTarget.style.borderColor = 'var(--gray3)' }}
                onMouseLeave={e => { e.currentTarget.style.color = 'var(--gray4)'; e.currentTarget.style.borderColor = 'var(--gray2)' }}>
                <IconMail /> Email
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Profesionales() {
  const [lista, setLista] = useState([])
  const [loading, setLoading] = useState(true)
  const [categoriaActiva, setCategoriaActiva] = useState(null)
  const [busqueda, setBusqueda] = useState('')
  const listadoRef = useRef(null)

  useEffect(() => {
    setPageMeta({
      title: 'Profesionales',
      description: 'Encontrá gestores, escribanos, mecánicos, seguros y más profesionales del rubro automotor en Salta y el NOA.',
      path: '/profesionales'
    })
    supabase.from('profesionales')
      .select('*')
      .eq('activo', true)
      .order('destacado', { ascending: false })
      .order('nombre')
      .then(({ data }) => {
        setLista(data || [])
        setLoading(false)
      })
  }, [])

  const filtrados = lista.filter(p => {
    const matchCategoria = !categoriaActiva || p.categoria === categoriaActiva
    const q = busqueda.toLowerCase().trim()
    const matchBusqueda = !q ||
      p.nombre?.toLowerCase().includes(q) ||
      p.ciudad?.toLowerCase().includes(q) ||
      p.descripcion?.toLowerCase().includes(q)
    return matchCategoria && matchBusqueda
  })

  const vacio = !loading && lista.length === 0
  const cuantos = id => lista.filter(p => p.categoria === id).length
  const activa = CATEGORIAS.find(c => c.id === categoriaActiva)

  function elegir(id) {
    setCategoriaActiva(prev => (prev === id ? null : id))
    setTimeout(() => listadoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  return (
    <div className="page-wrapper">
      <PageHeader compacto titulo="Profesionales para tu vehículo" aside={vacio ? null : (
        <PageBuscador value={busqueda} onChange={setBusqueda} placeholder="Buscar por nombre o ciudad" label="Buscar profesionales por nombre o ciudad" />
      )}>
        <p>{vacio
          ? 'Estamos sumando los primeros profesionales de Salta: gestores, mecánicos, seguros y más.'
          : 'Todo lo que necesitás para comprar, vender o mantener tu vehículo en Salta.'}</p>
      </PageHeader>

      <div className="cat-contenedor">
        <div className="sec-titulo">
          <h2>Elegí qué necesitás</h2>
          <GuiaBoton seccion="profesionales" />
        </div>
        <div className="rubros">
          {CATEGORIAS.map(cat => {
            const n = cuantos(cat.id)
            return (
              <button key={cat.id} className="rubro" disabled={loading || n === 0} aria-pressed={categoriaActiva === cat.id} onClick={() => elegir(cat.id)}>
                <span className="rubro__icono">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{cat.icono}</svg>
                </span>
                <strong>{cat.label}</strong>
                <p>{cat.desc}</p>
                {!loading && (
                  <span className={`rubro__estado${n > 0 ? ' rubro__estado--ok' : ''}`}>
                    {n > 0 ? `${n} profesional${n !== 1 ? 'es' : ''}` : 'Próximamente'}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {(loading || lista.length > 0) && (
          <section ref={listadoRef} style={{ scrollMarginTop: '80px' }}>
            <div className="sec-titulo">
              <h2>{activa ? activa.label : 'Todos los profesionales'}</h2>
              {activa && <button className="cat-limpiar" onClick={() => setCategoriaActiva(null)}>Ver todos</button>}
            </div>
            {loading ? (
              <div className="prof-grilla">
                {[1, 2, 3].map(i => <Skeleton key={i} h={200} r="16px" />)}
              </div>
            ) : filtrados.length === 0 ? (
              <p style={{ color: 'var(--gray4)', fontSize: '15px' }}>No hay resultados para esa búsqueda.</p>
            ) : (
              <div className="prof-grilla">
                {filtrados.map((p, i) => <ProfesionalCard key={p.id} p={p} i={i} />)}
              </div>
            )}
          </section>
        )}

        <div className="banda-prof">
          <div>
            <span className="banda-prof__chip">Para profesionales</span>
            <h2>¿Sos gestor, mecánico o tenés un seguro?</h2>
            <p>Aparecé frente a la gente que está comprando o vendiendo un vehículo en Salta. Perfil con tus datos, zona y WhatsApp.</p>
          </div>
          <div className="banda-prof__acciones">
            <Link to="/registro" className="pill-btn pill-btn--blanco">Sumar mi servicio →</Link>
            <span>Planes desde $10.000/mes</span>
          </div>
        </div>

        <div className="sec-titulo"><h2>Cómo funciona</h2></div>
        <div className="pasos">
          <div><span className="paso-n">1</span><strong>Elegí el rubro</strong><p>Gestores, seguros, mecánicos y más, todos de Salta.</p></div>
          <div><span className="paso-n">2</span><strong>Mirá su perfil</strong><p>Zona, servicios y datos de contacto.</p></div>
          <div><span className="paso-n">3</span><strong>Escribile directo</strong><p>Por WhatsApp o teléfono, sin intermediarios.</p></div>
        </div>
      </div>
    </div>
  )
}
