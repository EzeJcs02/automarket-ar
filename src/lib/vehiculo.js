// Cómo se muestran los datos de un vehículo en tarjetas y portada.
export function precioDe(auto) {
  if (auto.precio_ars) return '$' + Number(auto.precio_ars).toLocaleString('es-AR')
  if (auto.precio_usd) return 'USD ' + Number(auto.precio_usd).toLocaleString('es-AR')
  return 'Consultar'
}

export function kmDe(auto) {
  return auto.kilometraje === 0 ? '0 km' : `${Number(auto.kilometraje || 0).toLocaleString('es-AR')} km`
}
