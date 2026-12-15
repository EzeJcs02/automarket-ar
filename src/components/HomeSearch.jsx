import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const CLAVE_CIUDAD = 'fiora_ciudad'

function ciudadGuardada() {
  try { return localStorage.getItem(CLAVE_CIUDAD) || '' } catch { return '' }
}

export default function HomeSearch() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [ciudad, setCiudad] = useState(ciudadGuardada)
  const [ciudades, setCiudades] = useState([])

  // Sugerimos solo ciudades donde hay concesionarias aprobadas, para no mandar
  // a nadie a un catálogo vacío.
  useEffect(() => {
    supabase.from('concesionarias').select('ciudad').eq('aprobada', true)
      .then(({ data }) => {
        const unicas = new Set((data || []).map(c => c.ciudad?.trim()).filter(Boolean))
        setCiudades([...unicas].sort((a, b) => a.localeCompare(b, 'es')))
      })
  }, [])

  function buscar(e) {
    e.preventDefault()
    const params = new URLSearchParams()
    if (q.trim()) params.set('q', q.trim())
    if (ciudad.trim()) params.set('ciudad', ciudad.trim())
    try { localStorage.setItem(CLAVE_CIUDAD, ciudad.trim()) } catch { /* modo privado: no persistimos */ }
    const qs = params.toString()
    navigate(qs ? `/catalogo?${qs}` : '/catalogo')
  }

  return (
    <form className="home-search" role="search" onSubmit={buscar} style={{ marginBottom: '1.5rem' }}>
      <label className="home-search__field home-search__field--query">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
        <input type="search" aria-label="Marca o modelo" placeholder="Marca o modelo" value={q} onChange={e => setQ(e.target.value)} />
      </label>
      <label className="home-search__field">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
        <input type="text" list="home-ciudades" aria-label="Ciudad" placeholder="Cerca de… (ciudad)" value={ciudad} onChange={e => setCiudad(e.target.value)} />
        <datalist id="home-ciudades">
          {ciudades.map(c => <option key={c} value={c} />)}
        </datalist>
      </label>
      <button type="submit" className="btn-primary">Buscar</button>
    </form>
  )
}
