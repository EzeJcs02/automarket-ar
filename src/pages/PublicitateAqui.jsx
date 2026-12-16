import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { setPageMeta } from '../lib/seo'
import { supabase } from '../lib/supabase'
import PageHeader from '../components/PageHeader'

const PLANES_PUB = [
  {
    id: 'lateral',
    nombre: 'Banner Lateral',
    precio: '$15.000',
    duracion: '30 días',
    descripcion: 'Tu imagen en la columna derecha del home, visible a todos los visitantes. Rotación automática entre anunciantes.',
    specs: ['Tamaño: 300×600px', 'Formato: JPG / PNG', 'Rotación cada 10 segundos', 'Link a tu sitio web'],
    color: '#15803d',
  },
  {
    id: 'inferior',
    nombre: 'Banner Inferior',
    precio: '$30.000',
    duracion: '30 días',
    descripcion: 'Gran banner al pie del home, máxima visibilidad. Formato panorámico ideal para promociones.',
    specs: ['Tamaño: 1200×200px', 'Formato: JPG / PNG', 'Posición fija en home', 'Link a tu sitio web'],
    color: '#b7791f',
    destacado: true,
  },
  {
    id: 'banner_home',
    nombre: 'Banner Premium',
    precio: '$80.000',
    duracion: '30 días',
    descripcion: 'Banner exclusivo encima del hero, lo primero que ve el usuario. Sin rotación, posición garantizada.',
    specs: ['Tamaño: 1200×300px', 'Formato: JPG / PNG / GIF', 'Posición exclusiva', 'Link a tu sitio + tracking UTM'],
    color: 'var(--accent)',
  },
]

export default function PublicitateAqui() {
  // Números reales de la plataforma, leídos en vivo (no cifras de ejemplo).
  const [stock, setStock] = useState(null)
  useEffect(() => {
    Promise.all([
      supabase.from('autos').select('id', { count: 'exact', head: true }).eq('activo', true),
      supabase.from('concesionarias').select('id', { count: 'exact', head: true }).eq('aprobada', true),
    ]).then(([rAutos, rConc]) => {
      if (rAutos.error || rConc.error) return
      setStock({ autos: rAutos.count ?? 0, agencias: rConc.count ?? 0 })
    })
  }, [])

  useEffect(() => { setPageMeta({ title: 'Publicitá aquí', description: 'Anunciá tu negocio frente a quienes buscan vehículos en Salta y el NOA. Banners laterales, inferiores y premium en FIORA MARKET.', path: '/publicitate' }) }, [])

  return (
    <div className="page-wrapper">
      <PageHeader etiqueta="Publicidad" titulo="Llegá a los que buscan auto en Salta">
        <p>FIORA MARKET es el marketplace de autos y motos de agencias de Salta y el NOA. Anunciá tu negocio — taller, lubricentro, seguro, concesionaria — frente a gente que está buscando vehículo.</p>
        {stock && <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
          {[[stock.autos, 'Vehículos publicados hoy'], [stock.agencias, `Agencia${stock.agencias !== 1 ? 's' : ''} verificada${stock.agencias !== 1 ? 's' : ''}`]].map(([num, label]) => (
            <div key={label} style={{ background: 'var(--gray1)', border: '1px solid var(--gray2)', borderRadius: 'var(--radius-lg)', padding: '1.5rem 2rem' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '34px', color: 'var(--accent)', lineHeight: 1 }}>{num}</div>
              <div style={{ fontSize: '13px', color: 'var(--gray4)', marginTop: '4px' }}>{label}</div>
            </div>
          ))}
        </div>}
      </PageHeader>

      {/* PLANES */}
      <div className="responsive-section" style={{ padding: '4rem' }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '.15em', color: 'var(--gray4)', textTransform: 'uppercase', marginBottom: '.75rem' }}>
          OPCIONES DE PUBLICIDAD
        </div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: '32px', marginBottom: '3rem' }}>Elegí tu espacio</div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: '1.5rem', marginBottom: '4rem' }}>
          {PLANES_PUB.map(p => (
            <div key={p.id} style={{
              background: 'var(--gray1)', border: `1px solid ${p.destacado ? p.color : 'var(--gray2)'}`,
              borderRadius: 'var(--radius-lg)', padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem',
              position: 'relative'
            }}>
              {p.destacado && (
                <div style={{ position: 'absolute', top: '-12px', left: '50%', transform: 'translateX(-50%)', background: p.color, color: '#000', fontSize: '10px', fontWeight: 700, padding: '3px 14px', borderRadius: '100px', letterSpacing: '.1em' }}>
                  MÁS POPULAR
                </div>
              )}
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '19px', color: p.color }}>{p.nombre}</div>
              <div>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: '31px', color: 'var(--white)' }}>{p.precio}</span>
                <span style={{ fontSize: '13px', color: 'var(--gray4)', marginLeft: '6px' }}>/ {p.duracion}</span>
              </div>
              <p style={{ fontSize: '14px', color: 'var(--gray4)', lineHeight: 1.6, flex: 1 }}>{p.descripcion}</p>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {p.specs.map(s => (
                  <li key={s} style={{ fontSize: '13px', color: 'var(--gray5)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ color: p.color, fontSize: '10px' }}>✓</span>{s}
                  </li>
                ))}
              </ul>
              <a href={`mailto:publicidad@fioramarket.store?subject=Consulta publicidad ${p.nombre}&body=Hola, me interesa el espacio "${p.nombre}" por ${p.precio}/mes.`}
                style={{ textDecoration: 'none' }}>
                <button className="btn-primary" style={{ width: '100%', background: p.color, borderColor: p.color, color: p.id === 'lateral' ? '#000' : '#fff' }}>
                  Contratar →
                </button>
              </a>
            </div>
          ))}
        </div>

        {/* CTA CONTACTO */}
        <div style={{ background: 'var(--gray1)', border: '1px solid var(--gray2)', borderRadius: 'var(--radius-lg)', padding: '3rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '2rem' }}>
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '24px', marginBottom: '.5rem' }}>¿Tenés dudas?</div>
            <p style={{ fontSize: '15px', color: 'var(--gray4)', margin: 0 }}>Escribinos y te asesoramos sin compromiso.</p>
          </div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <a href="mailto:publicidad@fioramarket.store" style={{ textDecoration: 'none' }}>
              <button className="btn-secondary" style={{ padding: '12px 24px', fontSize: '14px' }}>
                publicidad@fioramarket.store
              </button>
            </a>
            <Link to="/planes">
              <button className="btn-primary" style={{ padding: '12px 24px', fontSize: '14px' }}>
                Ver planes para concesionarias →
              </button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
