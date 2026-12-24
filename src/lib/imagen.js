// Fotos achicadas por Vercel (ver "images" en vercel.json; `ancho` tiene que ser uno de sus `sizes`).
// Si el servicio falla o se agota el cupo del plan, onError vuelve a la foto original.
export function fotoProps(url, ancho) {
  if (!import.meta.env.PROD || !url?.includes('.supabase.co/storage/')) return { src: url }
  return {
    src: `/_vercel/image?url=${encodeURIComponent(url)}&w=${ancho}&q=75`,
    onError: e => { if (e.currentTarget.src !== url) e.currentTarget.src = url },
  }
}
