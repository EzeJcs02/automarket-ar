import { describe, it, expect, beforeEach, vi } from 'vitest'
import handler from '../arrepentimiento.js'

const mockFetch = vi.fn()
let ipN = 0
const makeRes = () => {
  const res = { statusCode: 200, _json: null, setHeader() {}, end: () => res }
  res.status = c => { res.statusCode = c; return res }
  res.json = b => { res._json = b; return res }
  return res
}
const enviar = async (extra = {}) => {
  const res = makeRes()
  await handler({
    method: 'POST',
    headers: { origin: 'https://fioramarket.store', 'x-forwarded-for': `8.8.1.${++ipN}` },
    body: { nombre: 'Ana', email: `ana${ipN}@test.com`, nro_operacion: '123', motivo: 'texto libre', ...extra },
  }, res)
  return res
}
const mails = () => mockFetch.mock.calls.filter(c => c[0].includes('api.resend.com')).map(c => JSON.parse(c[1].body))

beforeEach(() => {
  process.env.SUPABASE_URL = 'https://test.supabase.co'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
  process.env.RESEND_API_KEY = 're_test'
  process.env.ADMIN_EMAIL = 'admin@test.com'
  globalThis.fetch = mockFetch
  mockFetch.mockReset()
  mockFetch.mockImplementation(async url => new Response(url.includes('/rest/v1/') ? '[{"id":"r1"}]' : '{}', { status: 200 }))
})

describe('arrepentimiento', () => {
  it('manda dos mails separados, sin la casilla del admin ni el texto libre en el del solicitante', async () => {
    const res = await enviar()
    expect(res._json).toEqual({ ok: true })
    const [admin, cliente] = mails()
    expect(admin.to).toBe('admin@test.com')
    expect(admin.html).toContain('texto libre')
    expect(JSON.stringify(cliente)).not.toContain('admin@test.com')
    expect(cliente.html).not.toContain('texto libre')
  })

  it('avisa si no se pudo mandar el comprobante', async () => {
    mockFetch.mockImplementation(async url => new Response(url.includes('/rest/v1/') ? '[{"id":"r1"}]' : 'cuota', { status: url.includes('resend') ? 429 : 200 }))
    expect((await enviar())._json.warning).toBeDefined()
  })

  it('sin casilla de admin configurada igual registra la solicitud y manda el comprobante', async () => {
    delete process.env.ADMIN_EMAIL
    const res = await enviar()
    expect(res._json).toEqual({ ok: true })
    expect(mails()).toHaveLength(1)
  })

  it('no dice que quedó registrado si la base lo rechaza', async () => {
    mockFetch.mockImplementation(async () => new Response('error', { status: 400 }))
    expect((await enviar()).statusCode).toBe(500)
    expect(mails()).toHaveLength(0)
  })
})
