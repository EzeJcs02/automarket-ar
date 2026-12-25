import { createClient } from '@supabase/supabase-js'
import { enviarEmail } from './_lib/email.js'

const ALLOWED_ORIGIN = 'https://fioramarket.store'

// Ejecuta una query de Supabase y tira si vino con error, en vez de dejarlo pasar en silencio.
async function run(query) {
  const { error } = await query
  if (error) throw error
}

// El registro promete avisar por email. Si el envío falla no se deshace la aprobación.
async function avisarAprobacion(supabase, tabla, id) {
  const { data } = await supabase.from(tabla).select('nombre, email').eq('id', id).maybeSingle()
  if (!data?.email) { console.error('[admin-actions] aprobado sin email al que avisar:', tabla, id); return }
  const nombre = String(data.nombre || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const esAgencia = tabla === 'concesionarias'
  await enviarEmail({
    to: data.email,
    subject: esAgencia ? 'Tu concesionaria ya está aprobada – FIORA MARKET' : 'Tu perfil ya está aprobado – FIORA MARKET',
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;background:#0a0a0a;color:#f5f3ee;border-radius:12px;overflow:hidden">
        <div style="background:#e63329;padding:24px 32px;font-size:22px;font-weight:900;letter-spacing:.05em">FIORA MARKET</div>
        <div style="padding:32px">
          <div style="font-size:20px;font-weight:700;margin-bottom:8px">¡Listo, ${nombre}!</div>
          <p style="color:#aaa;font-size:15px;line-height:1.6;margin:0 0 24px">${esAgencia
            ? 'Tu concesionaria fue aprobada y ya se ve en FIORA MARKET. Entrá al panel para cargar tus vehículos y completar tu perfil.'
            : 'Tu perfil fue aprobado y ya se ve en el directorio de profesionales.'}</p>
          <a href="https://fioramarket.store/${esAgencia ? 'panel' : 'panel-profesional'}" style="display:inline-block;background:#e63329;color:#fff;padding:12px 28px;border-radius:6px;text-decoration:none;font-weight:bold">Ir a mi panel</a>
        </div>
      </div>`,
  })
}

export default async function handler(req, res) {
  const origin = req.headers.origin
  if (origin === ALLOWED_ORIGIN) res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN)
  res.setHeader('Vary', 'Origin')
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return res.status(405).end()

  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' })

  const token = authHeader.replace('Bearer ', '')
  const supabaseUrl = process.env.SUPABASE_URL
  const anonKey = process.env.SUPABASE_ANON_KEY
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
    })

    if (!userRes.ok) {
      const body = await userRes.text().catch(() => '(no body)')
      console.error('Auth error: status', userRes.status, '| body:', body)
      return res.status(401).json({ error: 'Invalid token' })
    }

    // Mismo criterio que la UI y la función SQL es_admin(): app_metadata sólo se escribe desde el servidor.
    const caller = await userRes.json()
    if (caller.app_metadata?.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' })
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { action, ...params } = req.body || {}

    switch (action) {

      case 'aprobar':
        await run(supabase.from('concesionarias').update({ aprobada: true }).eq('id', params.id))
        // Sólo vuelven los autos que apagó el sistema (suspensión o alta pendiente), no los que pausó la concesionaria.
        await run(supabase.from('autos').update({ activo: true, suspendido: false }).eq('concesionaria_id', params.id).eq('suspendido', true))
        await avisarAprobacion(supabase, 'concesionarias', params.id)
        break

      case 'rechazar':
        await run(supabase.from('consultas').delete().eq('concesionaria_id', params.id))
        await run(supabase.from('autos').delete().eq('concesionaria_id', params.id))
        await run(supabase.from('concesionarias').delete().eq('id', params.id))
        break

      case 'suspender':
        // Marca los que estaban publicados para devolverlos al aprobar de nuevo.
        await run(supabase.from('autos').update({ activo: false, suspendido: true }).eq('concesionaria_id', params.id).eq('activo', true))
        await run(supabase.from('concesionarias').update({ aprobada: false }).eq('id', params.id))
        break

      case 'toggleDestacada':
        await run(supabase.from('concesionarias').update({ destacada: params.value }).eq('id', params.id))
        break

      case 'toggleBanner':
        await run(supabase.from('concesionarias').update({ banner_activo: params.value }).eq('id', params.id))
        break

      case 'cambiarPlan':
        await run(supabase.from('concesionarias').update({ plan: params.plan }).eq('id', params.id))
        await run(supabase.from('pagos').insert({
          concesionaria_id: params.id,
          tipo: `plan_${params.plan}`,
          estado: 'approved',
          monto: 0,
          mp_payment_id: `admin_manual_${Date.now()}`,
        }))
        break

      case 'toggleFijado':
        await run(supabase.from('autos').update({ fijado_home: params.value }).eq('id', params.id))
        break

      case 'toggleDestacadoAuto':
        await run(supabase.from('autos').update({ destacado: params.value, urgente: false }).eq('id', params.id))
        break

      case 'toggleUrgenteAuto':
        await run(supabase.from('autos').update({ urgente: params.value, destacado: false }).eq('id', params.id))
        break

      case 'agregarAd': {
        const imgUrl = params.imagen_url?.trim() || ''
        if (!imgUrl.startsWith('https://')) {
          return res.status(400).json({ error: 'imagen_url debe usar HTTPS' })
        }
        await run(supabase.from('publicidades').insert({
          nombre: params.nombre,
          imagen_url: imgUrl,
          link_url: params.link_url || null,
          fondo: params.fondo || 'oscuro',
          activo: true,
        }))
        break
      }

      case 'toggleAd':
        await run(supabase.from('publicidades').update({ activo: params.value }).eq('id', params.id))
        break

      case 'eliminarAd':
        await run(supabase.from('publicidades').delete().eq('id', params.id))
        break

      case 'eliminarResena':
        await run(supabase.from('resenas').delete().eq('id', params.id))
        break

      // La tabla sólo la lee el servidor: tiene datos personales de quien pide la baja.
      case 'listarArrepentimientos': {
        const { data, error } = await supabase.from('arrepentimientos')
          .select('id, nombre, email, telefono, nro_operacion, motivo, fecha_operacion, monto_pagado, estado, fecha_limite_resolucion, resuelto_at, created_at')
          .order('created_at', { ascending: false }).limit(300)
        if (error) throw error
        return res.status(200).json({ arrepentimientos: data })
      }

      case 'resolverArrepentimiento':
        await run(supabase.from('arrepentimientos').update({
          estado: params.value ? 'resuelto' : 'pendiente',
          resuelto_at: params.value ? new Date().toISOString() : null,
        }).eq('id', params.id))
        break

      // Operaciones de profesionales
      case 'aprobarProfesional':
        await run(supabase.from('profesionales').update({ aprobado: true, activo: true }).eq('id', params.id))
        await avisarAprobacion(supabase, 'profesionales', params.id)
        break

      case 'eliminarUsuario': {
        // 1. Borrado transaccional de filas relacionadas vía RPC (todo o nada).
        const { error: rpcErr } = await supabase.rpc('admin_eliminar_usuario', { p_user_id: params.id })
        if (rpcErr) {
          console.error('[admin-actions] admin_eliminar_usuario RPC falló:', rpcErr)
          return res.status(500).json({ error: 'No se pudieron borrar los datos del usuario', details: rpcErr.message })
        }
        // 2. Borrar auth.users (no se puede dentro de la función SECURITY DEFINER de forma segura).
        const { error: authErr } = await supabase.auth.admin.deleteUser(params.id)
        if (authErr) {
          console.error('[admin-actions] auth.deleteUser falló tras borrado de datos:', authErr)
          return res.status(500).json({ error: 'Datos borrados pero auth.user persiste. Borrar manualmente.', details: authErr.message })
        }
        break
      }

      case 'rechazarProfesional':
        await run(supabase.from('profesionales').delete().eq('id', params.id))
        break

      case 'suspenderProfesional':
        await run(supabase.from('profesionales').update({ aprobado: false, activo: false }).eq('id', params.id))
        break

      case 'toggleVerificadoProfesional':
        await run(supabase.from('profesionales').update({ verificado: params.value }).eq('id', params.id))
        break

      case 'toggleDestacadoProfesional':
        await run(supabase.from('profesionales').update({ destacado: params.value }).eq('id', params.id))
        break

      default:
        return res.status(400).json({ error: `Unknown action: ${action}` })
    }

    res.status(200).json({ ok: true })
  } catch (err) {
    console.error('admin-actions error:', err)
    res.status(500).json({ error: 'Error interno del servidor' })
  }
}
