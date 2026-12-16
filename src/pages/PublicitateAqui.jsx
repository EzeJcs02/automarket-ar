import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { setPageMeta } from '../lib/seo'
import { supabase } from '../lib/supabase'
import PageHeader from '../components/PageHeader'

// Cuando haya un número de WhatsApp para publicidad (solo dígitos, con código de país, ej. 5493871234567),
// los botones de contacto pasan a abrir WhatsApp en vez del email.
const WHATSAPP_PUBLICIDAD = ''
const EMAIL_PUBLICIDAD = 'publicidad@fioramarket.store'
const MENSAJE = 'Hola! Quiero anunciar mi negocio en FIORA MARKET.'

const contacto = WHATSAPP_PUBLICIDAD
  ? { href: `https://wa.me/${WHATSAPP_PUBLICIDAD}?text=${encodeURIComponent(MENSAJE)}`, canal: 'WhatsApp', externo: true }
  : { href: `mailto:${EMAIL_PUBLICIDAD}?subject=${encodeURIComponent('Anuncio en la home')}&body=${encodeURIComponent(MENSAJE)}`, canal: 'email', externo: false }
// Verde solo si de verdad abre WhatsApp
const CLASE_CONTACTO = `pill-btn ${WHATSAPP_PUBLICIDAD ? 'pill-btn--wa' : 'pill-btn--rojo'}`

const RUBROS = ['🔧 Talleres mecánicos', '🛢️ Lubricentros', '🛡️ Seguros', '📄 Gestores y escribanos', '⚙️ Repuesteras', '✨ Estética vehicular', '🚚 Transporte y flete']

const PREGUNTAS = [
  ['¿Cuánto tarda en salir?', 'Lo publicamos el mismo día que recibimos la imagen.'],
  ['¿No tengo diseño, me ayudan?', 'Sí, con tu logo y una frase te armamos una imagen simple.'],
  ['¿Puedo cambiar el anuncio?', 'Sí, cuantas veces quieras durante los 30 días.'],
  ['¿Hay contrato?', 'No. Pagás por 30 días y renovás solo si te sirve.'],
]

