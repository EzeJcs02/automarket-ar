/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, useLocation } from 'react-router-dom'

// Registro de cada query final contra la tabla `autos` (se llena cuando el
// código bajo test llama a .range(), que es como Catalogo.jsx cierra la query).
const autosCalls = []

vi.mock('../../lib/supabase', () => {
  function makeChain(table) {
    const filtros = []
    const chain = {
      select: () => chain,
      eq: (col, val) => { filtros.push(['eq', col, val]); return chain },
      gte: (col, val) => { filtros.push(['gte', col, val]); return chain },
      lte: (col, val) => { filtros.push(['lte', col, val]); return chain },
      or: (expr) => { filtros.push(['or', expr]); return chain },
      ilike: (col, val) => { filtros.push(['ilike', col, val]); return chain },
      order: () => chain,
      single: () => Promise.resolve({ data: null, error: null }),
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
      range: (from, to) => {
        if (table === 'autos') autosCalls.push({ filtros, from, to })
        return Promise.resolve({ data: [], count: 0, error: null })
      },
      // patrón `.then(cb)` usado para las queries que no usan .range()
      then: (resolve) => resolve({ data: [], error: null }),
    }
    return chain
  }
  return { supabase: { from: (table) => makeChain(table) } }
})

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: null, concesionaria: null, isAdmin: false, loading: false }),
}))

import Catalogo from '../Catalogo.jsx'

// Sin globals de vitest, RTL no limpia solo el DOM entre tests.
afterEach(cleanup)

function renderCatalogo(url = '/catalogo') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Catalogo />
    </MemoryRouter>
  )
}

describe('Catalogo — botón Limpiar', () => {
  beforeEach(() => {
    autosCalls.length = 0
  })

  it('vuelve a pedir la lista de autos sin ningún filtro aplicado', async () => {
    const user = userEvent.setup()
    renderCatalogo()

    // Esperar a que termine la carga inicial (efecto de montaje).
    await waitFor(() => expect(autosCalls.length).toBeGreaterThan(0))

    // Elegir un filtro de condición: se aplica solo, sin botón de confirmar.
    await user.click(screen.getByRole('button', { name: 'Nuevo' }))

    await waitFor(() => {
      const ultima = autosCalls[autosCalls.length - 1]
      expect(ultima.filtros).toContainEqual(['eq', 'tipo', 'nuevo'])
    })

    // Limpiar: la siguiente query a `autos` no debe tener el filtro de tipo
    // (este es exactamente el bug: fetchAutos usaba la clausura vieja de
    // `filtros` en vez de los valores recién limpiados).
    await user.click(screen.getAllByRole('button', { name: 'Limpiar filtros' })[0])

    await waitFor(() => {
      const ultima = autosCalls[autosCalls.length - 1]
      expect(ultima.filtros).not.toContainEqual(['eq', 'tipo', 'nuevo'])
    })
  })
})

describe('Catalogo — ciudad desde la URL', () => {
  beforeEach(() => {
    autosCalls.length = 0
  })

  it('aplica el filtro de ciudad de ?ciudad= en la primera carga', async () => {
    renderCatalogo('/catalogo?ciudad=Salta')

    await waitFor(() => expect(autosCalls.length).toBeGreaterThan(0))

    expect(autosCalls[0].filtros).toContainEqual(['ilike', 'concesionarias.ciudad', '%Salta%'])
    expect(screen.getByLabelText('Ciudad o localidad')).toHaveValue('Salta')
  })
})

describe('Catalogo — la búsqueda vive en la URL', () => {
  beforeEach(() => {
    autosCalls.length = 0
  })

  const Url = () => <output data-testid="url">{useLocation().search}</output>
  function renderConMenu(url) {
    return render(
      <MemoryRouter initialEntries={[url]}>
        <Link to="/catalogo?q=Toyota">buscar Toyota en el menú</Link>
        <Url />
        <Catalogo />
      </MemoryRouter>
    )
  }
  const ultima = () => autosCalls[autosCalls.length - 1]

  it('escribe los filtros en la URL y los recuerda para "Volver al catálogo"', async () => {
    const user = userEvent.setup()
    renderConMenu('/catalogo')
    await user.click(screen.getByRole('button', { name: 'Nuevo' }))
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('?tipo=nuevo'))
    expect(sessionStorage.getItem('catalogo')).toBe('?tipo=nuevo')
  })

  it('al volver recupera filtros, orden y página', async () => {
    renderConMenu('/catalogo?tipo=usado&orden=precio_asc&pagina=2')
    await waitFor(() => expect(autosCalls.length).toBeGreaterThan(0))
    expect(autosCalls[0].filtros).toContainEqual(['eq', 'tipo', 'usado'])
    expect(autosCalls[0].from).toBe(24)
    expect(screen.getByLabelText('Ordenar resultados')).toHaveValue('precio_asc')
  })

  it('buscar desde el menú estando en el catálogo cambia los resultados', async () => {
    const user = userEvent.setup()
    renderConMenu('/catalogo?tipo=nuevo')
    await user.click(screen.getByText('buscar Toyota en el menú'))
    await waitFor(() => expect(ultima().filtros).toContainEqual(['or', 'marca.ilike.%Toyota%,modelo.ilike.%Toyota%']))
    expect(ultima().filtros).not.toContainEqual(['eq', 'tipo', 'nuevo'])
    expect(screen.getByTestId('url')).toHaveTextContent('?q=Toyota')
  })
})
