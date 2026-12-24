import { Link } from 'react-router-dom'
import HomeSearch from './HomeSearch'
import { fotoProps } from '../lib/imagen'
import { kmDe, precioDe } from '../lib/vehiculo'

// principal: el auto fijado (pago) o el primero de la lista.
export default function HomeHero({ principal, esFijado = false, stock, loading }) {
  return (
    <section className="portada" aria-labelledby="market-title">
      <div className="portada__banda">
        <div className="portada__contenido">
          <div className="portada__texto">
            <h1 id="market-title">Autos y motos de agencias que podés visitar</h1>
            <p>Concesionarias verificadas de Salta. Precio en pesos y en dólares, simulador de cuotas y contacto directo por WhatsApp.</p>
          </div>
          {loading && <div className="portada__auto portada__auto--cargando" aria-hidden="true" />}
          {!loading && principal && (
            <Link to={`/auto/${principal.id}`} className="portada__auto">
              {principal.fotos?.[0] && <img {...fotoProps(principal.fotos[0], 1280)} alt={`${principal.marca} ${principal.modelo} ${principal.anio}`} fetchPriority="high" />}
              <span className="portada__ficha">
                <span>
                  <strong>{principal.marca} {principal.modelo}</strong>
                  <small>{esFijado ? 'Destacado del día · ' : ''}{principal.anio} · {kmDe(principal)}</small>
                </span>
                <b>{precioDe(principal)}</b>
              </span>
            </Link>
          )}
        </div>
      </div>
      <div className="portada__buscador"><HomeSearch stock={stock} /></div>
    </section>
  )
}
