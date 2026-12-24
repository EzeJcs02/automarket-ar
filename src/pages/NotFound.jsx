import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import { setPageMeta } from '../lib/seo'

const DESTINOS = [
  ['/catalogo', 'Catálogo', 'Autos y motos publicados, con filtros por precio, marca y año.'],
  ['/concesionarias', 'Concesionarias', 'Las agencias verificadas de Salta y todo su stock.'],
  ['/planes', 'Planes', 'Publicá gratis y mirá los extras para que se vea más.'],
]

export default function NotFound() {
  useEffect(() => { setPageMeta({ title: 'Página no encontrada', noindex: true }) }, [])

  return (
    <div className="page-wrapper">
      <PageHeader etiqueta="Error 404" titulo="No encontramos esta página">
        <p>La dirección no existe o la página se movió.</p>
        <div className="page-head__fila">
          <Link to="/" className="pill-btn pill-btn--blanco">Ir al inicio</Link>
        </div>
      </PageHeader>
      <div className="cat-contenedor pagina-cuerpo">
        <nav className="destinos" aria-label="Seguí por acá">
          {DESTINOS.map(([to, titulo, texto]) => (
            <Link key={to} to={to}><strong>{titulo} →</strong><span>{texto}</span></Link>
          ))}
        </nav>
      </div>
    </div>
  )
}
