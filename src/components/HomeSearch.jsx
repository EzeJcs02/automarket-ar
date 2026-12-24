import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GRUPOS, NOMBRE_GRUPO } from '../lib/tipos'

const CLAVE_CIUDAD = 'fiora_ciudad'
const PRECIOS = [10, 15, 20, 25, 30, 40, 60]

function ciudadGuardada() {
  try { return localStorage.getItem(CLAVE_CIUDAD) || '' } catch { return '' }
}
const normal = s => (s || '').toLowerCase()
// "Salta Capital, Salta" y "Salta Capital" son la misma ciudad.
const ciudadCorta = s => (s || '').split(',')[0].trim()

// stock: lo publicado (categoria, marca, modelo, precio_ars, ciudad), para mostrar cuántos resultados hay antes de buscar.
export default function HomeSearch({ stock }) {
  const navigate = useNavigate()
  const [grupo, setGrupo] = useState('')
  const [q, setQ] = useState('')
  const [precioMax, setPrecioMax] = useState('')
  const [ciudad, setCiudad] = useState(() => ciudadCorta(ciudadGuardada()))

  const autos = stock || []
  // Mientras carga se muestran los habituales, para que la caja no salte al llegar el stock.
  const grupos = !stock ? ['autos', 'motos'] : Object.keys(GRUPOS).filter(g => autos.some(a => GRUPOS[g].includes(a.categoria)))
  const marcas = [...new Set(autos.map(a => a.marca?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'))
  const ciudades = [...new Set(autos.map(a => ciudadCorta(a.concesionarias?.ciudad)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'))
  // Una ciudad guardada que ya no tiene stock no debe filtrar a escondidas.
  const ciudadActiva = !stock || ciudades.includes(ciudad) ? ciudad : ''

  const palabras = normal(q).split(/\s+/).filter(Boolean)
  const cantidad = autos.filter(a =>
    (!grupo || GRUPOS[grupo].includes(a.categoria)) &&
    palabras.every(p => normal(a.marca).includes(p) || normal(a.modelo).includes(p)) &&
    (!precioMax || (a.precio_ars && Number(a.precio_ars) <= Number(precioMax))) &&
    (!ciudadActiva || normal(a.concesionarias?.ciudad).includes(normal(ciudadActiva)))
  ).length

  function buscar(e) {
    e.preventDefault()
    const params = new URLSearchParams()
    if (grupo) params.set('grupo', grupo)
    if (q.trim()) params.set('q', q.trim())
    if (precioMax) params.set('precioMax', precioMax)
    if (ciudadActiva) params.set('ciudad', ciudadActiva)
    try { localStorage.setItem(CLAVE_CIUDAD, ciudadActiva) } catch { /* modo privado: no persistimos */ }
    const qs = params.toString()
    navigate(qs ? `/catalogo?${qs}` : '/catalogo')
  }

  return (
    <form className="buscador" role="search" onSubmit={buscar}>
      {grupos.length > 1 && (
        <div className="buscador__grupos" role="group" aria-label="Tipo de vehículo">
          {['', ...grupos].map(g => (
            <button key={g} type="button" aria-pressed={grupo === g} onClick={() => setGrupo(g)}>{g ? NOMBRE_GRUPO[g] : 'Todos'}</button>
          ))}
        </div>
      )}
      <div className="buscador__campos">
        <label className="buscador__campo buscador__campo--ancho">
          <span>Marca o modelo</span>
          <input type="search" list="buscador-marcas" placeholder="Ej.: Toyota Corolla" value={q} onChange={e => setQ(e.target.value)} />
          <datalist id="buscador-marcas">{marcas.map(m => <option key={m} value={m} />)}</datalist>
        </label>
        <label className="buscador__campo">
          <span>Precio hasta</span>
          <select value={precioMax} onChange={e => setPrecioMax(e.target.value)}>
            <option value="">Sin límite</option>
            {PRECIOS.map(p => <option key={p} value={p * 1000000}>${p} millones</option>)}
          </select>
        </label>
        <label className="buscador__campo">
          <span>Ciudad</span>
          <select value={ciudadActiva} onChange={e => setCiudad(e.target.value)}>
            <option value="">Todas</option>
            {ciudades.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <button type="submit" className="buscador__boton" aria-live="polite">
          {!stock ? 'Buscar' : cantidad === 0 ? 'Sin resultados' : `Ver ${cantidad} ${cantidad === 1 ? 'vehículo' : 'vehículos'}`}
        </button>
      </div>
    </form>
  )
}
