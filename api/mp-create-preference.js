import { PRECIOS } from './_lib/precios.js'
import { rateLimit } from './_lib/ratelimit.js'

// Extras que se aplican a una publicación.
const TIPOS_DE_AUTO = ['destacado', 'urgente', 'fijado_home', 'subir_tope', 'destacado_individual', 'urgente_individual']

const ALLOWED_ORIGIN = 'https://fioramarket.store'

export default async function handler(req, res) {
  const origin = req.headers.origin
  if (origin === ALLOWED_ORIGIN) res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN)
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Vary', 'Origin')
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.socket?.remoteAddress || 'unknown'
  const allowed = await rateLimit('mp-create-preference', ip, { limit: 10, windowSec: 60 })
  if (!allowed) return res.status(429).json({ error: 'Demasiadas solicitudes. Intentá en un minuto.' })

  try {
    // Verificar identidad del solicitante
    const authHeader = req.headers.authorization
    if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' })
    const token = authHeader.replace('Bearer ', '')

    const supabaseUrl = process.env.SUPABASE_URL
    const anonKey = process.env.SUPABASE_ANON_KEY

    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
    })
    if (!userRes.ok) return res.status(401).json({ error: 'Invalid token' })
    const { id: userId, email: verifiedEmail } = await userRes.json()

    const { tipo, auto_id, concesionaria_id, profesional_id, user_id, origen } = req.body || {}

    const precio = PRECIOS[tipo]
    if (!precio) return res.status(400).json({ error: 'Tipo de pago inválido' })

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    const sbHeaders = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    }

    // Validar ownership: si se provee concesionaria_id, debe pertenecer al usuario autenticado
    if (concesionaria_id) {
      const concRes = await fetch(
        `${supabaseUrl}/rest/v1/concesionarias?id=eq.${encodeURIComponent(concesionaria_id)}&select=user_id,aprobada`,
        { headers: sbHeaders }
      )
      const [conc] = await concRes.json().catch(() => [])
      if (!conc || conc.user_id !== userId) {
        return res.status(403).json({ error: 'No tenés permiso para usar este recurso' })
      }
      if (!conc.aprobada) {
        return res.status(409).json({ error: 'Tu agencia todavía no está aprobada: nadie vería lo que pagás. Probá cuando te avisemos.' })
      }
    }

    // Validar ownership: si se provee profesional_id, debe pertenecer al usuario autenticado
    if (profesional_id) {
      const profRes = await fetch(
        `${supabaseUrl}/rest/v1/profesionales?id=eq.${encodeURIComponent(profesional_id)}&select=user_id,plan,plan_vence_at`,
        { headers: sbHeaders }
      )
      const [prof] = await profRes.json().catch(() => [])
      if (!prof || prof.user_id !== userId) {
        return res.status(403).json({ error: 'No tenés permiso para usar este recurso' })
      }
      if (tipo === 'plan_profesional_base' && prof.plan === 'destacado') {
        return res.status(409).json({ error: 'Ya tenés el plan Destacado, que incluye todo lo del Base.' })
      }
    }

    // Validar ownership: si se provee user_id, debe coincidir con el usuario autenticado
    if (user_id && user_id !== userId) {
      return res.status(403).json({ error: 'No tenés permiso para usar este recurso' })
    }

    // Los autos de concesionaria no vencen (el cron sólo vence particulares): renovarlos sería cobrar por nada.
    if (tipo === 'renovar') {
      if (!auto_id) return res.status(400).json({ error: 'Falta la publicación a renovar' })
      const autoRes = await fetch(
        `${supabaseUrl}/rest/v1/autos?id=eq.${encodeURIComponent(auto_id)}&select=concesionaria_id,user_id`,
        { headers: sbHeaders }
      )
      const [auto] = await autoRes.json().catch(() => [])
      if (!auto || auto.user_id !== userId) return res.status(403).json({ error: 'No tenés permiso para usar este recurso' })
      if (auto.concesionaria_id) return res.status(400).json({ error: 'Las publicaciones de concesionaria no vencen, no hace falta renovarlas' })
    }

    if (TIPOS_DE_AUTO.includes(tipo)) {
      if (!auto_id) return res.status(400).json({ error: 'Falta la publicación' })
      const autoRes = await fetch(
        `${supabaseUrl}/rest/v1/autos?id=eq.${encodeURIComponent(auto_id)}&select=concesionaria_id,user_id,activo,destacado,urgente,destacado_expira_at,urgente_expira_at`,
        { headers: sbHeaders }
      )
      const [auto] = await autoRes.json().catch(() => [])
      // Si es de una agencia, tiene que ser la que ya se validó arriba.
      const propio = auto && (auto.concesionaria_id ? auto.concesionaria_id === concesionaria_id : auto.user_id === userId)
      if (!propio) return res.status(403).json({ error: 'No tenés permiso para usar este recurso' })
      if (!auto.activo) return res.status(409).json({ error: 'Esta publicación no se ve en el catálogo. Reactivala antes de promocionarla.' })
      // Destacado y Urgente no conviven: comprar uno apagaría el otro, que ya está pago.
      const otro = tipo.startsWith('destacado') ? 'urgente' : tipo.startsWith('urgente') ? 'destacado' : null
      if (otro && auto[otro] && Date.parse(auto[`${otro}_expira_at`]) > Date.now()) {
        return res.status(409).json({
          error: `Esta publicación tiene un ${otro} pago vigente hasta el ${new Date(auto[`${otro}_expira_at`]).toLocaleDateString('es-AR')}. Podés cambiarlo cuando venza.`,
        })
      }
    }

    const APP_URL = process.env.APP_URL || 'https://fioramarket.store'
    const back_url = origen === 'mi-cuenta' ? `${APP_URL}/mi-cuenta`
      : origen === 'panel-profesional' ? `${APP_URL}/panel-profesional`
      : `${APP_URL}/panel`

    const body = {
      items: [{
        title: precio.titulo,
        quantity: 1,
        currency_id: 'ARS',
        unit_price: precio.monto,
      }],
      metadata: {
        tipo,
        auto_id: auto_id || null,
        concesionaria_id: concesionaria_id || null,
        profesional_id: profesional_id || null,
        user_id: userId, // usar siempre el userId verificado, no el del body
        user_email: verifiedEmail || null, // idem: el email real de la sesión, no el que mande el cliente
      },
      back_urls: {
        success: `${back_url}?mp=ok`,
        failure: `${back_url}?mp=fail`,
        pending: `${back_url}?mp=pending`,
      },
      auto_return: 'approved',
      notification_url: `${APP_URL}/api/mp-webhook`,
    }

    const response = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })

    const data = await response.json()

    if (!response.ok) {
      console.error('MP error:', data)
      return res.status(500).json({ error: 'Error al crear preferencia de pago' })
    }

    return res.status(200).json({
      init_point: data.init_point,
      sandbox_init_point: data.sandbox_init_point,
    })
  } catch (err) {
    console.error('mp-create-preference error:', err)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
}