function BotonContacto({ children, className }) {
  return (
    <a href={contacto.href} className={className} {...(contacto.externo ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {children}
    </a>
  )
}

export default function PublicitateAqui() {
  // Números reales de la plataforma, leídos en vivo (no cifras de ejemplo).
  const [stock, setStock] = useState(null)
  useEffect(() => {
    Promise.all([
      supabase.from('autos').select('id', { count: 'exact', head: true }).eq('activo', true),
      supabase.from('concesionarias').select('id', { count: 'exact', head: true }).eq('aprobada', true),
    ]).then(([rAutos, rConc]) => {
      if (rAutos.error || rConc.error) return
      setStock({ autos: rAutos.count ?? 0, agencias: rConc.count ?? 0 })
    })
  }, [])

  useEffect(() => { setPageMeta({ title: 'Publicitá aquí', description: 'Anunciá tu negocio en la home de FIORA MARKET, frente a quienes buscan autos y motos en Salta y el NOA.', path: '/publicitate' }) }, [])

  return (
    <div className="page-wrapper">
      <PageHeader etiqueta="Publicidad para comercios" titulo={<>Tu negocio frente a los que <span>buscan auto en Salta</span></>} aside={
        <div className="pub-datos">
          {stock && <>
            <div className="pub-dato"><strong>{stock.autos}</strong><span>vehículos publicados hoy</span></div>
            <div className="pub-dato"><strong>{stock.agencias}</strong><span>agencia{stock.agencias !== 1 ? 's' : ''} verificada{stock.agencias !== 1 ? 's' : ''}</span></div>
          </>}
          <div className="pub-dato pub-dato--ancho"><strong>📍 Salta y el NOA</strong><span>Público local que está por comprar, vender o mantener un vehículo.</span></div>
        </div>
      }>
        <p>Talleres, lubricentros, seguros, gestores y repuesteras: aparecé en la home de FIORA MARKET, donde la gente entra a mirar autos y motos de agencias de Salta y el NOA.</p>
        <div className="page-head__fila">
          <BotonContacto className={CLASE_CONTACTO}>Consultar por {contacto.canal}</BotonContacto>
          <a href="#precios" className="pill-btn pill-btn--blanco">Ver precios ↓</a>
        </div>
      </PageHeader>

      <div className="cat-contenedor">
        {/* DÓNDE APARECE */}
        <section className="pub-seccion">
          <h2 className="pub-titulo">Así se ve tu anuncio</h2>
          <p className="pub-bajada">Un solo lugar, bien visible: el espacio publicitario de la home, justo después de los vehículos recién publicados.</p>
          <div className="pub-preview">
            <div className="pub-pantalla" role="img" aria-label="Vista previa de la home con el espacio publicitario marcado">
              <div className="pub-pantalla__barra"><i /><i /><i /></div>
              <div className="pub-mini">
                <div className="pub-mini__nav" />
                <div className="pub-mini__hero"><i /><i /></div>
                <div className="pub-mini__tipos">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>
                <div className="pub-mini__grilla"><i /><i /><i /></div>
                <div className="pub-mini__ad"><b>Tu anuncio</b><i /><i /></div>
                <div className="pub-mini__dealers"><i /><i /></div>
              </div>
            </div>
            <ol className="pub-puntos">
              <li><span className="paso-n">1</span><div><strong>En la página principal</strong>La primera que ve cualquiera que entra a buscar un vehículo.</div></li>
              <li><span className="paso-n">2</span><div><strong>Con link a tu web o tu WhatsApp</strong>Un toque y el cliente te escribe directo.</div></li>
              <li><span className="paso-n">3</span><div><strong>Lo cargamos nosotros</strong>Nos mandás la imagen (o te ayudamos a armarla) y queda online en el día.</div></li>
            </ol>
          </div>
        </section>

        {/* PRECIOS */}
        <section className="pub-seccion" id="precios">
          <h2 className="pub-titulo">Precios</h2>
          <p className="pub-bajada">Sin contratos: pagás por 30 días y renovás si te sirve.</p>
          <div className="pub-productos">
            <article className="pub-producto pub-producto--principal">
              <span className="pub-producto__tag">Para comercios y servicios</span>
              <h3>Anuncio en la home</h3>
              <div className="pub-precio">$15.000 <small>/ 30 días</small></div>
              <p>Tu imagen en el espacio publicitario de la home. Si hay varios anunciantes, rotan cada pocos segundos.</p>
              <ul className="pub-lista">
                <li>Imagen horizontal (te pasamos la medida)</li>
                <li>Link a tu web, Instagram o WhatsApp</li>
                <li>Online en el día</li>
                <li>Cambiás la imagen cuando quieras</li>
              </ul>
              <BotonContacto className={CLASE_CONTACTO}>Quiero anunciar</BotonContacto>
            </article>
            <article className="pub-producto pub-producto--dealer">
              <span className="pub-producto__tag">Para concesionarias</span>
              <h3>Concesionaria destacada</h3>
              <div className="pub-precio">$50.000 <small>/ 30 días</small></div>
              <p>La portada de tu agencia en la home con el botón “Conocé sus vehículos”. Se contrata y se paga desde tu panel con MercadoPago.</p>
              <ul className="pub-lista">
                <li>Tu showroom y tu logo en la home</li>
                <li>Lleva directo a tu catálogo</li>
                <li>Pago online, se activa solo</li>
              </ul>
              <Link to="/planes" className="pill-btn pill-btn--borde">Ver planes para agencias →</Link>
            </article>
          </div>
        </section>

        {/* PARA QUIÉN */}
        <section className="pub-seccion">
          <h2 className="pub-titulo">Ideal para</h2>
          <div className="pub-rubros">{RUBROS.map(r => <span key={r}>{r}</span>)}</div>
        </section>

        {/* PREGUNTAS */}
        <section className="pub-seccion">
          <h2 className="pub-titulo">Preguntas frecuentes</h2>
          <div className="pub-faq">
            {PREGUNTAS.map(([p, r]) => <div key={p}><strong>{p}</strong><p>{r}</p></div>)}
          </div>
        </section>

        {/* CIERRE */}
        <div className="pub-cierre">
          <div>
            <h2>¿Lo charlamos?</h2>
            <p>{WHATSAPP_PUBLICIDAD ? 'Respondemos por WhatsApp.' : `Escribinos a ${EMAIL_PUBLICIDAD} y te respondemos.`}</p>
          </div>
          <BotonContacto className="pill-btn pill-btn--blanco">Escribir por {contacto.canal}</BotonContacto>
        </div>
      </div>
    </div>
  )
}
