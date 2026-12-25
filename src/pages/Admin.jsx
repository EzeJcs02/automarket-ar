import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { PanelSkeleton, ErrorState } from '../components/Estados'
import { estadoPago } from '../lib/estadoPago'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../context/ConfirmContext'
import { useModalA11y } from '../lib/useModalA11y'

export default function Admin() {
  const { user, isAdmin, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()
  const confirmar = useConfirm()
  const [pendientes, setPendientes] = useState([])
  const [aprobadas, setAprobadas] = useState([])
  const [publicaciones, setPublicaciones] = useState([])
  const [pagos, setPagos] = useState([])
  const [usuarios, setUsuarios] = useState([])
  const [publicidades, setPublicidades] = useState([])
  const [consultasAdmin, setConsultasAdmin] = useState([])
  const [resenas, setResenas] = useState([])
  const [arrepentimientos, setArrepentimientos] = useState([])
  const [profesionalesPendientes, setProfesionalesPendientes] = useState([])
  const [profesionalesActivos, setProfesionalesActivos] = useState([])
  const [dataLoading, setDataLoading] = useState(true)
  const [cargaError, setCargaError] = useState(false)
  const [tab, setTab] = useState('pendientes')
  const [nuevaAd, setNuevaAd] = useState({ nombre: '', imagen_url: '', link_url: '', fondo: 'oscuro' })
  const [adLoading, setAdLoading] = useState(false)
  const [consultaDetalle, setConsultaDetalle] = useState(null)
  const consultaModalRef = useRef(null)
  useModalA11y(consultaModalRef, () => setConsultaDetalle(null), !!consultaDetalle)

  async function verConsulta(c) {
    setConsultaDetalle(c)
    if (!c.leido) {
      await supabase.from('consultas').update({ leido: true }).eq('id', c.id)
      setConsultasAdmin(prev => prev.map(x => x.id === c.id ? { ...x, leido: true } : x))
    }
  }

  useEffect(() => {
    if (authLoading) return
    if (!user) { navigate('/login'); return }
    if (!isAdmin) { navigate('/panel'); return }
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isAdmin, authLoading])

  async function loadData() {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const [p, a, pub, pag, usersRes, ads, cons, profPend, profActivos, res, arr] = await Promise.all([
        supabase.from('concesionarias').select('*').eq('aprobada', false).order('created_at'),
        supabase.from('concesionarias').select('*, autos(count)').eq('aprobada', true).order('nombre'),
        supabase.from('autos').select('*, concesionarias(nombre)').eq('activo', true).order('created_at', { ascending: false }).limit(200),
        supabase.from('pagos').select('*, concesionarias(nombre), autos(marca, modelo)').order('created_at', { ascending: false }).limit(200),
        fetch('/api/admin-users', { headers: { Authorization: `Bearer ${session?.access_token}` } }).then(r => r.json()).catch(() => ({ users: [] })),
        supabase.from('publicidades').select('*').order('created_at', { ascending: false }),
        supabase.from('consultas').select('*, autos(marca, modelo), concesionarias(nombre)').order('created_at', { ascending: false }).limit(300),
        supabase.from('profesionales').select('*').eq('aprobado', false).order('created_at'),
        supabase.from('profesionales').select('*').eq('aprobado', true).order('nombre'),
        supabase.from('resenas').select('*').order('created_at', { ascending: false }).limit(300),
        fetch('/api/admin-actions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
          body: JSON.stringify({ action: 'listarArrepentimientos' }),
        }).then(r => r.ok ? r.json() : {}).catch(() => ({})),
      ])
      const fallo = [p, a, pub, pag, ads, cons, profPend, profActivos, res].find(r => r.error)
      if (fallo) throw fallo.error
      setCargaError(false)
      setPendientes(p.data || [])
      setAprobadas(a.data || [])
      setPublicaciones(pub.data || [])
      setPagos(pag.data || [])
      setUsuarios(usersRes.users || [])
      setPublicidades(ads.data || [])
      setConsultasAdmin(cons.data || [])
      setProfesionalesPendientes(profPend.data || [])
      setProfesionalesActivos(profActivos.data || [])
      setResenas(res.data || [])
      // null = no se pudieron leer: no es lo mismo que no tener solicitudes.
      setArrepentimientos(arr.arrepentimientos || null)
    } catch (err) {
      console.error('Admin loadData failed:', err)
      setCargaError(true)
    } finally {
      setDataLoading(false)
    }
  }

  async function adminAction(action, params = {}) {
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/admin-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ action, ...params }),
    })
    if (!res.ok) {
      const { error } = await res.json().catch(() => ({}))
      toast(`Error: ${error || res.statusText}`, 'error')
      return false
    }
    return true
  }

  async function aprobar(id) {
    if (await adminAction('aprobar', { id })) loadData()
  }

  async function rechazar(id) {
    if (!(await confirmar({ titulo: 'Rechazar solicitud', texto: 'Se elimina la concesionaria y todas sus publicaciones. No se puede deshacer.', confirmar: 'Rechazar y eliminar', peligro: true }))) return
    if (await adminAction('rechazar', { id })) loadData()
  }

  async function suspender(id) {
    if (!(await confirmar({ titulo: 'Suspender concesionaria', texto: 'Sus publicaciones dejan de verse en el catálogo hasta que la vuelvas a aprobar.', confirmar: 'Suspender', peligro: true }))) return
    if (await adminAction('suspender', { id })) loadData()
  }

  async function toggleDestacada(c) {
    if (await adminAction('toggleDestacada', { id: c.id, value: !c.destacada })) loadData()
  }

  async function toggleBanner(c) {
    if (await adminAction('toggleBanner', { id: c.id, value: !c.banner_activo })) loadData()
  }

  async function toggleFijado(auto) {
    if (await adminAction('toggleFijado', { id: auto.id, value: !auto.fijado_home })) loadData()
  }

  async function toggleDestacadoAuto(auto) {
    if (await adminAction('toggleDestacadoAuto', { id: auto.id, value: !auto.destacado })) loadData()
  }

  async function toggleUrgenteAuto(auto) {
    if (await adminAction('toggleUrgenteAuto', { id: auto.id, value: !auto.urgente })) loadData()
  }

  async function agregarAd() {
    const imagen_url = nuevaAd.imagen_url.trim()
    if (!nuevaAd.nombre.trim() || !imagen_url) return
    setAdLoading(true)
    const ok = await adminAction('agregarAd', {
      nombre: nuevaAd.nombre.trim(),
      imagen_url,
      link_url: nuevaAd.link_url.trim() || null,
      fondo: nuevaAd.fondo,
    })
    if (!ok) { setAdLoading(false); return }
    setNuevaAd({ nombre: '', imagen_url: '', link_url: '', fondo: 'oscuro' })
    const { data } = await supabase.from('publicidades').select('*').order('created_at', { ascending: false })
    setPublicidades(data || [])
    setAdLoading(false)
  }

  async function toggleAd(ad) {
    if (await adminAction('toggleAd', { id: ad.id, value: !ad.activo }))
      setPublicidades(prev => prev.map(a => a.id === ad.id ? { ...a, activo: !a.activo } : a))
  }

  async function aprobarProfesional(id) {
    if (await adminAction('aprobarProfesional', { id })) loadData()
  }

  async function eliminarUsuario(id, email) {
    if (!(await confirmar({ titulo: 'Eliminar usuario', texto: `Se elimina "${email}" y todas sus publicaciones. No se puede deshacer.`, confirmar: 'Eliminar', peligro: true }))) return
    if (await adminAction('eliminarUsuario', { id })) setUsuarios(prev => prev.filter(u => u.id !== id))
  }

  async function rechazarProfesional(id) {
    if (!(await confirmar({ titulo: 'Rechazar profesional', texto: 'Se elimina el perfil profesional. No se puede deshacer.', confirmar: 'Rechazar y eliminar', peligro: true }))) return
    if (await adminAction('rechazarProfesional', { id })) loadData()
  }

  async function suspenderProfesional(id) {
    if (!(await confirmar({ titulo: 'Suspender profesional', texto: 'Deja de verse en el directorio hasta que lo vuelvas a aprobar.', confirmar: 'Suspender', peligro: true }))) return
    if (await adminAction('suspenderProfesional', { id })) loadData()
  }

  async function toggleVerificadoProfesional(p) {
    if (await adminAction('toggleVerificadoProfesional', { id: p.id, value: !p.verificado })) loadData()
  }

  async function toggleDestacadoProfesional(p) {
    if (await adminAction('toggleDestacadoProfesional', { id: p.id, value: !p.destacado })) loadData()
  }

  async function eliminarAd(id) {
    if (!(await confirmar({ titulo: 'Eliminar publicidad', confirmar: 'Eliminar', peligro: true }))) return
    if (await adminAction('eliminarAd', { id }))
      setPublicidades(prev => prev.filter(a => a.id !== id))
  }

  async function eliminarResena(id) {
    if (!(await confirmar({ titulo: 'Eliminar reseña', texto: 'Deja de verse en la página de la agencia y de contar en su promedio. No se puede deshacer.', confirmar: 'Eliminar', peligro: true }))) return
    if (await adminAction('eliminarResena', { id }))
      setResenas(prev => prev.filter(r => r.id !== id))
  }

  async function resolverArrepentimiento(a) {
    const value = a.estado !== 'resuelto'
    if (await adminAction('resolverArrepentimiento', { id: a.id, value }))
      setArrepentimientos(prev => prev.map(x => x.id === a.id ? { ...x, estado: value ? 'resuelto' : 'pendiente' } : x))
  }

  const navItems = [
    { id: 'pendientes', label: 'Solicitudes pendientes', count: pendientes.length },
    { id: 'aprobadas', label: 'Agencias activas', count: aprobadas.length },
    { id: 'publicaciones', label: 'Publicaciones', count: publicaciones.length },
    { id: 'pagos', label: 'Historial de pagos', count: pagos.length },
    { id: 'usuarios', label: 'Usuarios registrados', count: usuarios.length },
    { id: 'publicidades', label: 'Publicidades laterales', count: publicidades.filter(a => a.activo).length },
    { id: 'consultas-admin', label: 'Consultas globales', count: consultasAdmin.filter(c => !c.leido).length },
    { id: 'arrepentimientos', label: 'Arrepentimientos', count: (arrepentimientos || []).filter(a => a.estado !== 'resuelto').length },
    { id: 'resenas', label: 'Reseñas', count: resenas.length },
    { id: 'prof-pendientes', label: 'Profesionales pendientes', count: profesionalesPendientes.length },
    { id: 'profesionales', label: 'Profesionales activos', count: profesionalesActivos.length },
  ]

  return (
    <div className="page-wrapper panel-layout">

      {/* SIDEBAR */}
      <div className="panel-sidebar" style={{ padding: '2rem 0' }}>
        <div style={{ padding: '0 1.5rem 1.5rem', fontFamily: 'var(--font-display)', fontSize: '18px', color: 'var(--white)', borderBottom: '1px solid var(--gray2)', marginBottom: '1.5rem', fontWeight: 'bold' }}>
          Administración
        </div>
        <div className="sidebar-nav">
          {navItems.map(item => (
            <div key={item.id} onClick={() => setTab(item.id)}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTab(item.id) } }}
              role="button"
              tabIndex={0}
              aria-pressed={tab === item.id}
              className={`sidebar-nav-item${tab === item.id ? ' active' : ''}`}>
              {item.label}
              {item.count > 0 && (
                <span className="sidebar-badge">
                  {item.count}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* CONTENIDO */}
      <div className="panel-content" style={{ flex: 1, overflowY: 'auto' }}>
        {dataLoading ? <PanelSkeleton /> : cargaError ? <ErrorState texto="No pudimos cargar los datos del panel. Revisá tu conexión." onRetry={() => { setDataLoading(true); loadData() }} /> : (
          <>
            {/* PENDIENTES */}
            {tab === 'pendientes' && (
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '32px', marginBottom: '.5rem' }}>Revisión de cuentas</div>
                <div style={{ fontSize: '14px', color: 'var(--gray5)', marginBottom: '3rem' }}>Aprobá o rechazá las nuevas solicitudes de concesionarias.</div>
                {pendientes.length === 0
                  ? <div style={{ padding: '4rem', textAlign: 'center', background: '#fff', borderRadius: '14px' }}><p style={{ color: 'var(--gray4)', fontSize: '15px' }}>No hay solicitudes de alta pendientes.</p></div>
                  : <div style={{ overflowX: 'auto' }}><table className="panel-table" style={{ minWidth: '600px' }}>
                      <thead><tr>{['Concesionaria','Ubicación','Contacto','Fecha','Resolución'].map(h => <th key={h}>{h}</th>)}</tr></thead>
                      <tbody>
                        {pendientes.map(c => (
                          <tr key={c.id}>
                            <td style={{ padding: '16px 20px' }}>
                              <div style={{ color: 'var(--white)', fontWeight: 600, fontSize: '14px' }}>{c.nombre}</div>
                              <div style={{ color: 'var(--gray4)', fontSize: '12px', marginTop: '4px' }}>Responsable: {c.responsable}</div>
                            </td>
                            <td style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px' }}>{c.ciudad}</td>
                            <td style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px' }}>{c.email}</td>
                            <td style={{ padding: '16px 20px', color: 'var(--gray5)', fontSize: '12px', fontFamily: 'var(--font-mono)' }}>{new Date(c.created_at).toLocaleDateString('es-AR')}</td>
                            <td style={{ padding: '16px 20px', display: 'flex', gap: '8px' }}>
                              <button className="btn-primary" onClick={() => aprobar(c.id)} style={{ padding: '6px 16px', fontSize: '12px', background: '#1a7a4a' }}>Aprobar</button>
                              <button className="btn-secondary" onClick={() => rechazar(c.id)} style={{ padding: '6px 16px', fontSize: '12px', borderColor: 'rgba(230,51,41,0.5)', color: 'var(--accent)' }}>Rechazar</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table></div>
                }
              </div>
            )}

            {/* PUBLICACIONES */}
            {tab === 'publicaciones' && (
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '32px', marginBottom: '.5rem' }}>Publicaciones</div>
                <div style={{ fontSize: '14px', color: 'var(--gray5)', marginBottom: '3rem' }}>Marcá autos como Destacados o Urgentes con un clic.</div>
                {publicaciones.length === 0
                  ? <div style={{ padding: '4rem', textAlign: 'center', background: '#fff', borderRadius: '14px' }}><p style={{ color: 'var(--gray4)', fontSize: '15px' }}>No hay publicaciones activas.</p></div>
                  : <div style={{ overflowX: 'auto' }}><table className="panel-table" style={{ minWidth: '650px' }}>
                      <thead>
                        <tr>
                          {['Vehículo', 'Agencia', 'Precio', 'Destacado', 'Urgente', 'Fijado Home'].map(h => (
                            <th key={h}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {publicaciones.map(a => (
                          <tr key={a.id}>
                            <td style={{ padding: '16px 20px' }}>
                              <div style={{ color: 'var(--white)', fontWeight: 600, fontSize: '14px' }}>{a.marca} {a.modelo}</div>
                              <div style={{ color: 'var(--gray5)', fontSize: '12px', marginTop: '2px' }}>{a.anio} · {Number(a.kilometraje || 0).toLocaleString('es-AR')} km</div>
                            </td>
                            <td style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px' }}>{a.concesionarias?.nombre || '—'}</td>
                            <td style={{ padding: '16px 20px', color: 'var(--white)', fontSize: '13px', fontFamily: 'var(--font-mono)' }}>
                              {a.precio_ars ? '$' + Number(a.precio_ars).toLocaleString('es-AR') : 'Consultar'}
                            </td>
                            <td style={{ padding: '16px 20px' }}>
                              <button onClick={() => toggleDestacadoAuto(a)}
                                style={{ padding: '6px 14px', borderRadius: '100px', fontSize: '12px', fontWeight: 700, border: 'none', cursor: 'pointer', transition: 'all .2s',
                                  background: a.destacado ? 'rgba(201,168,76,.25)' : 'rgba(0,0,0,.08)',
                                  color: a.destacado ? '#a07a1c' : 'var(--gray4)' }}>
                                {a.destacado ? 'Destacado' : 'Normal'}
                              </button>
                            </td>
                            <td style={{ padding: '16px 20px' }}>
                              <button onClick={() => toggleUrgenteAuto(a)}
                                style={{ padding: '6px 14px', borderRadius: '100px', fontSize: '12px', fontWeight: 700, border: 'none', cursor: 'pointer', transition: 'all .2s',
                                  background: a.urgente ? 'rgba(230,51,41,.25)' : 'rgba(0,0,0,.08)',
                                  color: a.urgente ? 'var(--accent)' : 'var(--gray4)' }}>
                                {a.urgente ? 'Urgente' : 'Normal'}
                              </button>
                            </td>
                            <td style={{ padding: '16px 20px' }}>
                              <button onClick={() => toggleFijado(a)}
                                style={{ padding: '6px 14px', borderRadius: '100px', fontSize: '12px', fontWeight: 700, border: 'none', cursor: 'pointer', transition: 'all .2s',
                                  background: a.fijado_home ? 'rgba(230,51,41,.25)' : 'rgba(0,0,0,.08)',
                                  color: a.fijado_home ? 'var(--accent)' : 'var(--gray4)' }}>
                                {a.fijado_home ? 'Fijado' : 'Normal'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table></div>
                }
              </div>
            )}

            {/* APROBADAS */}
            {tab === 'aprobadas' && (
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '32px', marginBottom: '.5rem' }}>Agencias activas</div>
                <div style={{ fontSize: '14px', color: 'var(--gray5)', marginBottom: '3rem' }}>Gestión de concesionarias, planes y publicidad.</div>
                {aprobadas.length === 0
                  ? <div style={{ padding: '4rem', textAlign: 'center', background: '#fff', borderRadius: '14px' }}><p style={{ color: 'var(--gray4)', fontSize: '15px' }}>No hay agencias activas actualmente.</p></div>
                  : <div style={{ overflowX: 'auto' }}><table className="panel-table" style={{ minWidth: '600px' }}>
                      <thead><tr>{['Concesionaria','Ciudad','Vehículos','Destacada','Banner Home','Acciones'].map(h => <th key={h}>{h}</th>)}</tr></thead>
                      <tbody>
                        {aprobadas.map(c => (
                          <tr key={c.id}>
                            <td style={{ padding: '16px 20px', color: 'var(--white)', fontWeight: 600, fontSize: '14px' }}>{c.nombre}</td>
                            <td style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px' }}>{c.ciudad}</td>
                            <td style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px', fontFamily: 'var(--font-mono)' }}>{c.autos?.[0]?.count ?? 0}</td>
                            <td style={{ padding: '16px 20px' }}>
                              <button onClick={() => toggleDestacada(c)} style={{ padding: '4px 12px', borderRadius: '100px', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer', background: c.destacada ? 'rgba(230,51,41,.2)' : 'rgba(0,0,0,.06)', color: c.destacada ? 'var(--accent)' : 'var(--gray4)', transition: 'all .2s' }}>
                                {c.destacada ? 'Destacada' : 'Normal'}
                              </button>
                            </td>
                            <td style={{ padding: '16px 20px' }}>
                              <button onClick={() => toggleBanner(c)} style={{ padding: '4px 12px', borderRadius: '100px', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer', background: c.banner_activo ? 'rgba(230,51,41,.2)' : 'rgba(0,0,0,.06)', color: c.banner_activo ? 'var(--accent)' : 'var(--gray4)', transition: 'all .2s' }}>
                                {c.banner_activo ? 'Activo' : 'Inactivo'}
                              </button>
                            </td>
                            <td style={{ padding: '16px 20px' }}>
                              <button className="btn-secondary" onClick={() => suspender(c.id)} style={{ padding: '6px 16px', fontSize: '12px' }}>Suspender</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table></div>
                }
              </div>
            )}

            {/* PAGOS */}
            {tab === 'pagos' && (
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '32px', marginBottom: '.5rem' }}>Historial de pagos</div>
                <div style={{ fontSize: '14px', color: 'var(--gray5)', marginBottom: '3rem' }}>Todos los pagos procesados vía MercadoPago.</div>

                {/* RESUMEN DE INGRESOS */}
                {pagos.length > 0 && (() => {
                  const aprobados = pagos.filter(p => p.estado === 'approved')
                  const total = aprobados.reduce((s, p) => s + (Number(p.monto) || 0), 0)
                  const porTipo = aprobados.reduce((acc, p) => {
                    const k = p.tipo || 'otro'
                    acc[k] = (acc[k] || 0) + (Number(p.monto) || 0)
                    return acc
                  }, {})
                  const top = Object.entries(porTipo).sort((a, b) => b[1] - a[1]).slice(0, 6)
                  const hoy = new Date()
                  const mesActual = aprobados.filter(p => {
                    const d = new Date(p.created_at)
                    return d.getMonth() === hoy.getMonth() && d.getFullYear() === hoy.getFullYear()
                  }).reduce((s, p) => s + (Number(p.monto) || 0), 0)

                  // Evolución mensual
                  const porMes = aprobados.reduce((acc, p) => {
                    const d = new Date(p.created_at)
                    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
                    acc[k] = (acc[k] || 0) + (Number(p.monto) || 0)
                    return acc
                  }, {})
                  const meses = Object.entries(porMes).sort((a, b) => a[0].localeCompare(b[0])).slice(-6)
                  const maxMes = Math.max(...meses.map(m => m[1]), 1)

                  return (
                    <div style={{ marginBottom: '3rem' }}>
                      <div className="dashboard-charts" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '1.5rem' }}>
                        {[
                          { label: 'Total recaudado', value: '$' + total.toLocaleString('es-AR'), sub: `${aprobados.length} pagos aprobados` },
                          { label: 'Este mes', value: '$' + mesActual.toLocaleString('es-AR'), sub: new Date().toLocaleString('es-AR', { month: 'long', year: 'numeric' }) },
                          { label: 'Ticket promedio', value: aprobados.length ? '$' + Math.round(total / aprobados.length).toLocaleString('es-AR') : '—', sub: 'por pago aprobado' },
                        ].map(({ label, value, sub }) => (
                          <div key={label} style={{ background: '#fff', borderRadius: '14px', padding: '1.5rem 2rem' }}>
                            <div style={{ fontSize: '12px', color: 'var(--gray5)', fontFamily: 'var(--font-mono)', marginBottom: '8px' }}>{label}</div>
                            <div style={{ fontSize: '24px', fontFamily: 'var(--font-display)', color: 'var(--white)', marginBottom: '4px' }}>{value}</div>
                            <div style={{ fontSize: '12px', color: 'var(--gray4)' }}>{sub}</div>
                          </div>
                        ))}
                      </div>

                      <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                        {/* Gráfico por tipo */}
                        {top.length > 0 && (
                          <div style={{ background: '#fff', borderRadius: '14px', padding: '1.5rem 2rem' }}>
                            <div style={{ fontSize: '12px', color: 'var(--gray5)', fontFamily: 'var(--font-mono)', marginBottom: '1.25rem' }}>Ingresos por tipo de servicio</div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                              {top.map(([tipo, monto]) => (
                                <div key={tipo} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                  <div style={{ width: '120px', fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', textTransform: 'capitalize', flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tipo.replace(/_/g, ' ')}</div>
                                  <div style={{ flex: 1, background: 'var(--gray2)', borderRadius: '100px', height: '6px', overflow: 'hidden' }}>
                                    <div style={{ height: '100%', background: 'var(--accent)', borderRadius: '100px', width: `${Math.round((monto / top[0][1]) * 100)}%`, transition: 'width .4s' }} />
                                  </div>
                                  <div style={{ width: '90px', textAlign: 'right', fontSize: '13px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--white)', flexShrink: 0 }}>${monto.toLocaleString('es-AR')}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Gráfico evolución mensual */}
                        <div style={{ background: '#fff', borderRadius: '14px', padding: '1.5rem 2rem' }}>
                          <div style={{ fontSize: '12px', color: 'var(--gray5)', fontFamily: 'var(--font-mono)', marginBottom: '1.25rem' }}>Evolución mensual</div>
                          {meses.length === 0 ? (
                            <div style={{ height: '150px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gray4)', fontSize: '13px' }}>Sin datos históricos</div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '15px', height: '150px', paddingTop: '20px' }}>
                              {meses.map(([mes, monto]) => (
                                <div key={mes} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', height: '100%' }}>
                                  <div style={{ flex: 1, width: '100%', background: 'var(--gray2)', borderRadius: '4px', position: 'relative', display: 'flex', alignItems: 'flex-end' }}>
                                    <div style={{ width: '100%', background: 'linear-gradient(to top, var(--accent), #f05040)', borderRadius: '4px', height: `${Math.round((monto / maxMes) * 100)}%`, transition: 'height .4s' }}>
                                      {monto > 0 && (
                                        <div style={{ position: 'absolute', top: '-20px', left: '50%', transform: 'translateX(-50%)', fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--white)', fontWeight: 700 }}>
                                          ${Math.round(monto/1000)}k
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)' }}>{mes}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })()}

                {pagos.length === 0
                  ? <div style={{ padding: '4rem', textAlign: 'center', background: '#fff', borderRadius: '14px' }}><p style={{ color: 'var(--gray4)', fontSize: '15px' }}>No hay pagos registrados aún.</p></div>
                  : <div style={{ overflowX: 'auto' }}><table className="panel-table" style={{ minWidth: '620px' }}>
                      <thead><tr>{['Fecha','Tipo','Vehículo / Agencia','Monto','Estado','MP ID'].map(h => <th key={h}>{h}</th>)}</tr></thead>
                      <tbody>
                        {pagos.map(p => (
                          <tr key={p.id}>
                            <td style={{ padding: '16px 20px', color: 'var(--gray5)', fontSize: '12px', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>{new Date(p.created_at).toLocaleString('es-AR')}</td>
                            <td style={{ padding: '16px 20px' }}>
                              <span style={{ background: 'rgba(201,168,76,.15)', color: '#a07a1c', padding: '3px 10px', borderRadius: '100px', fontSize: '12px', fontWeight: 700, fontFamily: 'var(--font-mono)', textTransform: 'capitalize' }}>{p.tipo?.replace(/_/g, ' ')}</span>
                            </td>
                            <td style={{ padding: '16px 20px' }}>
                              {p.autos ? <div style={{ color: 'var(--white)', fontSize: '13px', fontWeight: 600 }}>{p.autos.marca} {p.autos.modelo}</div> : null}
                              {p.concesionarias ? <div style={{ color: 'var(--gray4)', fontSize: '12px', marginTop: '2px' }}>{p.concesionarias.nombre}</div> : null}
                              {!p.autos && !p.concesionarias ? <span style={{ color: 'var(--gray5)', fontSize: '12px' }}>—</span> : null}
                            </td>
                            <td style={{ padding: '16px 20px', color: 'var(--white)', fontFamily: 'var(--font-mono)', fontSize: '13px', fontWeight: 700 }}>
                              {p.monto ? '$' + Number(p.monto).toLocaleString('es-AR') : '—'}
                            </td>
                            <td style={{ padding: '16px 20px' }}>
                              <span style={{ padding: '3px 10px', borderRadius: '100px', fontSize: '12px', fontWeight: 700,
                                background: p.estado === 'approved' ? 'rgba(74,222,128,.15)' : 'rgba(0,0,0,.08)',
                                color: p.estado === 'approved' ? '#15803d' : 'var(--gray4)' }}>
                                {estadoPago(p.estado)}
                              </span>
                            </td>
                            <td style={{ padding: '16px 20px', color: 'var(--gray5)', fontSize: '12px', fontFamily: 'var(--font-mono)' }}>{p.mp_payment_id || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table></div>
                }
              </div>
            )}

            {/* PUBLICIDADES LATERALES */}
            {tab === 'publicidades' && (
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '32px', marginBottom: '.5rem' }}>Publicidades laterales</div>
                <div style={{ fontSize: '14px', color: 'var(--gray5)', marginBottom: '3rem' }}>Ads externas (mecánicos, lubricentros, etc.) que aparecen en la columna derecha del home.</div>

                {/* FORM NUEVA AD */}
                <div style={{ background: '#fff', borderRadius: '14px', padding: '2rem', marginBottom: '2rem' }}>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--accent)', marginBottom: '1.5rem' }}>Agregar nueva publicidad</div>
                  <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 2fr', gap: '12px', marginBottom: '12px' }}>
                    <div className="form-field" style={{ margin: 0 }}>
                      <label>Nombre del negocio *</label>
                      <input aria-label="Nombre del negocio" placeholder="Ej: Lubricentro López" value={nuevaAd.nombre} onChange={e => setNuevaAd(p => ({ ...p, nombre: e.target.value }))} />
                    </div>
                    <div className="form-field" style={{ margin: 0 }}>
                      <label>URL de imagen * — subí tu imagen a <a href="https://imgur.com/upload" target="_blank" rel="noopener" style={{ color: 'var(--accent)' }}>Imgur</a> o similar y pegá el link</label>
                      <input placeholder="https://i.imgur.com/..." value={nuevaAd.imagen_url} onChange={e => setNuevaAd(p => ({ ...p, imagen_url: e.target.value }))} />
                    </div>
                    <div className="form-field" style={{ margin: 0 }}>
                      <label>Link al hacer clic (opcional)</label>
                      <input aria-label="Link al hacer clic (opcional)" placeholder="https://wa.me/..." value={nuevaAd.link_url} onChange={e => setNuevaAd(p => ({ ...p, link_url: e.target.value }))} />
                    </div>
                  </div>
                  <div style={{ marginBottom: '12px' }}>
                    <div style={{ fontSize: '13px', color: 'var(--gray4)', marginBottom: '8px', fontWeight: 500 }}>Fondo de la imagen</div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {['oscuro', 'claro'].map(f => (
                        <button key={f} onClick={() => setNuevaAd(p => ({ ...p, fondo: f }))}
                          style={{ padding: '7px 20px', borderRadius: '100px', fontWeight: 700, fontSize: '13px', border: '1px solid', cursor: 'pointer', fontFamily: 'var(--font-body)', transition: 'all .2s',
                            background: nuevaAd.fondo === f ? (f === 'oscuro' ? '#111' : '#fff') : 'transparent',
                            color: nuevaAd.fondo === f ? (f === 'oscuro' ? '#fff' : '#111') : 'var(--gray4)',
                            borderColor: nuevaAd.fondo === f ? (f === 'oscuro' ? 'var(--gray3)' : '#ccc') : 'var(--gray2)',
                          }}>
                          {f === 'oscuro' ? '■ Oscuro' : '□ Claro'}
                        </button>
                      ))}
                    </div>
                  </div>
                  {nuevaAd.imagen_url && (
                    <div style={{ marginBottom: '12px' }}>
                      <div style={{ fontSize: '12px', color: 'var(--gray4)', marginBottom: '6px' }}>Preview:</div>
                      <img src={nuevaAd.imagen_url} alt="preview" style={{ width: '90px', height: '100px', objectFit: 'cover', borderRadius: 'var(--radius)', border: '1px solid var(--gray2)' }} onError={e => e.target.style.display='none'} />
                    </div>
                  )}
                  <button className="btn-primary" onClick={agregarAd} disabled={adLoading || !nuevaAd.nombre.trim() || !nuevaAd.imagen_url.trim()} style={{ padding: '8px 24px', fontSize: '13px' }}>
                    {adLoading ? 'Guardando...' : '+ Agregar publicidad'}
                  </button>
                </div>

                {/* LISTA */}
                {publicidades.length === 0
                  ? <div style={{ padding: '4rem', textAlign: 'center', background: '#fff', borderRadius: '14px' }}><p style={{ color: 'var(--gray4)', fontSize: '15px' }}>No hay publicidades cargadas aún.</p></div>
                  : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
                      {publicidades.map(ad => (
                        <div key={ad.id} style={{ background: '#fff', border: `1px solid ${ad.activo ? 'rgba(230,51,41,0.3)' : 'var(--gray2)'}`, borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
                          {ad.imagen_url
                            ? <img src={ad.imagen_url} alt={ad.nombre} style={{ width: '100%', height: '130px', objectFit: 'cover', display: 'block' }} />
                            : <div style={{ width: '100%', height: '130px', background: 'var(--gray2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', color: 'var(--gray4)' }}>Sin imagen</div>
                          }
                          <div style={{ padding: '12px' }}>
                            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--white)', marginBottom: '4px' }}>{ad.nombre}</div>
                            {ad.link_url && <div style={{ fontSize: '12px', color: 'var(--gray4)', marginBottom: '8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ad.link_url}</div>}
                            <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                              <button onClick={() => toggleAd(ad)} style={{ flex: 1, padding: '5px 0', borderRadius: '100px', fontSize: '12px', fontWeight: 700, border: 'none', cursor: 'pointer', background: ad.activo ? 'rgba(74,222,128,.15)' : 'rgba(0,0,0,.08)', color: ad.activo ? '#15803d' : 'var(--gray4)', transition: 'all .2s' }}>
                                {ad.activo ? 'Activa' : 'Inactiva'}
                              </button>
                              <button aria-label="Eliminar publicidad" onClick={() => eliminarAd(ad.id)} style={{ padding: '5px 10px', borderRadius: '100px', fontSize: '12px', fontWeight: 700, border: '1px solid rgba(230,51,41,0.3)', cursor: 'pointer', background: 'transparent', color: 'var(--accent)', transition: 'all .2s' }}>
                                ✕
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                }
              </div>
            )}

            {/* CONSULTAS GLOBALES */}
            {tab === 'consultas-admin' && (
              <div>
                {consultaDetalle && (
                  <div onClick={() => setConsultaDetalle(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(20,20,20,.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
                    <div ref={consultaModalRef} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Detalle de consulta" style={{ background: '#fff', borderRadius: '14px', padding: '2.5rem', width: '100%', maxWidth: '500px', border: '1px solid var(--gray2)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: '21px' }}>Consulta</div>
                        <button aria-label="Cerrar" onClick={() => setConsultaDetalle(null)} style={{ background: 'transparent', border: 'none', color: 'var(--gray4)', fontSize: '24px', cursor: 'pointer' }}>✕</button>
                      </div>
                      <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1rem', marginBottom: '1rem' }}>
                        <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '4px' }}>Vehículo</div>
                        <div style={{ fontWeight: 600 }}>{consultaDetalle.autos?.marca} {consultaDetalle.autos?.modelo}</div>
                        <div style={{ fontSize: '12px', color: 'var(--gray4)', marginTop: '2px' }}>Concesionaria: {consultaDetalle.concesionarias?.nombre || '—'}</div>
                      </div>
                      <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                        <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1rem' }}>
                          <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '4px' }}>Nombre</div>
                          <div style={{ fontSize: '14px' }}>{consultaDetalle.nombre_comprador}</div>
                        </div>
                        <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1rem' }}>
                          <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '4px' }}>Email</div>
                          <div style={{ fontSize: '13px', color: 'var(--accent)' }}>{consultaDetalle.email_comprador}</div>
                        </div>
                        {consultaDetalle.telefono_comprador && (
                          <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1rem' }}>
                            <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '4px' }}>Teléfono</div>
                            <a href={`tel:${consultaDetalle.telefono_comprador.replace(/[^\d+]/g, '')}`} style={{ fontSize: '13px', color: 'var(--accent)' }}>{consultaDetalle.telefono_comprador}</a>
                          </div>
                        )}
                      </div>
                      <div style={{ background: 'var(--fondo)', borderRadius: 'var(--radius)', padding: '1rem', marginBottom: '1.5rem' }}>
                        <div style={{ fontSize: '12px', color: 'var(--gray4)', fontFamily: 'var(--font-mono)', marginBottom: '8px' }}>Mensaje</div>
                        <p style={{ fontSize: '14px', lineHeight: 1.7, margin: 0 }}>{consultaDetalle.mensaje}</p>
                      </div>
                      <button className="btn-primary" style={{ width: '100%' }}
                        onClick={() => window.open(`mailto:${consultaDetalle.email_comprador}?subject=Re: ${consultaDetalle.autos?.marca} ${consultaDetalle.autos?.modelo}`)}>
                        Responder por email
                      </button>
                    </div>
                  </div>
                )}
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '32px', marginBottom: '.5rem' }}>Consultas globales</div>
                <div style={{ fontSize: '14px', color: 'var(--gray5)', marginBottom: '3rem' }}>Todas las consultas recibidas en la plataforma ({consultasAdmin.length} total).</div>
                {consultasAdmin.length === 0
                  ? <div style={{ padding: '4rem', textAlign: 'center', background: '#fff', borderRadius: '14px' }}><p style={{ color: 'var(--gray4)', fontSize: '15px' }}>No hay consultas registradas.</p></div>
                  : <table className="panel-table">
                      <thead><tr>{['Fecha','Vehículo','Agencia','Comprador','Mensaje',''].map(h => <th key={h}>{h}</th>)}</tr></thead>
                      <tbody>
                        {consultasAdmin.map(c => (
                          <tr key={c.id} style={{ background: c.leido ? undefined : 'rgba(230,51,41,0.04)' }}
                            onClick={() => verConsulta(c)}
                            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); verConsulta(c) } }}
                            role="button"
                            tabIndex={0}
                            aria-label={`Ver consulta de ${c.autos?.marca || ''} ${c.autos?.modelo || ''}`}
                            onMouseEnter={e => e.currentTarget.style.background = 'var(--gray1)'}
                            onMouseLeave={e => e.currentTarget.style.background = c.leido ? 'transparent' : 'rgba(230,51,41,0.04)'}>
                            <td style={{ padding: '14px 20px', color: 'var(--gray5)', fontSize: '12px', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>{new Date(c.created_at).toLocaleDateString('es-AR')}</td>
                            <td style={{ padding: '14px 20px', color: 'var(--white)', fontSize: '13px', fontWeight: 600 }}>{c.autos?.marca} {c.autos?.modelo}</td>
                            <td style={{ padding: '14px 20px', color: 'var(--gray4)', fontSize: '12px' }}>{c.concesionarias?.nombre || '—'}</td>
                            <td style={{ padding: '14px 20px' }}>
                              <div style={{ color: 'var(--white)', fontSize: '13px' }}>{c.nombre_comprador}</div>
                              <div style={{ color: 'var(--accent)', fontSize: '12px' }}>{c.email_comprador}</div>
                            </td>
                            <td style={{ padding: '14px 20px', color: 'var(--gray4)', fontSize: '12px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.mensaje}</td>
                            <td style={{ padding: '14px 20px' }}><span style={{ fontSize: '12px', color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>Ver →</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                }
              </div>
            )}

            {/* ARREPENTIMIENTOS */}
            {tab === 'arrepentimientos' && (
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '32px', marginBottom: '.5rem' }}>Arrepentimientos</div>
                <div style={{ fontSize: '14px', color: 'var(--gray5)', marginBottom: '3rem' }}>Solicitudes del botón de arrepentimiento. Respondé cada una antes de su fecha límite.</div>
                {!arrepentimientos
                  ? <ErrorState texto="No pudimos cargar las solicitudes. Revisá tu conexión." onRetry={() => { setDataLoading(true); loadData() }} />
                  : arrepentimientos.length === 0
                  ? <div style={{ padding: '4rem', textAlign: 'center', background: '#fff', borderRadius: '14px' }}><p style={{ color: 'var(--gray4)', fontSize: '15px' }}>No hay solicitudes de arrepentimiento.</p></div>
                  : <table className="panel-table">
                      <thead><tr>{['Recibida','Solicitante','Operación','Motivo','Fecha límite'].map(h => <th key={h}>{h}</th>)}</tr></thead>
                      <tbody>
                        {arrepentimientos.map(a => {
                          const resuelta = a.estado === 'resuelto'
                          const vencida = !resuelta && a.fecha_limite_resolucion && new Date(a.fecha_limite_resolucion) < new Date()
                          return (
                            <tr key={a.id}>
                              <td style={{ padding: '14px 20px', color: 'var(--gray5)', fontSize: '12px', whiteSpace: 'nowrap' }}>{new Date(a.created_at).toLocaleDateString('es-AR')}</td>
                              <td style={{ padding: '14px 20px', fontSize: '13px' }}>
                                <div style={{ color: 'var(--white)', fontWeight: 600 }}>{a.nombre}</div>
                                <a href={`mailto:${a.email}`} style={{ color: 'var(--accent)', fontSize: '12px', overflowWrap: 'anywhere' }}>{a.email}</a>
                                {a.telefono && <div style={{ color: 'var(--gray4)', fontSize: '12px' }}>{a.telefono}</div>}
                              </td>
                              <td style={{ padding: '14px 20px', fontSize: '13px' }}>
                                <div style={{ color: 'var(--white)', overflowWrap: 'anywhere' }}>{a.nro_operacion}</div>
                                {a.monto_pagado && <div style={{ color: 'var(--gray4)', fontSize: '12px' }}>${Number(a.monto_pagado).toLocaleString('es-AR')}</div>}
                              </td>
                              <td style={{ padding: '14px 20px', color: 'var(--gray4)', fontSize: '13px' }}><div style={{ minWidth: '160px', whiteSpace: 'normal', overflowWrap: 'break-word' }}>{a.motivo || '—'}</div></td>
                              <td style={{ padding: '14px 20px', fontSize: '13px', color: vencida ? 'var(--accent)' : undefined, fontWeight: vencida ? 700 : undefined }}>
                                <div style={{ marginBottom: '8px' }}>{resuelta ? 'Resuelta' : a.fecha_limite_resolucion ? new Date(a.fecha_limite_resolucion).toLocaleDateString('es-AR') : '—'}{vencida && ' · vencida'}</div>
                                <button className="btn-secondary" style={{ padding: '6px 14px', fontSize: '12px', whiteSpace: 'nowrap' }} onClick={() => resolverArrepentimiento(a)}>{resuelta ? 'Reabrir' : 'Marcar resuelta'}</button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                }
              </div>
            )}

            {/* RESEÑAS */}
            {tab === 'resenas' && (
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '32px', marginBottom: '.5rem' }}>Reseñas</div>
                <div style={{ fontSize: '14px', color: 'var(--gray5)', marginBottom: '3rem' }}>Opiniones publicadas en las páginas de las agencias. Podés eliminar las falsas u ofensivas.</div>
                {resenas.length === 0
                  ? <div style={{ padding: '4rem', textAlign: 'center', background: '#fff', borderRadius: '14px' }}><p style={{ color: 'var(--gray4)', fontSize: '15px' }}>No hay reseñas publicadas.</p></div>
                  : <table className="panel-table">
                      <thead><tr>{['Fecha','Agencia','Autor','Puntaje','Comentario',''].map(h => <th key={h}>{h}</th>)}</tr></thead>
                      <tbody>
                        {resenas.map(r => (
                          <tr key={r.id}>
                            <td style={{ padding: '14px 20px', color: 'var(--gray5)', fontSize: '12px', whiteSpace: 'nowrap' }}>{new Date(r.created_at).toLocaleDateString('es-AR')}</td>
                            <td style={{ padding: '14px 20px', color: 'var(--white)', fontSize: '13px', fontWeight: 600 }}>{[...aprobadas, ...pendientes].find(c => c.id === r.concesionaria_id)?.nombre || '—'}</td>
                            <td style={{ padding: '14px 20px', fontSize: '13px' }}>
                              <div style={{ color: 'var(--white)' }}>{r.nombre}</div>
                              <div style={{ color: 'var(--gray4)', fontSize: '12px' }}>{r.user_id ? 'Con cuenta' : 'Sin cuenta'}</div>
                            </td>
                            <td style={{ padding: '14px 20px', fontSize: '13px', whiteSpace: 'nowrap' }}>{r.rating} de 5</td>
                            <td style={{ padding: '14px 20px', color: 'var(--gray4)', fontSize: '13px' }}><div style={{ minWidth: '160px', whiteSpace: 'normal', overflowWrap: 'break-word' }}>{r.comentario}</div></td>
                            <td style={{ padding: '14px 20px' }}><button className="btn-secondary" style={{ padding: '6px 14px', fontSize: '12px', color: 'var(--accent)' }} aria-label={`Eliminar la reseña de ${r.nombre}`} onClick={() => eliminarResena(r.id)}>Eliminar</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                }
              </div>
            )}

            {/* USUARIOS */}
            {tab === 'usuarios' && (() => {
              const concByUser = {}
              ;[...pendientes, ...aprobadas].forEach(c => { concByUser[c.user_id] = c })
              const profByUser = {}
              ;[...profesionalesPendientes, ...profesionalesActivos].forEach(p => { profByUser[p.user_id] = p })
              function getTipo(u) {
                if (u.is_admin)
                  return <span style={{ color: 'var(--accent)', fontWeight: 600 }}>Admin</span>
                const c = concByUser[u.id]
                if (c) return c.aprobada
                  ? <span style={{ color: '#15803d', fontWeight: 600 }}>Agencia</span>
                  : <span style={{ color: '#7a5a10', fontWeight: 600 }}>Agencia <span style={{ fontWeight: 400, fontSize: '12px' }}>(pendiente)</span></span>
                const p = profByUser[u.id]
                if (p) return p.aprobado
                  ? <span style={{ color: '#2563eb', fontWeight: 600 }}>Profesional</span>
                  : <span style={{ color: '#7a5a10', fontWeight: 600 }}>Profesional <span style={{ fontWeight: 400, fontSize: '12px' }}>(pendiente)</span></span>
                return <span style={{ color: 'var(--gray4)' }}>Particular</span>
              }
              return (
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: '32px', marginBottom: '.5rem' }}>Usuarios registrados</div>
                  <div style={{ fontSize: '14px', color: 'var(--gray5)', marginBottom: '3rem' }}>Todos los usuarios registrados en la plataforma.</div>
                  {usuarios.length === 0
                    ? <div style={{ padding: '4rem', textAlign: 'center', background: '#fff', borderRadius: '14px' }}><p style={{ color: 'var(--gray4)', fontSize: '15px' }}>No hay usuarios registrados aún.</p></div>
                    : <table className="panel-table">
                        <thead><tr>{['Nombre','Email','Tipo','Registro','Último acceso',''].map(h => <th key={h}>{h}</th>)}</tr></thead>
                        <tbody>
                          {usuarios.map(u => {
                            const c = concByUser[u.id]
                            const p = profByUser[u.id]
                            const displayName = u.nombre || c?.nombre || p?.nombre || <span style={{ color: 'var(--gray4)', fontWeight: 400 }}>—</span>
                            return (
                              <tr key={u.id}>
                                <td style={{ padding: '16px 20px', color: 'var(--white)', fontWeight: 600, fontSize: '14px' }}>{displayName}</td>
                                <td style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px' }}>{u.email}</td>
                                <td style={{ padding: '16px 20px', fontSize: '13px' }}>{getTipo(u)}</td>
                                <td style={{ padding: '16px 20px', color: 'var(--gray5)', fontSize: '12px', fontFamily: 'var(--font-mono)' }}>{new Date(u.created_at).toLocaleDateString('es-AR')}</td>
                                <td style={{ padding: '16px 20px', color: 'var(--gray5)', fontSize: '12px', fontFamily: 'var(--font-mono)' }}>{u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleDateString('es-AR') : '—'}</td>
                                <td style={{ padding: '16px 20px', textAlign: 'right' }}>
                                  <button onClick={() => eliminarUsuario(u.id, u.email)} style={{ padding: '5px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 700, border: '1px solid rgba(230,51,41,0.3)', cursor: 'pointer', background: 'transparent', color: 'var(--accent)', transition: 'all .2s' }}>
                                    Eliminar
                                  </button>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                  }
                </div>
              )
            })()}
            {/* PROFESIONALES PENDIENTES */}
            {tab === 'prof-pendientes' && (
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '32px', marginBottom: '.5rem' }}>Profesionales pendientes</div>
                <div style={{ fontSize: '14px', color: 'var(--gray5)', marginBottom: '3rem' }}>Solicitudes de alta de profesionales automotores.</div>
                {profesionalesPendientes.length === 0
                  ? <div style={{ padding: '4rem', textAlign: 'center', background: '#fff', borderRadius: '14px' }}><p style={{ color: 'var(--gray4)', fontSize: '15px' }}>No hay solicitudes pendientes.</p></div>
                  : <table className="panel-table">
                      <thead><tr>{['Nombre','Categoría','Ciudad','Email','Fecha','Resolución'].map(h => <th key={h}>{h}</th>)}</tr></thead>
                      <tbody>
                        {profesionalesPendientes.map(p => (
                          <tr key={p.id}>
                            <td style={{ padding: '16px 20px', color: 'var(--white)', fontWeight: 600, fontSize: '14px' }}>{p.nombre}</td>
                            <td style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px' }}>{p.categoria}</td>
                            <td style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px' }}>{p.ciudad || '—'}</td>
                            <td style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px' }}>{p.email}</td>
                            <td style={{ padding: '16px 20px', color: 'var(--gray5)', fontSize: '12px', fontFamily: 'var(--font-mono)' }}>{new Date(p.created_at).toLocaleDateString('es-AR')}</td>
                            <td style={{ padding: '16px 20px', display: 'flex', gap: '8px' }}>
                              <button className="btn-primary" onClick={() => aprobarProfesional(p.id)} style={{ padding: '6px 16px', fontSize: '12px', background: '#1a7a4a' }}>Aprobar</button>
                              <button className="btn-secondary" onClick={() => rechazarProfesional(p.id)} style={{ padding: '6px 16px', fontSize: '12px', borderColor: 'rgba(230,51,41,0.5)', color: 'var(--accent)' }}>Rechazar</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                }
              </div>
            )}

            {/* PROFESIONALES ACTIVOS */}
            {tab === 'profesionales' && (
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '32px', marginBottom: '.5rem' }}>Profesionales activos</div>
                <div style={{ fontSize: '14px', color: 'var(--gray5)', marginBottom: '3rem' }}>Gestión de profesionales del directorio.</div>
                {profesionalesActivos.length === 0
                  ? <div style={{ padding: '4rem', textAlign: 'center', background: '#fff', borderRadius: '14px' }}><p style={{ color: 'var(--gray4)', fontSize: '15px' }}>No hay profesionales activos aún.</p></div>
                  : <table className="panel-table">
                      <thead><tr>{['Nombre','Categoría','Ciudad','Plan','Verificado','Destacado','Acciones'].map(h => <th key={h}>{h}</th>)}</tr></thead>
                      <tbody>
                        {profesionalesActivos.map(p => (
                          <tr key={p.id}>
                            <td style={{ padding: '16px 20px', color: 'var(--white)', fontWeight: 600, fontSize: '14px' }}>{p.nombre}</td>
                            <td style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px' }}>{p.categoria}</td>
                            <td style={{ padding: '16px 20px', color: 'var(--gray4)', fontSize: '13px' }}>{p.ciudad || '—'}</td>
                            <td style={{ padding: '16px 20px' }}>
                              <span style={{ padding: '3px 10px', borderRadius: '100px', fontSize: '12px', fontWeight: 700,
                                background: p.plan === 'destacado' ? 'rgba(201,168,76,.2)' : 'rgba(0,0,0,.08)',
                                color: p.plan === 'destacado' ? '#a07a1c' : 'var(--gray4)' }}>
                                {(p.plan || 'base').toUpperCase()}
                              </span>
                            </td>
                            <td style={{ padding: '16px 20px' }}>
                              <button onClick={() => toggleVerificadoProfesional(p)}
                                style={{ padding: '4px 12px', borderRadius: '100px', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer',
                                  background: p.verificado ? 'rgba(74,222,128,.2)' : 'rgba(0,0,0,.06)',
                                  color: p.verificado ? '#15803d' : 'var(--gray4)', transition: 'all .2s' }}>
                                {p.verificado ? 'Verificado ✔' : 'No'}
                              </button>
                            </td>
                            <td style={{ padding: '16px 20px' }}>
                              <button onClick={() => toggleDestacadoProfesional(p)}
                                style={{ padding: '4px 12px', borderRadius: '100px', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer',
                                  background: p.destacado ? 'rgba(201,168,76,.2)' : 'rgba(0,0,0,.06)',
                                  color: p.destacado ? '#a07a1c' : 'var(--gray4)', transition: 'all .2s' }}>
                                {p.destacado ? 'Destacado' : 'Normal'}
                              </button>
                            </td>
                            <td style={{ padding: '16px 20px' }}>
                              <button className="btn-secondary" onClick={() => suspenderProfesional(p.id)} style={{ padding: '6px 16px', fontSize: '12px' }}>Suspender</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                }
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}