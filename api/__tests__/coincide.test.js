import { describe, it, expect } from 'vitest'
import { coincide } from '../_lib/coincide.js'

const auto = { marca: 'Ford ', modelo: 'Focus', tipo: 'usado', categoria: 'Sedán', combustible: 'Nafta', transmision: 'Manual', anio: 2018, kilometraje: 80000, precio_ars: 15000000, concesionaria_id: 'c1', concesionarias: { ciudad: 'Salta Capital' } }

describe('alertas — mismos criterios que el catálogo', () => {
  it.each([
    [{ busqueda: 'Ford Focus' }, true],
    [{ busqueda: 'Ford Fiesta' }, false],
    [{ marca: 'Ford' }, true],
    [{ ciudad: 'salta' }, true],
    [{ ciudad: 'Jujuy' }, false],
    [{ grupo: 'autos' }, true],
    [{ grupo: 'motos' }, false],
    [{ transmision: 'Automática' }, false],
    [{ kmMax: '50000' }, false],
    [{ kmMax: '100000', precioMax: '20000000' }, true],
    [{ concesionaria: 'c2' }, false],
  ])('%o → %s', (filtros, esperado) => {
    expect(coincide(auto, filtros)).toBe(esperado)
  })

  it('un auto sin precio no entra en una alerta por precio', () => {
    expect(coincide({ ...auto, precio_ars: null }, { precioMax: '20000000' })).toBe(false)
  })

  it('un auto de particular no rompe el filtro de ciudad', () => {
    expect(coincide({ ...auto, concesionarias: null }, { ciudad: 'Salta' })).toBe(false)
  })
})
