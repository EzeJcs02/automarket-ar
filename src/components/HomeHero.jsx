import { Link } from 'react-router-dom'
import HomeSearch from './HomeSearch'

function precioDe(auto) {
  if (auto.precio_ars) return '$' + Number(auto.precio_ars).toLocaleString('es-AR')
  if (auto.precio_usd) return 'USD ' + Number(auto.precio_usd).toLocaleString('es-AR')
  return 'Consultar'
}

function kmDe(auto) {
  return auto.kilometraje === 0 ? '0 km' : `${Number(auto.kilometraje || 0).toLocaleString('es-AR')} km`
}

function FotoAuto({ auto }) {
  return auto.fotos?.[0]
    ? <img src={auto.fotos[0]} alt={`${auto.marca} ${auto.modelo} ${auto.anio}`} />
    : <div className="home-hero-car__sin-foto" aria-hidden="true" />
}

// principal: el auto fijado (pago) o el más reciente; secundarios: hasta dos más.
export default function HomeHero({ principal, secundarios = [], esFijado = false, total, loading, publicarHref }) {
  return (
    <section className="home-hero" aria-labelledby="market-title">
      <div className="home-hero__panel">
        <div className="home-hero__texto">
          <span className="home-hero__lugar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
            Salta y el NOA
          </span>
          <h1 id="market-title">Autos y motos de agencias <span>que podés visitar</span></h1>
          <p>Concesionarias verificadas de Salta. Precio en pesos y en dólares, simulador de cuotas y contacto directo por WhatsApp.</p>
          <HomeSearch />
          <div className="home-hero__acciones">
            <Link to="/catalogo" className="home-hero__link">
              {total ? `Ver los ${total} vehículos →` : 'Ver vehículos →'}
            </Link>
            <Link to={publicarHref} className="home-hero__link home-hero__link--suave">Publicar mi agencia →</Link>
          </div>
        </div>

        {(loading || principal) && (
          <div className={`home-hero__autos${secundarios.length ? '' : ' home-hero__autos--solo'}`}>
            {loading ? (
              <div className="home-hero-car home-hero-car--principal home-hero-car--cargando" aria-hidden="true" />
            ) : (
              <>
                <Link to={`/auto/${principal.id}`} className="home-hero-car home-hero-car--principal">
                  <div className="home-hero-car__foto">
                    <FotoAuto auto={principal} />
                    {(esFijado || principal.destacado) && <span className="home-hero-car__etiqueta">{esFijado ? 'Destacado del día' : 'Destacado'}</span>}
                  </div>
                  <div className="home-hero-car__datos">
                    <strong>{principal.marca} {principal.modelo}</strong>
                    <span className="home-hero-car__precio">{precioDe(principal)}</span>
                    <small>{principal.anio} · {kmDe(principal)}{principal.concesionarias?.nombre ? ` · ${principal.concesionarias.nombre}` : ''}</small>
                  </div>
                </Link>
                {secundarios.map(a => (
                  <Link key={a.id} to={`/auto/${a.id}`} className="home-hero-car">
                    <div className="home-hero-car__foto"><FotoAuto auto={a} /></div>
                    <div className="home-hero-car__datos">
                      <strong>{a.marca} {a.modelo}</strong>
                      <span className="home-hero-car__precio">{precioDe(a)}</span>
                    </div>
                  </Link>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
