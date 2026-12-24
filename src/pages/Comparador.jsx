import { useNavigate } from 'react-router-dom'
import { useComparador } from '../context/ComparadorContext'
import PageHeader from '../components/PageHeader'
import { EmptyState } from '../components/Estados'

const SPECS = [
  ['Marca', a => a.marca],
  ['Modelo', a => a.modelo],
  ['Año', a => a.anio],
  ['Tipo', a => a.tipo === 'nuevo' ? 'Nuevo' : 'Usado'],
  ['Kilometraje', a => a.kilometraje === 0 ? '0 km' : `${Number(a.kilometraje).toLocaleString('es-AR')} km`],
  ['Combustible', a => a.combustible || '—'],
  ['Transmisión', a => a.transmision || '—'],
  ['Color', a => a.color || '—'],
  ['Precio ARS', a => a.precio_ars ? '$' + Number(a.precio_ars).toLocaleString('es-AR') : 'Consultar'],
  ['Precio USD', a => a.precio_usd ? 'USD ' + Number(a.precio_usd).toLocaleString('es-AR') : '—'],
]

export default function Comparador() {
  const navigate = useNavigate()
  const { lista, quitar, limpiar } = useComparador()

  if (lista.length === 0) return (
    <div className="page-wrapper">
      <PageHeader compacto titulo="Comparador">
        <p>Poné hasta 3 vehículos lado a lado: precio, año, kilómetros y más.</p>
      </PageHeader>
      <div className="cat-contenedor pagina-cuerpo">
        <EmptyState titulo="Todavía no elegiste vehículos" texto="Tocá “Comparar” en las tarjetas del catálogo para sumarlos acá." accion="Ir al catálogo" to="/catalogo" />
      </div>
    </div>
  )

  return (
    <div className="page-wrapper">
      <PageHeader compacto titulo="Comparador" aside={
        <div className="comp-acciones">
          {lista.length < 3 && <button className="pill-btn pill-btn--blanco" onClick={() => navigate('/catalogo')}>+ Agregar vehículo</button>}
          <button className="cabecera__boton" onClick={limpiar}>Limpiar</button>
        </div>
      }>
        <p>{lista.length} de 3 vehículos</p>
      </PageHeader>

      <div className="cat-contenedor pagina-cuerpo">
        <div className="comp-caja">
        <table className="comp-tabla" style={{ minWidth: `${130 + lista.length * 200}px` }}>
          <thead>
            <tr>
              <th><span className="sr-only">Característica</span></th>
              {lista.map(a => (
                <th key={a.id}>
                  {a.fotos?.[0] && <img src={a.fotos[0]} alt="" />}
                  <span>{a.marca}</span>
                  <strong>{a.modelo}</strong>
                  <div>
                    <button className="pill-btn pill-btn--negro" onClick={() => navigate(`/auto/${a.id}`)}>Ver detalle</button>
                    <button className="pill-btn pill-btn--borde" onClick={() => quitar(a.id)}>Quitar</button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SPECS.map(([label, getter]) => {
              const values = lista.map(a => getter(a))
              const allSame = values.every(v => v === values[0])
              return (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {lista.map(a => <td key={a.id} className={!allSame && label === 'Precio ARS' ? 'is-distinto' : undefined}>{getter(a)}</td>)}
                </tr>
              )
            })}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  )
}
