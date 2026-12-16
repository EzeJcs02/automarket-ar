import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'
import { AuthLayout } from './Auth'

export default function ResetPassword() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const [checking, setChecking] = useState(true)
  const [validLink, setValidLink] = useState(false)
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' && active) {
        setValidLink(true)
        setChecking(false)
      }
    })
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return
      if (session) setValidLink(true)
      setChecking(false)
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (pass.length < 6) { setError('La contraseña debe tener al menos 6 caracteres.'); return }
    if (pass !== pass2) { setError('Las contraseñas no coinciden.'); return }
    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password: pass })
    setLoading(false)
    if (error) { setError('No pudimos actualizar tu contraseña. Probá pedir un nuevo enlace.'); return }
    setDone(true)
    toast('Contraseña actualizada correctamente.', 'success')
  }

  return (
    <AuthLayout titulo={<>Volvé a tu <span>cuenta</span></>} texto="Elegí una contraseña nueva y seguí usando FIORA MARKET.">
      {checking ? (
        <div className="spinner" style={{ margin: '40px auto' }} />
      ) : done ? (
        <>
          <div className="auth-ok" aria-hidden="true">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#15803d" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <h1 className="auth-titulo">Listo</h1>
          <p className="auth-bajada">Tu contraseña fue actualizada. Ya podés seguir usando tu cuenta.</p>
          <button className="pill-btn pill-btn--negro auth-btn" onClick={() => navigate('/')}>Ir al inicio</button>
        </>
      ) : !validLink ? (
        <>
          <h1 className="auth-titulo">Enlace inválido</h1>
          <p className="auth-bajada">Este enlace de recuperación no es válido o ya venció. Pedí uno nuevo desde la pantalla de ingreso.</p>
          <Link to="/login" className="pill-btn pill-btn--negro auth-btn">Volver a ingresar</Link>
        </>
      ) : (
        <>
          <h1 className="auth-titulo">Nueva contraseña</h1>
          <p className="auth-bajada">Elegí una nueva contraseña para tu cuenta.</p>
          <form onSubmit={handleSubmit}>
            <div className="form-field">
              <label>Contraseña nueva</label>
              <input aria-label="Contraseña nueva" type="password" placeholder="Mínimo 6 caracteres" autoComplete="new-password" value={pass} onChange={e => setPass(e.target.value)} minLength={6} required />
            </div>
            <div className="form-field">
              <label>Repetir contraseña</label>
              <input aria-label="Repetir contraseña" type="password" placeholder="••••••••" autoComplete="new-password" value={pass2} onChange={e => setPass2(e.target.value)} minLength={6} required />
            </div>
            {error && <p className="error-msg" role="alert">{error}</p>}
            <button type="submit" className="pill-btn pill-btn--negro auth-btn" style={{ marginTop: '1rem' }} disabled={loading}>
              {loading ? 'Guardando...' : 'Guardar contraseña'}
            </button>
          </form>
        </>
      )}
    </AuthLayout>
  )
}
