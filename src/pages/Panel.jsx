import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { estadoPago } from '../lib/estadoPago'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../context/ConfirmContext'
import FotosUploader from '../components/FotosUploader'
import { MarcaInput, NumeroInput } from '../components/CamposVehiculo'
import { subirFotos, fotosDesdeUrls } from '../lib/fotos'
import { useModalA11y } from '../lib/useModalA11y'
import { PanelSkeleton, ErrorState, EmptyState } from '../components/Estados'

const MARCAS = ['Toyota','Ford','Volkswagen','Chevrolet','Renault','Peugeot','Fiat','Honda','Nissan','Jeep','Citroën','Otro']
async function pagarConMP(tipo, { auto_id = null, concesionaria_id = null, user_id = null, user_email = null } = {}, onError = (m) => console.error(m)) {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/mp-create-preference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ tipo, auto_id, concesionaria_id, user_id, user_email, origen: 'panel' }),
    })
    const data = await res.json()
    if (data.init_point) window.location.href = data.init_point
    else onError((res.status < 500 && data.error) || 'Error al iniciar el pago. Intentá nuevamente.')
  } catch {
    onError('Error de conexión. Intentá nuevamente.')
  }
}

// Activa/desactiva destacado o urgente dentro del cupo gratuito del plan.
// La escritura directa a autos.destacado/urgente con la anon key ya no está
// permitida (ver docs/migration_lockdown_columnas_privilegiadas_2026_09.sql);
// este endpoint la reemplaza revalidando ownership y cupo server-side.
async function toggleBoostServer(campo, autoId, activar) {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch('/api/boost-toggle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
    body: JSON.stringify({ auto_id: autoId, campo, activar }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'No se pudo actualizar')
}

export default function Panel() {
  const { user, concesionaria, fetchConcesionaria, isAdmin, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()
  const [tab, setTab] = useState('dashboard')
  const [autos, setAutos] = useState([])
  const [consultas, setConsultas] = useState([])
  const [pagos, setPagos] = useState([])
  const [loading, setLoading] = useState(true)
  const [cargaError, setCargaError] = useState(false)
  const [altas, setAltas] = useState(0) // cambia la key del formulario para vaciarlo después de publicar

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const mp = params.get('mp')
    if (mp === 'ok') {
      toast('¡Pago exitoso! Tu boost/plan se activará en breve.', 'success')
      window.history.replaceState({}, '', '/panel')
    } else if (mp === 'fail') {
      toast('El pago no se completó. Podés intentarlo nuevamente.', 'error')
      window.history.replaceState({}, '', '/panel')
    } else if (mp === 'pending') {
      toast('Tu pago quedó pendiente de acreditación. Lo activamos apenas MercadoPago lo confirme.', 'warning')
      window.history.replaceState({}, '', '/panel')
    }
  }, [toast])

  useEffect(() => {
    if (authLoading) return
    if (!user) { navigate('/login'); return }
    if (isAdmin) { navigate('/admin'); return }
    if (concesionaria) {
      loadData()
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- se está por navegar afuera de esta página, no hay "cascading render" real
      setLoading(false)
      navigate('/favoritos')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, concesionaria, authLoading])

  async function loadData() {
    try {
      const [autosRes, consultasRes, pagosRes] = await Promise.all([
        supabase.from('autos').select('*, vistas').eq('concesionaria_id', concesionaria.id).order('created_at', { ascending: false }),
        supabase.from('consultas').select('*, autos(marca, modelo)').eq('concesionaria_id', concesionaria.id).order('created_at', { ascending: false }),
        supabase.from('pagos').select('*, autos(marca, modelo)').eq('concesionaria_id', concesionaria.id).order('created_at', { ascending: false }),
      ])
      if (autosRes.error || consultasRes.error || pagosRes.error) {
        throw autosRes.error || consultasRes.error || pagosRes.error
      }
      setAutos(autosRes.data || [])
      setConsultas(consultasRes.data || [])
      setPagos(pagosRes.data || [])
      setCargaError(false)
    } catch (err) {
      console.error('Panel loadData failed:', err)
      setCargaError(true)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="page-wrapper"><div className="panel-content"><PanelSkeleton /></div></div>
  }

  if (!concesionaria) return null

  const autosActivos = autos.filter(a => a.activo).length
  const noLeidas = consultas.filter(c => !c.leido).length

  const NAV_ICONS = {
    'dashboard': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="sidebar-icon"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>,
    'mis-autos': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="sidebar-icon"><path d="M5 17H3a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v7a2 2 0 01-2 2h-2M7 17a2 2 0 100 4 2 2 0 000-4zM17 17a2 2 0 100 4 2 2 0 000-4z"/></svg>,
    'nuevo-auto': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="sidebar-icon"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>,
    'consultas': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="sidebar-icon"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>,
    'pagos': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="sidebar-icon"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>,
    'perfil': <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="sidebar-icon"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
  }

  const navItems = [
    { id: 'dashboard', label: 'Resumen' },
    { id: 'mis-autos', label: 'Inventario' },
    { id: 'nuevo-auto', label: 'Nueva publicación' },
    { id: 'consultas', label: 'Consultas', count: noLeidas },
    { id: 'pagos', label: 'Mis pagos' },
    { id: 'perfil', label: 'Perfil de la agencia' },
  ]

  const planColor = 'var(--gray5)'
  const planLabel = 'Agencia'

  return (
    <div className="page-wrapper panel-layout">
      {/* SIDEBAR */}
      <div className="panel-sidebar">
        {/* Profile card */}
        <div style={{ padding: '1.5rem 1.25rem', borderBottom: '1px solid rgba(0,0,0,0.06)', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
            {concesionaria?.logo_url ? (
              <img src={concesionaria.logo_url} alt="Logo" style={{ width: '42px', height: '42px', borderRadius: '10px', objectFit: 'cover', border: '1px solid rgba(255,255,255,0.1)' }} />
            ) : (
              <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(230,51,41,0.15)', border: '1px solid rgba(230,51,41,0.3)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700', fontSize: '15px', fontFamily: 'var(--font-display)' }}>
                {concesionaria?.nombre?.[0]?.toUpperCase()}
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--white)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{concesionaria?.nombre || 'Mi Agencia'}</div>
              <div style={{ fontSize: '12px', color: planColor, marginTop: '3px', fontFamily: 'var(--font-mono)', fontWeight: '700' }}>{planLabel}</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <div style={{ flex: 1, background: 'var(--fondo)', borderRadius: '10px', padding: '8px 10px', textAlign: 'center' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '19px', color: 'var(--white)', lineHeight: 1 }}>{autosActivos}</div>
              <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginTop: '3px' }}>Activos</div>
            </div>
            <div style={{ flex: 1, background: 'var(--fondo)', borderRadius: '10px', padding: '8px 10px', textAlign: 'center' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '19px', color: noLeidas > 0 ? 'var(--accent)' : 'var(--white)', lineHeight: 1 }}>{noLeidas}</div>
              <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginTop: '3px' }}>Sin leer</div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <div className="sidebar-nav">
          {navItems.map(item => (
            <div key={item.id} className={`sidebar-nav-item${tab === item.id ? ' active' : ''}`} onClick={() => setTab(item.id)}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTab(item.id) } }}
              role="button"
              tabIndex={0}
              aria-pressed={tab === item.id}>
              {NAV_ICONS[item.id]}
              <span style={{ flex: 1 }}>{item.label}</span>
              {item.count > 0 && <span className="sidebar-badge">{item.count}</span>}
            </div>
          ))}
        </div>

        {/* Footer sidebar */}
        <div style={{ marginTop: 'auto', padding: '1.25rem', borderTop: '1px solid rgba(0,0,0,0.05)' }}>
          <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', textAlign: 'center' }}>FIORA MARKET · PANEL</div>
        </div>
      </div>

      {/* CONTENIDO */}
      <div className="panel-content">
        {concesionaria && !concesionaria.aprobada && (
          <div role="status" style={{ background: 'rgba(201,168,76,.1)', border: '1px solid rgba(201,168,76,.3)', borderRadius: 'var(--radius-lg)', padding: '1rem 1.25rem', marginBottom: '1.5rem', fontSize: '14px', color: 'var(--gray4)', lineHeight: 1.6 }}>
            <strong style={{ color: '#a07a1c' }}>Tu concesionaria está en revisión.</strong> Podés cargar tu stock, pero las publicaciones van a quedar pausadas y no se van a ver en el catálogo hasta que la aprobemos.
          </div>
        )}
        {cargaError ? <ErrorState texto="No pudimos cargar los datos del panel. Revisá tu conexión." onRetry={() => { setLoading(true); loadData() }} /> : (
          <>
            {tab === 'dashboard' && <Dashboard autos={autos} consultas={consultas} pagos={pagos} concesionaria={concesionaria} setTab={setTab} />}
            {tab === 'mis-autos' && <MisAutos autos={autos} reload={loadData} setTab={setTab} concesionaria={concesionaria} />}
            <div style={{ display: tab === 'nuevo-auto' ? 'block' : 'none' }}>
              <NuevoAuto key={altas} concesionaria={concesionaria} autos={autos} onSuccess={() => { loadData(); setTab('mis-autos'); setAltas(n => n + 1) }} />
            </div>
            {tab === 'consultas' && <Consultas consultas={consultas} reload={loadData} />}
            {tab === 'pagos' && <MisPagos pagos={pagos} />}
            {tab === 'perfil' && <Perfil concesionaria={concesionaria} onSave={() => fetchConcesionaria(user.id)} />}
          </>
        )}
      </div>
    </div>
  )
}


