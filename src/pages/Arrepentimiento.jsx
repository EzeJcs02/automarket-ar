import { useEffect, useState } from 'react'
import { setPageMeta } from '../lib/seo'
import { supabase } from '../lib/supabase'
import PageHeader from '../components/PageHeader'

export default function Arrepentimiento() {
  const [form, setForm] = useState({ nombre: '', email: '', telefono: '', nro_operacion: '', motivo: '', fecha_operacion: '', monto_pagado: '' })
  const [enviado, setEnviado] = useState(false)
  const [sinComprobante, setSinComprobante] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    window.scrollTo(0, 0)
    setPageMeta({ title: 'Botón de arrepentimiento', description: 'Solicitá la revocación de tu compra o reserva según la Resolución 424/2020.', path: '/arrepentimiento' })
  }, [])

  function setF(k, v) { setForm(p => ({ ...p, [k]: v })) }

  async function handleSubmit(e) {
    e.preventDefault()
    setEnviando(true)
    setError('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/arrepentimiento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}) },
        body: JSON.stringify(form),
      })
      if (!res.ok) throw new Error('Error al procesar la solicitud')
      const data = await res.json().catch(() => ({}))
      setSinComprobante(!!data.warning)
      setEnviado(true)
    } catch {
      setError('No se pudo enviar la solicitud. Intentá nuevamente o escribinos a contacto@fioramarket.store')
    }
    setEnviando(false)
  }

  return (
    <div className="page-wrapper">
      <PageHeader titulo="Botón de arrepentimiento">
        <p>Según la Resolución 424/2020, tenés derecho a revocar la aceptación de tu compra o reserva dentro de los 10 días computados a partir de la celebración del contrato. Completá el formulario y nos contactaremos a la brevedad.</p>
      </PageHeader>
      <div className="cat-contenedor pagina-cuerpo arrepentimiento">
        {enviado ? (
          <div className="ad-bloque">
            <div className="auth-ok"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#15803d" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg></div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '22px', marginBottom: '.75rem' }}>Solicitud registrada</h2>
            <p style={{ color: 'var(--gray4)', lineHeight: 1.7 }}>
              {sinComprobante
                ? <>Hemos registrado tu solicitud, pero no pudimos enviarte el comprobante por email. Guardá una captura de esta pantalla.{' '}</>
                : <>Hemos registrado tu solicitud y te enviamos un comprobante a{' '}
                  <strong style={{ color: 'var(--white)' }}>{form.email}</strong>.{' '}</>}
              Procesaremos tu pedido en un plazo máximo de{' '}
              <strong style={{ color: 'var(--white)' }}>10 días hábiles</strong>{' '}
              conforme a la{' '}
              <strong style={{ color: 'var(--white)' }}>Resolución 424/2020</strong>.
              Si tenés urgencia, escribinos a{' '}
              <a href="mailto:contacto@fioramarket.store" style={{ color: 'var(--accent)' }}>contacto@fioramarket.store</a>.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="ad-bloque">

            <div className="form-field">
              <label>Nombre completo *</label>
              <input aria-label="Nombre completo" type="text" required placeholder="Ej: Juan Pérez"
                value={form.nombre} onChange={e => setF('nombre', e.target.value)} />
            </div>

            <div className="form-field">
              <label>Email de contacto *</label>
              <input aria-label="Email de contacto" type="email" required placeholder="tu@email.com"
                value={form.email} onChange={e => setF('email', e.target.value)} />
            </div>

            <div className="form-field">
              <label>Teléfono (opcional)</label>
              <input aria-label="Teléfono (opcional)" type="tel" placeholder="Ej: +54 387 000-0000"
                value={form.telefono} onChange={e => setF('telefono', e.target.value)} />
            </div>

            <div className="form-field">
              <label>Número de Reserva / Operación *</label>
              <input aria-label="Número de Reserva / Operación" type="text" required placeholder="Ej: RES-987654"
                value={form.nro_operacion} onChange={e => setF('nro_operacion', e.target.value)} />
            </div>

            <div className="form-field">
              <label>Fecha de la compra / reserva *</label>
              <input aria-label="Fecha de la compra / reserva"
                type="date"
                required
                max={new Date().toISOString().split('T')[0]}
                value={form.fecha_operacion}
                onChange={e => setF('fecha_operacion', e.target.value)}
              />
              {form.fecha_operacion && (() => {
                // Calcular días hábiles transcurridos (excluye sábados y domingos)
                const desde = new Date(form.fecha_operacion)
                const hasta = new Date()
                let diasHabiles = 0
                const cursor = new Date(desde)
                while (cursor < hasta) {
                  cursor.setDate(cursor.getDate() + 1)
                  const dow = cursor.getDay()
                  if (dow !== 0 && dow !== 6) diasHabiles++
                }
                if (diasHabiles > 10) return (
                  <p style={{ fontSize: '12px', color: '#b91c1c', marginTop: '6px', lineHeight: 1.5 }}>
                    Han transcurrido más de <strong>10 días hábiles</strong> desde esa fecha.
                    El plazo de arrepentimiento (Res. 424/2020) podría haber vencido.
                    Igualmente podés enviar la solicitud y nos comunicaremos para informarte.
                  </p>
                )
                return null
              })()}
            </div>

            <div className="form-field">
              <label>Monto de la operación en ARS (opcional)</label>
              <input aria-label="Monto de la operación en ARS (opcional)"
                type="number"
                min="0"
                placeholder="Ej: 70000"
                value={form.monto_pagado}
                onChange={e => setF('monto_pagado', e.target.value)}
              />
              <p style={{ fontSize: '13px', color: 'var(--gray4)' }}>
                Si lo recordás, indicá el importe pagado para agilizar el reembolso.
              </p>
            </div>

            <div className="form-field">
              <label>Motivo (opcional)</label>
              <textarea aria-label="Motivo (opcional)" rows="3" style={{ resize: 'vertical' }} placeholder="Contanos brevemente por qué deseás cancelar..."
                value={form.motivo} onChange={e => setF('motivo', e.target.value)} />
            </div>

            {error && (
              <div style={{ padding: '12px 16px', background: 'rgba(230,51,41,.1)', border: '1px solid rgba(230,51,41,.3)', borderRadius: 'var(--radius)', fontSize: '14px', color: '#b91c1c', marginBottom: '14px' }}>
                {error}
              </div>
            )}

            <button type="submit" className="pill-btn pill-btn--negro" disabled={enviando} style={{ width: '100%', padding: '14px 20px' }}>
              {enviando ? 'Enviando...' : 'Solicitar cancelación'}
            </button>

            <p style={{ fontSize: '13px', color: 'var(--gray4)', textAlign: 'center', margin: '14px 0 0', lineHeight: 1.6 }}>
              Al enviar este formulario, tu solicitud queda registrada con fecha y hora conforme a la Res. 424/2020 de la Secretaría de Comercio Interior.
            </p>
          </form>
        )}
      </div>
    </div>
  )
}
