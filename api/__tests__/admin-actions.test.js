import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import handler from '../admin-actions.js'

function makeReq({ body = {}, auth = 'Bearer valid-token' } = {}) {
  return {
    method: 'POST',
    headers: { origin: 'https://fioramarket.store', authorization: auth },
    body,
  }
}

function makeRes() {
  const res = { statusCode: 200, _json: null }
  res.status = (c) => { res.statusCode = c; return res }
  res.json = (b) => { res._json = b; return res }
  res.end = () => res
  res.setHeader = () => {}
  return res
}

const mockFetch = vi.fn()

function mockCaller(user) {
  mockFetch.mockImplementation(async (url) => {
    if (String(url).includes('/auth/v1/user')) return new Response(JSON.stringify(user), { status: 200 })
    return new Response('{}', { status: 200 })
  })
}

beforeEach(() => {
  process.env.SUPABASE_URL = 'https://test.supabase.co'
  process.env.SUPABASE_ANON_KEY = 'test-anon-key'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'
  globalThis.fetch = mockFetch
  mockFetch.mockReset()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('admin-actions — autenticación', () => {
  it('rechaza sin header Authorization', async () => {
    const res = makeRes()
    await handler(makeReq({ auth: null }), res)
    expect(res.statusCode).toBe(401)
  })

  it('rechaza a un usuario sin rol admin', async () => {
    mockCaller({ email: 'no-soy-admin@test.com', app_metadata: {} })
    const res = makeRes()
    await handler(makeReq({ body: { action: 'aprobar', id: 'x' } }), res)
    expect(res.statusCode).toBe(403)
  })

  it('no acepta el rol en user_metadata (lo edita el propio usuario)', async () => {
    mockCaller({ email: 'x@test.com', app_metadata: {}, user_metadata: { role: 'admin' } })
    const res = makeRes()
    await handler(makeReq({ body: { action: 'aprobar', id: 'x' } }), res)
    expect(res.statusCode).toBe(403)
  })
})

describe('admin-actions — propagación de errores de Supabase', () => {
  it('responde 500 si una operación falla, en vez de reportar éxito', async () => {
    mockFetch.mockImplementation(async (url, opts) => {
      if (String(url).includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ email: 'admin@test.com', app_metadata: { role: 'admin' } }), { status: 200 })
      }
      if (String(url).includes('/rest/v1/concesionarias') && opts?.method === 'PATCH') {
        return new Response(JSON.stringify({ message: 'constraint violation', code: '23505' }), { status: 409 })
      }
      return new Response('{}', { status: 200 })
    })
    const res = makeRes()
    await handler(makeReq({ body: { action: 'toggleDestacada', id: 'auto-1', value: true } }), res)
    expect(res.statusCode).toBe(500)
  })
})

describe('admin-actions — aprobar y suspender no pisan las pausas de la concesionaria', () => {
  function capturarPatches() {
    const patches = []
    mockFetch.mockImplementation(async (url, opts) => {
      if (String(url).includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ email: 'admin@test.com', app_metadata: { role: 'admin' } }), { status: 200 })
      }
      if (opts?.method === 'PATCH') patches.push({ url: decodeURIComponent(String(url)), body: JSON.parse(opts.body) })
      return new Response('{}', { status: 200 })
    })
    return patches
  }

  it('aprobar reactiva sólo los autos que apagó el sistema', async () => {
    const patches = capturarPatches()
    const res = makeRes()
    await handler(makeReq({ body: { action: 'aprobar', id: 'c1' } }), res)
    expect(res.statusCode).toBe(200)
    const autos = patches.find(p => p.url.includes('/rest/v1/autos'))
    expect(autos.body).toEqual({ activo: true, suspendido: false })
    expect(autos.url).toContain('concesionaria_id=eq.c1')
    expect(autos.url).toContain('suspendido=eq.true')
  })

  it('suspender marca sólo los autos que estaban publicados', async () => {
    const patches = capturarPatches()
    const res = makeRes()
    await handler(makeReq({ body: { action: 'suspender', id: 'c1' } }), res)
    expect(res.statusCode).toBe(200)
    const autos = patches.find(p => p.url.includes('/rest/v1/autos'))
    expect(autos.body).toEqual({ activo: false, suspendido: true })
    expect(autos.url).toContain('activo=eq.true')
  })
})

