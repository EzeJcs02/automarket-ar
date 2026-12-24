import { Link } from 'react-router-dom'
import { useComparador } from '../context/ComparadorContext'
import { fotoProps } from '../lib/imagen'
import { kmDe, precioDe } from '../lib/vehiculo'

export default function CarCard({ auto, isFavorito = false, onToggleFavorito, prioridad = false }) {
  const { agregar, quitar, estaEnLista, lista } = useComparador()
  const enComparador = estaEnLista(auto.id)
  const comparadorLleno = !enComparador && lista.length >= 3
  const fotos = auto.fotos || []
  const agencia = auto.concesionarias

  return (
    <article className={`car-card${auto.destacado && !auto.urgente ? ' car-card--destacado' : ''}`}>
      <div className="car-foto">
        {fotos[0]
          ? <img className="car-img-real" {...fotoProps(fotos[0], 640)} alt={`${auto.marca} ${auto.modelo} ${auto.anio}`} loading={prioridad ? 'eager' : 'lazy'} fetchPriority={prioridad ? 'high' : undefined} decoding="async" />
          : <div className="car-img-placeholder">Sin fotos todavía</div>}
        <div className="car-sellos">
          {auto.urgente ? <span className="car-sello car-sello--urgente">Urgente</span> : auto.destacado ? <span className="car-sello">Destacado</span> : null}
          {auto.tipo === 'nuevo' && <span className="car-sello car-sello--claro">Nuevo</span>}
        </div>
        {fotos.length > 1 && <span className="car-cantidad-fotos">{fotos.length} fotos</span>}
        {onToggleFavorito && (
          <button
            className="car-favorito"
            aria-pressed={isFavorito}
            aria-label={isFavorito ? 'Quitar de favoritos' : 'Guardar en favoritos'}
            onClick={() => onToggleFavorito(auto.id)}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill={isFavorito ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 20.5S3.5 15.6 3.5 9.3A4.8 4.8 0 0 1 12 6.3a4.8 4.8 0 0 1 8.5 3c0 6.3-8.5 11.2-8.5 11.2z" /></svg>
          </button>
        )}
      </div>

      <div className="car-body">
        <h3 className="car-name"><Link to={`/auto/${auto.id}`} className="car-enlace">{auto.marca?.trim()} {auto.modelo}</Link></h3>
        <p className="car-specs">{[auto.anio, kmDe(auto), auto.combustible].filter(Boolean).join(' · ')}</p>
        <div className="car-precios">
          <span className="car-price">{precioDe(auto)}</span>
          {auto.precio_ars && auto.precio_usd && <span className="car-usd">USD {Number(auto.precio_usd).toLocaleString('es-AR')}</span>}
        </div>
        <div className="car-pie">
          <span className="car-dealer">{agencia?.nombre || (auto.concesionaria_id ? '' : 'Particular')}
            {agencia?.plan === 'premium' && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Verificada"><path d="M20 6L9 17l-5-5" /></svg>}
            {agencia?.ciudad && <small>{agencia.ciudad.split(',')[0]}</small>}</span>
          <button
            className="car-comparar"
            aria-pressed={enComparador}
            disabled={comparadorLleno}
            title={comparadorLleno ? 'Comparador lleno (máx. 3)' : undefined}
            onClick={() => { if (enComparador) quitar(auto.id); else agregar(auto) }}>
            {enComparador ? 'Comparando' : 'Comparar'}
          </button>
        </div>
      </div>
    </article>
  )
}
