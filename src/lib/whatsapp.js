// Arma el número para wa.me en formato internacional argentino (549 + característica + número).
// En la base los números están cargados a mano: "3875039650", "0387 503-9650", "+54 9 387 503 9650"…
// wa.me sin código de país abre un chat con un número inexistente.
export function numeroWhatsapp(numero) {
  let d = String(numero || '').replace(/\D/g, '')
  if (!d) return ''
  if (d.startsWith('549')) return d
  if (d.startsWith('54')) return '549' + d.slice(2)
  d = d.replace(/^0+/, '')
  return '549' + d
}

export function linkWhatsapp(numero, mensaje) {
  const n = numeroWhatsapp(numero)
  if (!n) return ''
  return `https://wa.me/${n}${mensaje ? `?text=${encodeURIComponent(mensaje)}` : ''}`
}