describe('admin-actions — moderación de reseñas', () => {
  const borrar = async (role) => {
    const borrados = []
    mockFetch.mockImplementation(async (url, opts) => {
      if (String(url).includes('/auth/v1/user')) return new Response(JSON.stringify({ app_metadata: { role } }), { status: 200 })
      if (opts?.method === 'DELETE') borrados.push(decodeURIComponent(String(url)))
      return new Response(null, { status: 204 })
    })
    const res = makeRes()
    await handler(makeReq({ body: { action: 'eliminarResena', id: 'r1' } }), res)
    return { status: res.statusCode, borrados }
  }

  it('el admin borra sólo la reseña elegida', async () => {
    const { status, borrados } = await borrar('admin')
    expect(status).toBe(200)
    expect(borrados).toHaveLength(1)
    expect(borrados[0]).toContain('/rest/v1/resenas?id=eq.r1')
  })

  it('quien no es admin no puede borrar reseñas', async () => {
    expect(await borrar(undefined)).toEqual({ status: 403, borrados: [] })
  })
})

describe('admin-actions — solicitudes de arrepentimiento', () => {
  const pedir = async (role, body) => {
    const llamadas = []
    mockFetch.mockImplementation(async (url, opts) => {
      if (String(url).includes('/auth/v1/user')) return new Response(JSON.stringify({ app_metadata: { role } }), { status: 200 })
      llamadas.push({ url: decodeURIComponent(String(url)), metodo: opts?.method, body: opts?.body && JSON.parse(opts.body) })
      return opts?.method === 'PATCH' ? new Response(null, { status: 204 }) : new Response('[{"id":"a1"}]', { status: 200, headers: { 'Content-Type': 'application/json' } })
    })
    const res = makeRes()
    await handler(makeReq({ body }), res)
    return { res, llamadas }
  }

  it('sólo el admin las lee', async () => {
    const no = await pedir(undefined, { action: 'listarArrepentimientos' })
    expect(no.res.statusCode).toBe(403)
    expect(no.llamadas).toHaveLength(0)
    const si = await pedir('admin', { action: 'listarArrepentimientos' })
    expect(si.res._json.arrepentimientos).toEqual([{ id: 'a1' }])
  })

  it('marcar resuelta guarda la fecha y reabrir la borra', async () => {
    const ok = (await pedir('admin', { action: 'resolverArrepentimiento', id: 'a1', value: true })).llamadas[0]
    expect(ok.url).toContain('/arrepentimientos?id=eq.a1')
    expect(ok.body.estado).toBe('resuelto')
    expect(ok.body.resuelto_at).toBeTruthy()
    const no = (await pedir('admin', { action: 'resolverArrepentimiento', id: 'a1', value: false })).llamadas[0]
    expect(no.body).toEqual({ estado: 'pendiente', resuelto_at: null })
  })
})

describe('admin-actions — aviso de aprobación', () => {
  const aprobar = async (resend) => {
    process.env.RESEND_API_KEY = 're_test'
    mockFetch.mockImplementation(async (url, opts) => {
      const u = String(url)
      if (u.includes('/auth/v1/user')) return new Response(JSON.stringify({ app_metadata: { role: 'admin' } }), { status: 200 })
      if (u.includes('api.resend.com')) return new Response('{}', { status: resend })
      if (u.includes('/rest/v1/concesionarias') && (opts?.method || 'GET') === 'GET') return new Response(JSON.stringify([{ nombre: 'Agencia', email: 'agencia@test.com' }]), { status: 200, headers: { 'Content-Type': 'application/json' } })
      return new Response(null, { status: 204 })
    })
    const res = makeRes()
    await handler(makeReq({ body: { action: 'aprobar', id: 'c1' } }), res)
    return res
  }

  it('le manda el email a la concesionaria aprobada', async () => {
    expect((await aprobar(200)).statusCode).toBe(200)
    const mail = mockFetch.mock.calls.find(c => String(c[0]).includes('api.resend.com'))
    expect(JSON.parse(mail[1].body).to).toBe('agencia@test.com')
  })

  it('la aprobación vale aunque el email falle', async () => {
    expect((await aprobar(500)).statusCode).toBe(200)
  })
})
