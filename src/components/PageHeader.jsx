// Encabezado de las páginas internas: el mismo panel oscuro redondeado del hero de la home.
// `compacto`: tira baja con el buscador al costado, para páginas de listados.
export default function PageHeader({ etiqueta, titulo, children, aside, compacto = false }) {
  return (
    <header className={`page-head${compacto ? ' page-head--compacto' : ''}`}>
      <div className="page-head__panel zona-oscura">
        <div className="page-head__texto">
          {etiqueta && <span className="page-head__etiqueta">{etiqueta}</span>}
          <h1>{titulo}</h1>
          {children}
        </div>
        {aside && <div className="page-head__aside">{aside}</div>}
      </div>
    </header>
  )
}

// Buscador en forma de pastilla blanca, como el de la home.
export function PageBuscador({ value, onChange, placeholder, label }) {
  return (
    <div className="page-buscador">
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
      <input type="text" aria-label={label} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />
      {value && <button type="button" aria-label="Borrar búsqueda" onClick={() => onChange('')}>×</button>}
    </div>
  )
}
