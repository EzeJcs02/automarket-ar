// Envío por Resend. Nunca tira: devuelve true sólo si Resend lo aceptó.
export async function enviarEmail(mensaje) {
  const key = process.env.RESEND_API_KEY
  if (!key || !mensaje.to) return false
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'FIORA MARKET <noreply@fioramarket.store>', ...mensaje }),
    })
    if (!r.ok) console.error(`[email] Resend rechazó "${mensaje.subject}": ${r.status} ${await r.text()}`)
    return r.ok
  } catch (err) {
    console.error(`[email] no se pudo enviar "${mensaje.subject}":`, err.message)
    return false
  }
}
