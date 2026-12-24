import { precioDe, kmDe } from '../../src/lib/vehiculo.js'

const BASE_URL = 'https://fioramarket.store'
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

const GENERICA = {
  titulo: 'FIORA MARKET — Vehículos en Argentina',
  descripcion: 'Autos y motos de concesionarias verificadas de Salta y el NOA.',
  imagen: `${BASE_URL}/og-image.jpg`,
  url: `${BASE_URL}/`,
}

const escapar = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

async function buscarAuto(id) {
  if (!UUID.test(id)) return null
  // La anon key alcanza: solo se leen autos activos, que ya son públicos por RLS.
  const key = process.env.SUPABASE_ANON_KEY
  const campos = 'id,marca,modelo,anio,kilometraje,combustible,precio_ars,precio_usd,fotos,concesionarias(nombre,ciudad)'
  try {
    const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/autos?id=eq.${id}&activo=eq.true&select=${campos}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    })
    return r.ok ? (await r.json())[0] : null
  } catch {
    return null
  }
}

// HTML mínimo para WhatsApp, Facebook y similares, que no ejecutan JavaScript y
// por eso no ven los metadatos que arma AutoDetalle.jsx.
export async function htmlVistaAuto(id) {
  const auto = await buscarAuto(id)
  const agencia = auto?.concesionarias
  const v = auto ? {
    titulo: `${auto.marca} ${auto.modelo} ${auto.anio}`,
    descripcion: [precioDe(auto), kmDe(auto), auto.combustible, agencia && [agencia.nombre, agencia.ciudad].filter(Boolean).join(', ')].filter(Boolean).join(' · '),
    imagen: auto.fotos?.[0] || GENERICA.imagen,
    url: `${BASE_URL}/auto/${auto.id}`,
  } : GENERICA
  const [titulo, descripcion, imagen, url] = [v.titulo, v.descripcion, v.imagen, v.url].map(escapar)

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>${titulo}</title>
<meta name="description" content="${descripcion}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="FIORA MARKET">
<meta property="og:locale" content="es_AR">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${titulo}">
<meta property="og:description" content="${descripcion}">
<meta property="og:image" content="${imagen}">
<meta name="twitter:card" content="summary_large_image">
</head>
<body><a href="${url}">${titulo}</a></body>
</html>`
}