function Dashboard({ autos, consultas, concesionaria }) {
  const [consultaDetalle, setConsultaDetalle] = useState(null)
  const consultaModalRef = useRef(null)
  useModalA11y(consultaModalRef, () => setConsultaDetalle(null), !!consultaDetalle)
  // eslint-disable-next-line react-hooks/purity
  const sevenDaysAgo = useMemo(() => new Date(Date.now() - 7 * 86400000), [])

  return (
    <div>
      {consultaDetalle && (
        <div onClick={() => setConsultaDetalle(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(20,20,20,.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
          <div ref={consultaModalRef} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Detalle de consulta" style={{ background: '#fff', borderRadius: '14px', padding: '2.5rem', width: '100%', maxWidth: '500px', border: '1px solid var(--gray2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '21px' }}>Consulta</div>
              <button aria-label="Cerrar" onClick={() => setConsultaDetalle(null)} style={{ background: 'transparent', border: 'none', color: 'var(--gray4)', fontSize: '24px', cursor: 'pointer' }}>✕</button>
            </div>
            <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1.25rem', marginBottom: '1.5rem' }}>
              <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '4px' }}>Vehículo</div>
              <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--white)' }}>{consultaDetalle.autos?.marca} {consultaDetalle.autos?.modelo}</div>
            </div>
            <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
              <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1rem' }}>
                <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '4px' }}>Nombre</div>
                <div style={{ fontSize: '14px', color: 'var(--white)' }}>{consultaDetalle.nombre_comprador}</div>
              </div>
              <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1rem' }}>
                <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '4px' }}>Email</div>
                <div style={{ fontSize: '14px', color: 'var(--accent)' }}>{consultaDetalle.email_comprador}</div>
              </div>
              {consultaDetalle.telefono_comprador && (
                <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1rem' }}>
                  <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '4px' }}>Teléfono</div>
                  <a href={`tel:${consultaDetalle.telefono_comprador.replace(/[^\d+]/g, '')}`} style={{ fontSize: '14px', color: 'var(--accent)' }}>{consultaDetalle.telefono_comprador}</a>
                </div>
              )}
            </div>
            <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1.25rem', marginBottom: '2rem' }}>
              <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '8px' }}>Mensaje</div>
              <p style={{ fontSize: '14px', color: 'var(--white)', lineHeight: 1.7 }}>{consultaDetalle.mensaje}</p>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--gray4)', marginBottom: '1.5rem', fontFamily: 'var(--font-mono)' }}>
              {new Date(consultaDetalle.created_at).toLocaleDateString('es-AR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </div>
            <button className="btn-primary" style={{ width: '100%' }}
              onClick={() => window.open(`mailto:${consultaDetalle.email_comprador}?subject=Re: ${consultaDetalle.autos?.marca} ${consultaDetalle.autos?.modelo}&body=Hola ${consultaDetalle.nombre_comprador},%0D%0A%0D%0AGracias por tu consulta.%0D%0A%0D%0A`)}>
              Responder por email
            </button>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--accent)', marginBottom: '.5rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: 'var(--accent)', boxShadow: '0 0 8px var(--accent)', animation: 'pulse 2s infinite' }} />
            {new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </div>
          <div className="panel-page-title">Resumen de actividad</div>
          <div className="panel-page-sub">Actividad de <strong style={{ color: 'var(--white)' }}>{concesionaria?.nombre}</strong></div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem', marginBottom: '3rem' }}>
        {[
          { label: 'Stock activo',    val: autos.filter(a => a.activo).length,                                   icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9l-2.3-2.3c-.3-.3-.7-.5-1.2-.5H6c-.5 0-.9.2-1.2.5L2.5 11.1C1.7 11.3 1 12.1 1 13v3c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M5 12h14"/><path d="m7 7 2-4h6l2 4"/></svg>, color: '#15803d' },
          { label: 'Stock pausado',   val: autos.filter(a => !a.activo).length,                                  icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>,  color: '#64748b' },
          { label: 'Vistas totales',  val: autos.reduce((s, a) => s + (a.vistas || 0), 0),                      icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>,  color: '#3b82f6' },
          { label: 'Consultas',       val: consultas.length,                                                     icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>, color: 'var(--accent)' },
          { label: 'Últimos 7 días',  val: consultas.filter(c => new Date(c.created_at) > sevenDaysAgo).length, icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>, color: 'var(--gold)' },
        ].map(({ label, val, icon, color }) => (
          <div key={label} className="stat-card" style={{ '--stat-color': color }}>
            <div className="stat-icon">{icon}</div>
            <div className="stat-value">{val}</div>
            <div className="stat-label">{label}</div>
          </div>
        ))}
      </div>

      {/* ESTADÍSTICAS DETALLADAS */}
      {autos.length > 0 && (
        <div className="dashboard-charts" style={{ marginBottom: '3rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
          {/* Top autos por vistas */}
          <div className="chart-card">
            <div className="chart-title">Vistas por vehículo</div>
            {(() => {
              const top = [...autos].sort((a, b) => (b.vistas || 0) - (a.vistas || 0)).slice(0, 5)
              const maxV = Math.max(1, top[0]?.vistas || 0)
              return top.map((a, i) => (
                <div key={a.id} style={{ marginBottom: i < top.length - 1 ? '16px' : 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                    <span style={{ fontSize: '12px', color: 'var(--white)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '75%' }}>
                      {a.marca} {a.modelo} <span style={{ color: 'var(--gray4)', fontWeight: 'normal' }}>{a.anio}</span>
                    </span>
                    <span style={{ fontFamily: 'var(--font-display)', fontSize: '17px', color: i === 0 ? 'var(--accent)' : 'var(--white)', flexShrink: 0, marginLeft: '8px' }}>{a.vistas || 0}</span>
                  </div>
                  <div style={{ background: 'rgba(0,0,0,0.06)', borderRadius: '100px', height: '5px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.max(4, ((a.vistas || 0) / maxV) * 100)}%`, height: '100%', background: i === 0 ? 'var(--accent)' : `rgba(230,51,41,${0.5 - i * 0.08})`, borderRadius: '100px', transition: 'width .6s ease' }} />
                  </div>
                </div>
              ))
            })()}
          </div>

          {/* Consultas últimos 7 días */}
          <div className="chart-card">
            <div className="chart-title">Consultas últimos 7 días</div>
            {Array.from({ length: 7 }, (_, i) => {
              const d = new Date(); d.setDate(d.getDate() - (6 - i))
              const label = d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' })
              const count = consultas.filter(c => new Date(c.created_at).toDateString() === d.toDateString()).length
              const max = Math.max(1, ...Array.from({ length: 7 }, (_, j) => {
                const dd = new Date(); dd.setDate(dd.getDate() - (6 - j))
                return consultas.filter(c => new Date(c.created_at).toDateString() === dd.toDateString()).length
              }))
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--gray4)', width: '58px', textTransform: 'capitalize' }}>{label}</span>
                  <div style={{ flex: 1, background: 'rgba(0,0,0,0.06)', borderRadius: '100px', height: '7px', overflow: 'hidden' }}>
                    <div style={{ width: `${count > 0 ? Math.max(8, (count / max) * 100) : 0}%`, height: '100%', background: 'var(--accent)', borderRadius: '100px', transition: 'width .5s' }} />
                  </div>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: '15px', color: count > 0 ? 'var(--white)' : 'var(--gray4)', width: '22px', textAlign: 'right' }}>{count}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="panel-section-header" style={{ marginBottom: '1rem' }}>
        <div className="panel-section-title">Bandeja de entrada</div>
        {consultas.filter(c => !c.leido).length > 0 && (
          <span style={{ background: 'rgba(230,51,41,.1)', color: 'var(--accent)', border: '1px solid rgba(230,51,41,.25)', borderRadius: '100px', fontSize: '12px', fontWeight: 700, padding: '3px 12px', fontFamily: 'var(--font-mono)' }}>
            {consultas.filter(c => !c.leido).length} sin leer
          </span>
        )}
      </div>
      {consultas.length === 0
        ? <div style={{ padding: '3rem', textAlign: 'center', background: '#fff', borderRadius: '14px', color: 'var(--gray4)' }}>No hay consultas pendientes.</div>
        : <table className="panel-table dashboard-table">
            <thead>
              <tr>
                {[['Vehículo',''],['Interesado',''],['Mensaje','col-hide-mobile'],['Fecha','col-hide-mobile'],['','']].map(([h, cls]) => (
                  <th key={h} className={cls}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {consultas.map(c => (
                <tr key={c.id} onClick={() => setConsultaDetalle(c)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setConsultaDetalle(c) } }}
                  role="button"
                  tabIndex={0}>
                  <td style={{ padding: '16px 20px', fontSize: '14px', fontWeight: '500' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {!c.leido && <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--accent)', flexShrink: 0, display: 'inline-block', boxShadow: '0 0 6px var(--accent)' }} />}
                      <span style={{ color: 'var(--white)' }}>{c.autos?.marca} {c.autos?.modelo}</span>
                    </div>
                  </td>
                  <td style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '14px' }}>{c.nombre_comprador}</td>
                  <td className="col-hide-mobile" style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.mensaje}</td>
                  <td className="col-hide-mobile" style={{ padding: '16px 20px', color: 'var(--gray5)', fontSize: '12px', fontFamily: 'var(--font-mono)' }}>{new Date(c.created_at).toLocaleDateString('es-AR')}</td>
                  <td style={{ padding: '16px 20px' }}><span style={{ fontSize: '12px', color: 'var(--accent)', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>Ver →</span></td>
                </tr>
              ))}
            </tbody>
          </table>
      }
    </div>
  )
}

function MisAutos({ autos, reload, setTab, concesionaria }) {
  const { user } = useAuth()
  const [editando, setEditando] = useState(null)
  const [editForm, setEditForm] = useState({})
  const [editFotos, setEditFotos] = useState([])
  const [progresoEdicion, setProgresoEdicion] = useState('')
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()
  const confirmar = useConfirm()
  const pay = (tipo, opts) => pagarConMP(tipo, opts, msg => toast(msg, 'error'))
  async function comprar(tipo, auto, titulo, texto) {
    if (!auto.activo) { toast('Esta publicación no se ve en el catálogo. Reactivala antes de promocionarla.', 'warning'); return }
    if (await confirmar({ titulo, texto, confirmar: 'Ir a pagar' })) {
      pay(tipo, { auto_id: auto.id, concesionaria_id: concesionaria?.id, user_id: user?.id, user_email: user?.email })
    }
  }

  const destacadosActivos = autos.filter(a => a.destacado && !a.destacado_expira_at).length
  const urgentesActivos = autos.filter(a => a.urgente && !a.urgente_expira_at).length
  const LIMITES_POR_PLAN = { basico: 1, pro: 3, premium: 10 }
  const NOMBRE_PLAN = { basico: 'Básico', pro: 'Pro', premium: 'Premium' }
  const limiteDestacados = LIMITES_POR_PLAN[concesionaria?.plan] ?? 0
  const nombrePlan = NOMBRE_PLAN[concesionaria?.plan] || 'actual'

  async function toggleDestacado(auto) {
    if (!auto.destacado) {
      if (limiteDestacados === 0) {
        await comprar('destacado', auto, 'Destacado · $15.000', `Tu plan no incluye destacados. Podés destacar ${auto.marca} ${auto.modelo} por 30 días pagando con MercadoPago.`)
        return
      }
      if (limiteDestacados !== Infinity && destacadosActivos >= limiteDestacados) {
        toast(`Tu plan ${nombrePlan} permite hasta ${limiteDestacados} destacados simultáneos. Ya tenés ${destacadosActivos} activos.`, 'warning')
        return
      }
      try {
        await toggleBoostServer('destacado', auto.id, true)
      } catch (err) {
        toast(err.message, 'error')
        return
      }
    } else {
      try {
        await toggleBoostServer('destacado', auto.id, false)
      } catch (err) {
        toast(err.message, 'error')
        return
      }
    }
    reload()
  }

  async function toggleUrgente(auto) {
    if (!auto.urgente) {
      if (limiteDestacados === 0) {
        await comprar('urgente', auto, 'Urgente · $20.000', `Tu plan no incluye urgentes. Podés marcar ${auto.marca} ${auto.modelo} como urgente por 30 días pagando con MercadoPago.`)
        return
      }
      if (limiteDestacados !== Infinity && urgentesActivos >= limiteDestacados) {
        toast(`Tu plan ${nombrePlan} permite hasta ${limiteDestacados} urgentes simultáneos. Ya tenés ${urgentesActivos} activos.`, 'warning')
        return
      }
      try {
        await toggleBoostServer('urgente', auto.id, true)
      } catch (err) {
        toast(err.message, 'error')
        return
      }
    } else {
      try {
        await toggleBoostServer('urgente', auto.id, false)
      } catch (err) {
        toast(err.message, 'error')
        return
      }
    }
    reload()
  }

  async function toggleActivo(auto) {
    if (!auto.activo && !concesionaria?.aprobada) {
      toast('Tu concesionaria todavía no está aprobada: las publicaciones quedan pausadas hasta la aprobación.', 'warning')
      return
    }
    const { error } = await supabase.from('autos').update({ activo: !auto.activo }).eq('id', auto.id)
    if (error) toast('No se pudo actualizar la publicación. Probá de nuevo.', 'error')
    reload()
  }
  async function eliminar(id) {
    if (!(await confirmar({ titulo: 'Eliminar vehículo', texto: 'Se borra la publicación de forma permanente. Si solo querés ocultarla, usá Pausar.', confirmar: 'Eliminar', peligro: true }))) return
    const { error } = await supabase.from('autos').delete().eq('id', id)
    if (error) toast('No se pudo eliminar el vehículo. Probá de nuevo.', 'error')
    reload()
  }
  function abrirEdicion(auto) {
    setEditando(auto.id)
    setEditForm({ marca: auto.marca, modelo: auto.modelo, anio: auto.anio, kilometraje: auto.kilometraje, precio_ars: auto.precio_ars || '', precio_usd: auto.precio_usd || '', combustible: auto.combustible || '', transmision: auto.transmision || '', color: auto.color || '', descripcion: auto.descripcion || '', tipo: auto.tipo, categoria: auto.categoria || '' })
    setEditFotos(fotosDesdeUrls(auto.fotos))
  }
  async function guardarEdicion() {
    if (!editForm.marca?.trim() || !editForm.modelo?.trim() || !parseInt(editForm.anio)) { toast('Completá marca, modelo y año.', 'warning'); return }
    if (editFotos.length === 0) { toast('Dejá al menos una foto.', 'warning'); return }
    setSaving(true)
    try {
      let fotoUrls
      try {
        fotoUrls = await subirFotos(editFotos, concesionaria.id, (h, t) => t && setProgresoEdicion(`Subiendo fotos ${h}/${t}…`))
      } catch (err) {
        toast(err.message, 'error')
        return
      }
      const { error } = await supabase.from('autos').update({
        ...editForm, anio: parseInt(editForm.anio), kilometraje: parseInt(editForm.kilometraje) || 0,
        // La base rechaza '' en columnas numéricas.
        precio_ars: editForm.precio_ars || null, precio_usd: editForm.precio_usd || null, categoria: editForm.categoria || null,
        fotos: fotoUrls,
      }).eq('id', editando)
      if (error) { toast('No se pudieron guardar los cambios. Probá de nuevo.', 'error'); return }
      setEditando(null)
      reload()
    } catch {
      toast('Error de conexión. Probá de nuevo.', 'error')
    } finally {
      setSaving(false)
      setProgresoEdicion('')
    }
  }
  function setEF(k, v) { setEditForm(p => ({ ...p, [k]: v })) }

  return (
    <div>
      {editando && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(20,20,20,.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
          <div style={{ background: '#fff', borderRadius: '14px', padding: '2.5rem', width: '100%', maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto', border: '1px solid var(--gray2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '24px' }}>Editar vehículo</div>
              <button aria-label="Cerrar" onClick={() => setEditando(null)} style={{ background: 'transparent', border: 'none', color: 'var(--gray4)', fontSize: '24px', cursor: 'pointer' }}>✕</button>
            </div>
            <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div className="form-field"><label>Marca *</label><MarcaInput aria-label="Marca" placeholder="Ej: KTM, BMW, Honda..." required value={editForm.marca} onChange={e => setEF('marca', e.target.value)} /></div>
              <div className="form-field"><label>Modelo *</label><input aria-label="Modelo" type="text" required value={editForm.modelo} onChange={e => setEF('modelo', e.target.value)} /></div>
              <div className="form-field"><label>Año *</label><input aria-label="Año" type="number" required value={editForm.anio} onChange={e => setEF('anio', e.target.value)} /></div>
              <div className="form-field"><label>Kilometraje *</label><NumeroInput aria-label="Kilometraje" sufijo="km" required value={editForm.kilometraje} onChange={v => setEF('kilometraje', v)} /></div>
              <div className="form-field"><label>Condición *</label><select aria-label="Condición" required value={editForm.tipo} onChange={e => setEF('tipo', e.target.value)}><option value="nuevo">0KM / Nuevo</option><option value="usado">Usado</option></select></div>
              <div className="form-field"><label>Categoría</label><select aria-label="Categoría" value={editForm.categoria} onChange={e => setEF('categoria', e.target.value)}><option value="">— Seleccionar —</option><optgroup label="Autos"><option value="SUV">SUV</option><option value="Hatchback">Hatchback</option><option value="Sedán">Sedán</option><option value="Pickup">Pickup</option><option value="Minivan">Minivan</option><option value="Coupé">Coupé</option></optgroup><optgroup label="Motos"><option value="Naked">Naked</option><option value="Deportiva">Deportiva</option><option value="Touring">Touring</option><option value="Scooter">Scooter</option><option value="Enduro">Enduro</option><option value="Custom">Custom</option></optgroup><optgroup label="Náutica"><option value="Lancha">Lancha</option><option value="Velero">Velero</option><option value="Yate">Yate</option><option value="Moto de Agua">Moto de Agua</option><option value="Semi-rígido">Semi-rígido</option></optgroup></select></div>
              <div className="form-field"><label>Combustible *</label><select aria-label="Combustible" required value={editForm.combustible} onChange={e => setEF('combustible', e.target.value)}><option>Nafta</option><option>Diesel</option><option>Híbrido</option><option>Eléctrico</option></select></div>
              <div className="form-field"><label>Transmisión *</label><select aria-label="Transmisión" required value={editForm.transmision} onChange={e => setEF('transmision', e.target.value)}><option>Manual</option><option>Automática</option></select></div>
              <div className="form-field"><label>Color *</label><input aria-label="Color" type="text" required placeholder="Ej: Plata Metalizado" value={editForm.color} onChange={e => setEF('color', e.target.value)} /></div>
              <div className="form-field"><label>Precio ARS *</label><NumeroInput aria-label="Precio ARS" prefijo="$" required value={editForm.precio_ars} onChange={v => setEF('precio_ars', v)} /></div>
              <div className="form-field"><label>Precio USD</label><NumeroInput aria-label="Precio USD" prefijo="US$" value={editForm.precio_usd} onChange={v => setEF('precio_usd', v)} /></div>
            </div>
            <div className="form-field" style={{ marginTop: '.5rem' }}><label>Descripción *</label><textarea aria-label="Descripción" style={{ height: '100px', resize: 'vertical' }} required value={editForm.descripcion} onChange={e => setEF('descripcion', e.target.value)} /></div>
            <div style={{ marginTop: '1.5rem' }}>
              <FotosUploader fotos={editFotos} setFotos={setEditFotos} minimo={5} />
            </div>
            <div className="acciones-form" style={{ display: 'flex', gap: '10px', marginTop: '1.5rem' }}>
              <button className="btn-secondary" style={{ flex: 1 }} onClick={() => setEditando(null)}>Cancelar</button>
              <button className="btn-primary" style={{ flex: 1 }} onClick={guardarEdicion} disabled={saving}>{saving ? (progresoEdicion || 'Guardando…') : 'Guardar cambios'}</button>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '2.5rem' }}>
        <div>
          <div className="panel-page-title">Inventario</div>
          <div className="panel-page-sub">Administrá los vehículos de tu catálogo.</div>
        </div>
        <button className="btn-primary" onClick={() => setTab('nuevo-auto')}>Nueva publicación</button>
      </div>

      {limiteDestacados > 0 && (
        <div style={{ marginBottom: '1.5rem', padding: '12px 20px', background: '#fff', border: '1px solid rgba(0,0,0,0.07)', borderRadius: '12px', display: 'flex', gap: '2rem', fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)' }}>
          <span>★ Destacados: <strong style={{ color: destacadosActivos > 0 ? '#a07a1c' : 'var(--white)' }}>{destacadosActivos}</strong> / {limiteDestacados === Infinity ? '∞' : limiteDestacados}</span>
          <span>⚡ Urgentes: <strong style={{ color: urgentesActivos > 0 ? 'var(--accent)' : 'var(--white)' }}>{urgentesActivos}</strong> / {limiteDestacados === Infinity ? '∞' : limiteDestacados}</span>
        </div>
      )}

      {autos.length === 0
        ? <EmptyState titulo="Todavía no cargaste vehículos" texto="Publicá tu primer vehículo para que aparezca en el catálogo." accion="Publicar vehículo" onClick={() => setTab('nuevo-auto')} />
        : <table className="panel-table inv-tabla">
            <thead>
              <tr>
                {['Vehículo','Precio (ARS)','Vistas','Boosts','Estado','Administrar'].map(h => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {autos.map(a => (
                <tr key={a.id}>
                  <td className="inv-auto" style={{ padding: '16px 20px', color: 'var(--white)', fontSize: '14px', fontWeight: 600 }}>
                    {a.marca} {a.modelo} <span style={{ color: 'var(--gray4)', fontWeight: 'normal', marginLeft: '6px' }}>{a.anio}</span>
                  </td>
                  <td className="inv-precio" style={{ padding: '16px 20px', color: 'var(--white)', fontSize: '14px', fontFamily: 'var(--font-mono)' }}>
                    ${Number(a.precio_ars || 0).toLocaleString('es-AR')}
                  </td>
                  <td className="inv-vistas" style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px', fontFamily: 'var(--font-mono)' }}>
                    {a.vistas || 0}
                  </td>
                  <td className="inv-boosts" style={{ padding: '12px 20px' }}>
                    <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                      <button onClick={() => toggleDestacado(a)}
                        title={a.destacado ? 'Quitar destacado' : 'Destacar vehículo (incluido en plan o pago)'}
                        style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '5px 11px', borderRadius: '6px', fontSize: '12px', fontWeight: 700, border: `1px solid ${a.destacado ? 'rgba(201,168,76,.5)' : 'rgba(255,255,255,0.1)'}`, cursor: 'pointer', transition: 'all .15s', letterSpacing: '.03em',
                          background: a.destacado ? 'rgba(201,168,76,.15)' : 'rgba(0,0,0,0.02)',
                          color: a.destacado ? '#a07a1c' : 'var(--gray4)' }}>
                        <svg width="11" height="11" viewBox="0 0 24 24" fill={a.destacado ? '#a07a1c' : 'none'} stroke="currentColor" strokeWidth="2.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                        Destacar
                      </button>
                      <button onClick={() => toggleUrgente(a)}
                        title={a.urgente ? 'Quitar urgente' : 'Marcar como urgente'}
                        style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '5px 11px', borderRadius: '6px', fontSize: '12px', fontWeight: 700, border: `1px solid ${a.urgente ? 'rgba(230,51,41,.5)' : 'rgba(255,255,255,0.1)'}`, cursor: 'pointer', transition: 'all .15s', letterSpacing: '.03em',
                          background: a.urgente ? 'rgba(230,51,41,.15)' : 'rgba(0,0,0,0.02)',
                          color: a.urgente ? 'var(--accent)' : 'var(--gray4)' }}>
                        <svg width="11" height="11" viewBox="0 0 24 24" fill={a.urgente ? 'var(--accent)' : 'none'} stroke="currentColor" strokeWidth="2.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                        Urgente
                      </button>
                      <button onClick={() => comprar('subir_tope', a, 'Subir al tope · $10.000', `${a.marca} ${a.modelo} vuelve a aparecer como recién publicado, después de los urgentes y destacados.`)}
                        title="Subir al tope del catálogo — $10.000"
                        style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '5px 11px', borderRadius: '6px', fontSize: '12px', fontWeight: 700, border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', transition: 'all .15s', background: 'rgba(0,0,0,0.02)', color: 'var(--gray4)', letterSpacing: '.03em' }}>
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
                        Tope
                      </button>
                      {!a.fijado_home ? (
                        <button onClick={() => comprar('fijado_home', a, 'Fijar en el inicio · $25.000', `${a.marca} ${a.modelo} aparece destacado en la página de inicio durante 30 días.`)}
                          title="Fijar en página de inicio — $25.000"
                          style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '5px 11px', borderRadius: '6px', fontSize: '12px', fontWeight: 700, border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', transition: 'all .15s', background: 'rgba(0,0,0,0.02)', color: 'var(--gray4)', letterSpacing: '.03em' }}>
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>
                          Fijar
                        </button>
                      ) : (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '5px 11px', borderRadius: '6px', fontSize: '12px', fontWeight: 700, border: '1px solid rgba(74,222,128,.3)', background: 'rgba(74,222,128,.08)', color: '#15803d', letterSpacing: '.03em' }}>
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>
                          Fijado
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="inv-estado" style={{ padding: '16px 20px' }}>
                    <span style={{ padding: '4px 10px', borderRadius: '100px', fontSize: '12px', fontWeight: 600, background: a.activo ? 'rgba(74,222,128,0.1)' : 'rgba(0,0,0,0.05)', color: a.activo ? '#15803d' : 'var(--gray4)' }}>
                      {a.activo ? 'Activo' : 'Pausado'}
                    </span>
                  </td>
                  <td className="inv-acciones" style={{ padding: '16px 20px', display: 'flex', gap: '8px' }}>
                    <button className="btn-secondary" onClick={() => abrirEdicion(a)} style={{ padding: '6px 14px', fontSize: '12px' }}>Editar</button>
                    <button className="btn-secondary" onClick={() => toggleActivo(a)} style={{ padding: '6px 14px', fontSize: '12px' }}>{a.activo ? 'Pausar' : 'Reactivar'}</button>
                    <button onClick={() => eliminar(a.id)} style={{ padding: '6px 14px', borderRadius: '100px', fontWeight: 700, border: '1px solid rgba(230,51,41,0.3)', background: 'transparent', color: 'var(--accent)', fontSize: '12px', cursor: 'pointer' }} onMouseEnter={e => e.currentTarget.style.background = 'rgba(230,51,41,0.1)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
      }
    </div>
  )
}

const DRAFT_KEY = 'panel_nuevo_auto_draft'
const FORM_DEFAULTS = { marca: '', modelo: '', anio: '', kilometraje: '0', tipo: 'nuevo', categoria: 'SUV', combustible: 'Nafta', transmision: 'Manual', color: '', precio_ars: '', precio_usd: '', descripcion: '' }

function NuevoAuto({ concesionaria, onSuccess }) {
  const [form, setForm] = useState(() => {
    try { return { ...FORM_DEFAULTS, ...JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}') } }
    catch { return FORM_DEFAULTS }
  })
  const [fotos, setFotos] = useState([])
  const [loading, setLoading] = useState(false)
  const [progreso, setProgreso] = useState('')
  const [error, setError] = useState('')

  function setF(k, v) {
    setForm(p => {
      const next = { ...p, [k]: v }
      localStorage.setItem(DRAFT_KEY, JSON.stringify(next))
      return next
    })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (fotos.length < 5) { setError('Debés subir mínimo 5 fotos.'); return }
    setLoading(true)
    setError('')
    try {
      let fotoUrls
      try {
        fotoUrls = await subirFotos(fotos, concesionaria.id, (hechas, total) => setProgreso(`Subiendo fotos ${hechas}/${total}…`))
      } catch (err) {
        setError(err.message)
        return
      }
      setProgreso('Publicando…')
      const { error: insErr } = await supabase.from('autos').insert({
        concesionaria_id: concesionaria.id,
        marca: form.marca, modelo: form.modelo, anio: parseInt(form.anio),
        kilometraje: parseInt(form.kilometraje) || 0,
        tipo: form.tipo, categoria: form.categoria || null, combustible: form.combustible, transmision: form.transmision,
        color: form.color, precio_ars: form.precio_ars || null, precio_usd: form.precio_usd || null,
        descripcion: form.descripcion, fotos: fotoUrls, activo: true,
        nombre_vendedor: concesionaria.nombre || null,
      })
      if (insErr) { setError('No se pudo publicar el vehículo. Revisá los datos y probá de nuevo.'); return }
      localStorage.removeItem(DRAFT_KEY)
      onSuccess()
    } catch {
      setError('Error de conexión. Probá de nuevo.')
    } finally {
      setLoading(false)
      setProgreso('')
    }
  }

  return (
    <div style={{ maxWidth: '800px' }}>
      <div className="panel-page-title">Nueva publicación</div>
      <div className="panel-page-sub">Ingresá las especificaciones del nuevo vehículo.</div>

      <form onSubmit={handleSubmit}>
        <div style={{ background: '#fff', padding: '2.5rem', borderRadius: '14px' }}>
          <div style={{ marginBottom: '2rem' }}>
            <FotosUploader fotos={fotos} setFotos={setFotos} minimo={5} />
          </div>

          <div style={{ fontSize: '13px', fontWeight: 'bold', color: 'var(--white)', marginBottom: '1.5rem', borderBottom: '1px solid var(--gray2)', paddingBottom: '10px' }}>Especificaciones técnicas</div>
          <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '2rem' }}>
            <div className="form-field"><label>Marca *</label><MarcaInput aria-label="Marca" placeholder="Ej: KTM, BMW, Honda..." value={form.marca} onChange={e => setF('marca', e.target.value)} required /></div>
            <div className="form-field"><label>Modelo exacto *</label><input aria-label="Modelo exacto" type="text" placeholder="Ej: Amarok 2.0 TDI" value={form.modelo} onChange={e => setF('modelo', e.target.value)} required /></div>
            <div className="form-field"><label>Año *</label><input aria-label="Año" type="number" placeholder="2024" min="1900" max="2030" value={form.anio} onChange={e => setF('anio', e.target.value)} required /></div>
            <div className="form-field"><label>Kilometraje *</label><NumeroInput aria-label="Kilometraje" sufijo="km" value={form.kilometraje} onChange={v => setF('kilometraje', v)} required /></div>
            <div className="form-field"><label>Condición *</label><select aria-label="Condición" value={form.tipo} onChange={e => setF('tipo', e.target.value)} required><option value="nuevo">0KM / Nuevo</option><option value="usado">Usado</option></select></div>
            <div className="form-field"><label>Categoría *</label><select aria-label="Categoría" value={form.categoria} onChange={e => setF('categoria', e.target.value)} required><optgroup label="Autos"><option value="SUV">SUV</option><option value="Hatchback">Hatchback</option><option value="Sedán">Sedán</option><option value="Pickup">Pickup</option><option value="Minivan">Minivan</option><option value="Coupé">Coupé</option></optgroup><optgroup label="Motos"><option value="Naked">Naked</option><option value="Deportiva">Deportiva</option><option value="Touring">Touring</option><option value="Scooter">Scooter</option><option value="Enduro">Enduro</option><option value="Custom">Custom</option></optgroup><optgroup label="Náutica"><option value="Lancha">Lancha</option><option value="Velero">Velero</option><option value="Yate">Yate</option><option value="Moto de Agua">Moto de Agua</option><option value="Semi-rígido">Semi-rígido</option></optgroup></select></div>
            <div className="form-field"><label>Combustible *</label><select aria-label="Combustible" value={form.combustible} onChange={e => setF('combustible', e.target.value)} required><option>Nafta</option><option>Diesel</option><option>Híbrido</option><option>Eléctrico</option></select></div>
            <div className="form-field"><label>Transmisión *</label><select aria-label="Transmisión" value={form.transmision} onChange={e => setF('transmision', e.target.value)} required><option>Manual</option><option>Automática</option></select></div>
            <div className="form-field"><label>Color exterior *</label><input aria-label="Color exterior" type="text" placeholder="Ej: Plata Metalizado" value={form.color} onChange={e => setF('color', e.target.value)} required /></div>
          </div>

          <div style={{ fontSize: '13px', fontWeight: 'bold', color: 'var(--white)', marginBottom: '1.5rem', borderBottom: '1px solid var(--gray2)', paddingBottom: '10px' }}>Precio</div>
          <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '2rem' }}>
            <div className="form-field"><label>Precio de lista (ARS) *</label><NumeroInput aria-label="Precio de lista (ARS)" prefijo="$" placeholder="25.000.000" value={form.precio_ars} onChange={v => setF('precio_ars', v)} required /></div>
            <div className="form-field"><label>Precio en USD (opcional)</label><NumeroInput aria-label="Precio en USD (opcional)" prefijo="US$" placeholder="15.000" value={form.precio_usd} onChange={v => setF('precio_usd', v)} /></div>
          </div>

          <div style={{ fontSize: '13px', fontWeight: 'bold', color: 'var(--white)', marginBottom: '1.5rem', borderBottom: '1px solid var(--gray2)', paddingBottom: '10px' }}>Información adicional</div>
          <div className="form-field">
            <label>Descripción detallada *</label>
            <textarea aria-label="Descripción detallada" style={{ height: '140px', resize: 'vertical' }} placeholder="Detallar estado general, mantenimientos realizados, accesorios extra, etc." value={form.descripcion} onChange={e => setF('descripcion', e.target.value)} required />
          </div>

          {error && <div style={{ padding: '1rem', background: 'rgba(230,51,41,0.1)', color: 'var(--accent)', border: '1px solid rgba(230,51,41,0.3)', borderRadius: 'var(--radius)', marginTop: '1rem' }}>{error}</div>}

          <div className="acciones-form" style={{ marginTop: '3rem', display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn-primary" disabled={loading}>{loading ? (progreso || 'Procesando…') : 'Publicar en el catálogo'}</button>
          </div>
        </div>
      </form>
    </div>
  )
}

function Consultas({ consultas, reload }) {
  const [detalle, setDetalle] = useState(null)
  const detalleModalRef = useRef(null)
  useModalA11y(detalleModalRef, () => setDetalle(null), !!detalle)

  async function verDetalle(c) {
    setDetalle(c)
    if (!c.leido) {
      await supabase.from('consultas').update({ leido: true }).eq('id', c.id)
      reload()
    }
  }

  const noLeidas = consultas.filter(c => !c.leido).length

  return (
    <div>
      {detalle && (
        <div onClick={() => setDetalle(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(20,20,20,.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
          <div ref={detalleModalRef} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Detalle de consulta" style={{ background: '#fff', borderRadius: '14px', padding: '2.5rem', width: '100%', maxWidth: '500px', border: '1px solid var(--gray2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '21px' }}>Consulta</div>
              <button aria-label="Cerrar" onClick={() => setDetalle(null)} style={{ background: 'transparent', border: 'none', color: 'var(--gray4)', fontSize: '24px', cursor: 'pointer' }}>✕</button>
            </div>
            <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1.25rem', marginBottom: '1.5rem' }}>
              <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '4px' }}>Vehículo</div>
              <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--white)' }}>{detalle.autos?.marca} {detalle.autos?.modelo}</div>
            </div>
            <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
              <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1rem' }}>
                <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '4px' }}>Nombre</div>
                <div style={{ fontSize: '14px', color: 'var(--white)' }}>{detalle.nombre_comprador}</div>
              </div>
              <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1rem' }}>
                <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '4px' }}>Email</div>
                <div style={{ fontSize: '14px', color: 'var(--accent)' }}>{detalle.email_comprador}</div>
              </div>
              {detalle.telefono_comprador && (
                <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1rem' }}>
                  <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '4px' }}>Teléfono</div>
                  <a href={`tel:${detalle.telefono_comprador.replace(/[^\d+]/g, '')}`} style={{ fontSize: '14px', color: 'var(--accent)' }}>{detalle.telefono_comprador}</a>
                </div>
              )}
            </div>
            <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1.25rem', marginBottom: '2rem' }}>
              <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '8px' }}>Mensaje</div>
              <p style={{ fontSize: '14px', color: 'var(--white)', lineHeight: 1.7 }}>{detalle.mensaje}</p>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--gray4)', marginBottom: '1.5rem', fontFamily: 'var(--font-mono)' }}>
              {new Date(detalle.created_at).toLocaleDateString('es-AR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </div>
            <button className="btn-primary" style={{ width: '100%' }}
              onClick={() => window.open(`mailto:${detalle.email_comprador}?subject=Re: ${detalle.autos?.marca} ${detalle.autos?.modelo}&body=Hola ${detalle.nombre_comprador},%0D%0A%0D%0AGracias por tu consulta.%0D%0A%0D%0A`)}>
              Responder por email
            </button>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '2.5rem' }}>
        <div>
          <div className="panel-page-title">Consultas</div>
          <div className="panel-page-sub">
            {noLeidas > 0
              ? <span style={{ color: 'var(--accent)' }}>{noLeidas} sin leer</span>
              : 'Todas leídas'}
            {consultas.length > 0 && ` · ${consultas.length} en total`}
          </div>
        </div>
        {consultas.length > 0 && (
          <button className="btn-secondary" style={{ padding: '8px 18px', fontSize: '12px' }}
            onClick={() => {
              const header = 'Fecha,Vehículo,Nombre,Email,Teléfono,Mensaje,Leída'
              const rows = consultas.map(c => [
                new Date(c.created_at).toLocaleDateString('es-AR'),
                `"${c.autos?.marca || ''} ${c.autos?.modelo || ''}"`,
                `"${c.nombre_comprador || ''}"`,
                c.email_comprador || '',
                `"${c.telefono_comprador || ''}"`,
                `"${(c.mensaje || '').replace(/"/g, '""')}"`,
                c.leido ? 'Sí' : 'No'
              ].join(','))
              const csv = [header, ...rows].join('\n')
              const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url; a.download = `consultas-${new Date().toISOString().slice(0,10)}.csv`
              a.click(); URL.revokeObjectURL(url)
            }}>
            Exportar CSV ↓
          </button>
        )}
      </div>

      {consultas.length === 0
        ? <div style={{ padding: '4rem', textAlign: 'center', background: '#fff', borderRadius: '14px', color: 'var(--gray4)' }}>
            <p style={{ fontSize: '15px' }}>Todavía no recibiste consultas.</p>
          </div>
        : <table className="panel-table">
            <thead>
              <tr>{['', 'Vehículo', 'Interesado', 'Mensaje', 'Fecha', ''].map((h, i) => (
                <th key={i}>{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {consultas.map(c => (
                <tr key={c.id} onClick={() => verDetalle(c)}
                  style={{ background: c.leido ? 'transparent' : 'rgba(230,51,41,0.02)' }}>
                  <td style={{ padding: '16px 20px', width: '8px' }}>
                    {!c.leido && <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--accent)', boxShadow: '0 0 6px var(--accent)' }} />}
                  </td>
                  <td style={{ padding: '16px 20px', color: 'var(--white)', fontSize: '14px', fontWeight: c.leido ? 400 : 600 }}>{c.autos?.marca} {c.autos?.modelo}</td>
                  <td style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px' }}>{c.nombre_comprador}</td>
                  <td style={{ padding: '16px 20px', color: 'var(--gray5)', fontSize: '13px', maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.mensaje}</td>
                  <td style={{ padding: '16px 20px', color: 'var(--gray5)', fontSize: '12px', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>{new Date(c.created_at).toLocaleDateString('es-AR')}</td>
                  <td style={{ padding: '16px 20px' }}><button type="button" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontSize: '12px', color: 'var(--accent)', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>Ver →</button></td>
                </tr>
              ))}
            </tbody>
          </table>
      }
    </div>
  )
}

function Perfil({ concesionaria, onSave }) {
  const [form, setForm] = useState({
    nombre: concesionaria?.nombre || '',
    responsable: concesionaria?.responsable || '',
    telefono: concesionaria?.telefono || '',
    whatsapp: concesionaria?.whatsapp || '',
    email: concesionaria?.email || '',
    ciudad: concesionaria?.ciudad || '',
    direccion: concesionaria?.direccion || '',
    descripcion: concesionaria?.descripcion || '',
    logo_url: concesionaria?.logo_url || '',
    portada_url: concesionaria?.portada_url || ''
  })
  const [loading, setLoading] = useState(false)
  const [ok, setOk] = useState(false)
  const [cambios, setCambios] = useState({})
  const { toast } = useToast()

  function setF(k, v) {
    setForm(p => ({ ...p, [k]: v }))
    setCambios(p => ({ ...p, [k]: v }))
  }

  async function handleSave(e) {
    e.preventDefault()
    setLoading(true)
    // Solo lo que se tocó: el logo y la portada también se editan desde el perfil público.
    const { error } = Object.keys(cambios).length
      ? await supabase.from('concesionarias').update(cambios).eq('id', concesionaria.id)
      : { error: null }
    setLoading(false)
    if (error) { toast('No se pudo guardar el perfil. Probá de nuevo.', 'error'); return }
    setCambios({})
    setOk(true)
    setTimeout(() => setOk(false), 3000)
    onSave()
  }

  return (
    <div style={{ maxWidth: '800px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '.5rem' }}>
        <div className="panel-page-title">Perfil de la agencia</div>
        <a href={`/concesionaria/${concesionaria.id}`} target="_blank" rel="noopener noreferrer">
          <button className="btn-secondary" style={{ padding: '8px 18px', fontSize: '13px' }}>Ver perfil público →</button>
        </a>
      </div>
      <div className="panel-page-sub">Configuración pública de la identidad de la concesionaria.</div>

      <form onSubmit={handleSave} style={{ background: '#fff', padding: '2.5rem', borderRadius: '14px', marginTop: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '2rem', paddingBottom: '2rem', borderBottom: '1px solid var(--gray2)', marginBottom: '2rem' }}>
          <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: 'var(--gray2)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', border: '2px solid var(--gray3)' }}>
            {form.logo_url ? <img src={form.logo_url} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: '24px', fontWeight: 700, color: 'var(--gray4)', fontFamily: 'var(--font-display)' }}>{form.nombre?.[0]?.toUpperCase() || '?'}</span>}
          </div>
          <div style={{ flex: 1 }} className="form-field">
            <label style={{ color: 'var(--white)', fontWeight: 'bold' }}>Logo (URL)</label>
            <input aria-label="Logo (URL)" type="text" placeholder="Pegar enlace de la imagen" value={form.logo_url} onChange={e => setF('logo_url', e.target.value)} style={{ marginTop: '8px' }} />
            <span style={{ fontSize: '12px', color: 'var(--gray5)', marginTop: '4px' }}>Esta imagen aparecerá en tus publicaciones y perfil.</span>
          </div>
        </div>

        <div style={{ marginBottom: '2rem', paddingBottom: '2rem', borderBottom: '1px solid var(--gray2)' }}>
          <div style={{ fontSize: '13px', fontWeight: 'bold', color: 'var(--white)', marginBottom: '1rem' }}>Imagen de portada</div>
          {form.portada_url && (
            <div style={{ height: '120px', borderRadius: 'var(--radius)', overflow: 'hidden', marginBottom: '1rem', border: '1px solid var(--gray3)' }}>
              <img src={form.portada_url} alt="Portada" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          )}
          <div className="form-field">
            <label style={{ color: 'var(--white)', fontWeight: 'bold' }}>URL de la imagen de portada</label>
            <input aria-label="URL de la imagen de portada" type="text" placeholder="Pegar enlace de la imagen de portada" value={form.portada_url} onChange={e => setF('portada_url', e.target.value)} style={{ marginTop: '8px' }} />
            <span style={{ fontSize: '12px', color: 'var(--gray5)', marginTop: '4px' }}>Esta imagen aparecerá como fondo en tu perfil público. Tamaño recomendado: 1200×300px.</span>
          </div>
        </div>

        <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
          <div className="form-field"><label>Nombre comercial</label><input aria-label="Nombre comercial" type="text" value={form.nombre} onChange={e => setF('nombre', e.target.value)} /></div>
          <div className="form-field"><label>Responsable de ventas</label><input aria-label="Responsable de ventas" type="text" value={form.responsable} onChange={e => setF('responsable', e.target.value)} /></div>
          <div className="form-field"><label>Teléfono</label><input aria-label="Teléfono" type="text" value={form.telefono} onChange={e => setF('telefono', e.target.value)} /></div>
          <div className="form-field"><label>WhatsApp</label><input aria-label="WhatsApp" type="text" placeholder="+54 9 387 421-0000" value={form.whatsapp} onChange={e => setF('whatsapp', e.target.value)} /></div>
          <div className="form-field"><label>Email</label><input aria-label="Email" type="email" value={form.email} onChange={e => setF('email', e.target.value)} /></div>
          <div className="form-field"><label>Ciudad y provincia</label><input aria-label="Ciudad y provincia" type="text" value={form.ciudad} onChange={e => setF('ciudad', e.target.value)} /></div>
        </div>
        <div className="form-field" style={{ marginTop: '1.5rem' }}><label>Dirección</label><input aria-label="Dirección" type="text" placeholder="Calle, Número, Barrio" value={form.direccion} onChange={e => setF('direccion', e.target.value)} /></div>
        <div className="form-field" style={{ marginTop: '1.5rem' }}><label>Descripción de la agencia</label><textarea aria-label="Descripción de la agencia" style={{ height: '100px', resize: 'vertical' }} placeholder="Trayectoria, servicios, métodos de pago..." value={form.descripcion} onChange={e => setF('descripcion', e.target.value)} /></div>

        <div style={{ marginTop: '3rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--gray2)', paddingTop: '2rem' }}>
          <div>{ok && <span style={{ color: '#15803d', fontSize: '14px', fontWeight: 500 }}>✓ Configuración guardada exitosamente</span>}</div>
          <button type="submit" className="btn-primary" disabled={loading}>{loading ? 'Guardando…' : 'Guardar cambios'}</button>
        </div>
      </form>
    </div>
  )
}

function MisPagos({ pagos }) {
  const LABELS = {
    subir_tope: 'Subir al tope',
    destacado: 'Destacado (30 días)',
    destacado_individual: 'Destacado individual',
    urgente: 'Urgente (30 días)',
    urgente_individual: 'Urgente individual',
    fijado_home: 'Vehículo fijado en Home',
    banner_home: 'Banner en Home',
    renovar: 'Renovar publicación',
    pack_destacados_10: 'Pack 10 destacados',
    plan_profesional_base: 'Plan Profesional Base',
    plan_profesional_destacado: 'Plan Profesional Destacado',
  }

  if (pagos.length === 0) {
    return (
      <div>
        <div className="panel-page-title">Mis pagos</div>
        <div style={{ padding: '5rem', textAlign: 'center', background: '#fff', borderRadius: '14px', color: 'var(--gray4)' }}>
          <p style={{ fontSize: '15px' }}>No hay pagos registrados aún.</p>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="panel-page-title">Mis pagos</div>
      <div className="panel-page-sub">Historial de pagos procesados vía MercadoPago.</div>
      
      <table className="panel-table">
        <thead>
          <tr>
            {['Fecha', 'Servicio', 'Vehículo', 'Monto', 'Estado'].map(h => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pagos.map((p, i) => (
            <tr key={p.id || i}>
              <td style={{ padding: '16px 20px', fontSize: '13px', color: 'var(--gray4)', whiteSpace: 'nowrap' }}>
                {new Date(p.created_at).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
              </td>
              <td style={{ padding: '16px 20px', fontSize: '13px', color: 'var(--white)', fontWeight: 600 }}>
                {LABELS[p.tipo] || p.tipo}
              </td>
              <td style={{ padding: '16px 20px', fontSize: '13px', color: 'var(--gray4)' }}>
                {p.autos ? `${p.autos.marca} ${p.autos.modelo}` : '—'}
              </td>
              <td style={{ padding: '16px 20px', fontSize: '14px', fontFamily: 'var(--font-display)', color: 'var(--accent)' }}>
                ${Number(p.monto).toLocaleString('es-AR')}
              </td>
              <td style={{ padding: '16px 20px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, padding: '3px 8px', borderRadius: '100px', background: p.estado === 'approved' ? 'rgba(74,222,128,.15)' : 'rgba(0,0,0,.08)', color: p.estado === 'approved' ? '#15803d' : 'var(--gray4)' }}>
                  {estadoPago(p.estado).toUpperCase()}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
