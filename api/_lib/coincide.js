import { GRUPOS } from '../../src/lib/tipos.js'

const igual = (a, b) => String(a || '').trim().toLowerCase() === String(b).trim().toLowerCase()
const contiene = (a, b) => String(a || '').toLowerCase().includes(String(b).toLowerCase())

// Mismos criterios que fetchAutos en src/pages/Catalogo.jsx: la alerta tiene que
// avisar de lo mismo que la persona vio al guardarla.
export function coincide(a, f) {
  if (f.tipo && a.tipo !== f.tipo) return false
  if (f.grupo && !GRUPOS[f.grupo]?.includes(a.categoria)) return false
  if (f.categoria && a.categoria !== f.categoria) return false
  if (f.marca && !igual(a.marca, f.marca)) return false
  if (f.combustible && a.combustible !== f.combustible) return false
  if (f.transmision && a.transmision !== f.transmision) return false
  if (f.concesionaria && a.concesionaria_id !== f.concesionaria) return false
  if (f.ciudad && !contiene(a.concesionarias?.ciudad, f.ciudad)) return false
  if ((f.precioMin || f.precioMax) && a.precio_ars == null) return false
  if (f.precioMin && Number(a.precio_ars) < Number(f.precioMin)) return false
  if (f.precioMax && Number(a.precio_ars) > Number(f.precioMax)) return false
  if (f.anioDesde && Number(a.anio) < Number(f.anioDesde)) return false
  if (f.anioHasta && Number(a.anio) > Number(f.anioHasta)) return false
  if (f.kmMax && (a.kilometraje == null || Number(a.kilometraje) > Number(f.kmMax))) return false
  // Palabra por palabra: "Ford Focus" es marca Ford + modelo Focus.
  const palabras = String(f.busqueda || '').split(/\s+/).filter(Boolean)
  return palabras.every(p => contiene(a.marca, p) || contiene(a.modelo, p))
}
