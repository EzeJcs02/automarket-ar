import { describe, it, expect, beforeEach, vi } from 'vitest'
import handler from '../sitemap.js'
import vercel from '../../vercel.json'

const ID = '0135b1b0-de62-4968-945b-bc793bd1e9b3'
const AUTO = {
  id: ID, marca: 'Citroen', modelo: 'C3', anio: 2023, kilometraje: 20000, combustible: 'Nafta',
  precio_ars: 19380000, fotos: ['https://fotos.test/c3.jpg', 'https://fotos.test/otra.jpg'],
  concesionarias: { nombre: 'RL AUTOMOTORES', ciudad: 'Salta Capital' },
}

const mockFetch = vi.fn()

async function pedir(query) {
  const res = { headers: {} }
  res.setHeader = (k, v) => { res.headers[k] = v }
  res.status = c => { res.statusCode = c; return res }
  res.send = b => { res.body = b; return res }
  await handler({ query }, res)
  return res
}

const responder = filas => mockFetch.mockImplementation(async () => new Response(JSON.stringify(filas), { status: 200 }))

beforeEach(() => {
  process.env.SUPABASE_URL = 'https://test.supabase.co'
  process.env.SUPABASE_ANON_KEY = 'test-anon-key'
  globalThis.fetch = mockFetch
  mockFetch.mockReset()
})

describe('vista previa de un auto al compartir', () => {
  it('muestra nombre, precio y primera foto', async () => {
    responder([AUTO])
    const res = await pedir({ auto: ID })
    expect(res.headers['Content-Type']).toContain('text/html')
    expect(res.body).toContain('og:title" content="Citroen C3 2023"')
    expect(res.body).toContain('$19.380.000 · 20.000 km · Nafta · RL AUTOMOTORES, Salta Capital')
    expect(res.body).toContain('og:image" content="https://fotos.test/c3.jpg"')
    expect(res.body).toContain(`og:url" content="https://fioramarket.store/auto/${ID}"`)
  })

  it('no se guarda en caché: la misma dirección sirve la app a las personas', async () => {
    responder([AUTO])
    expect((await pedir({ auto: ID })).headers['Cache-Control']).toBe('no-store')
  })

  it('escapa el HTML que venga en los datos', async () => {
    responder([{ ...AUTO, modelo: '"><script>alert(1)</script>' }])
    expect((await pedir({ auto: ID })).body).not.toContain('<script>')
  })

  it('un auto particular o sin fotos usa la imagen general', async () => {
    responder([{ ...AUTO, fotos: null, concesionarias: null }])
    const { body } = await pedir({ auto: ID })
    expect(body).toContain('/og-image.jpg')
    expect(body).toContain('20.000 km · Nafta"')
  })

  it('auto inexistente o caída de la base: vista general', async () => {
    responder([])
    expect((await pedir({ auto: ID })).body).toContain('og:title" content="FIORA MARKET')
    mockFetch.mockRejectedValue(new Error('caída'))
    expect((await pedir({ auto: ID })).body).toContain('og:title" content="FIORA MARKET')
  })

  it('no consulta la base con un id inválido', async () => {
    await pedir({ auto: 'x&select=*' })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('sin auto sigue siendo el sitemap, con autos y agencias', async () => {
    // Como la base real: updated_at no existe en estas tablas y pedirla da 400.
    mockFetch.mockImplementation(async url => String(url).includes('updated_at')
      ? new Response('{"code":"42703"}', { status: 400 })
      : new Response(JSON.stringify([{ id: ID, created_at: '2026-05-27T20:05:49Z', renovado_at: '2026-06-10T00:00:00Z' }]), { status: 200 }))
    const res = await pedir({})
    expect(res.headers['Content-Type']).toBe('application/xml')
    expect(res.body).toMatch(new RegExp(`/auto/${ID}</loc>\\s*<lastmod>2026-06-10<`))
    expect(res.body).toMatch(new RegExp(`/concesionaria/${ID}</loc>\\s*<lastmod>2026-05-27<`))
  })
})

describe('rewrite de vercel.json', () => {
  const regla = vercel.rewrites[0]
  const coincide = ua => new RegExp(`^${regla.has[0].value}$`).test(ua)

  it('desvía a los lectores de links', () => {
    for (const ua of ['WhatsApp/2.23.20.0 A', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'TelegramBot (like TwitterBot)', 'Twitterbot/1.0']) expect(coincide(ua)).toBe(true)
  })

  it('no desvía a personas ni a Google', () => {
    for (const ua of [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0',
      'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36 [FBAN/EMA;FBAV/440.0]',
      'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36 [Pinterest/Android]',
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    ]) expect(coincide(ua)).toBe(false)
  })
})
