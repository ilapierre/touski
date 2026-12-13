import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import Recipes from './Recipes'
import RecipeCard from '../components/RecipeCard'
import RecipeModal from '../components/RecipeModal'


vi.mock('../restrictions', () => ({
  useRestrictions: () => ({
    restrictions: { gluten: {}, lactose: {} },
    label: (key) => key,
  }),
}))

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open')
  }
})

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const makeRecipe = (id, overrides = {}) => ({
  id,
  name: `Recette ${id}`,
  source: 'MealDB',
  image_url: null,
  is_ai: false,
  ingredients: [],
  instructions: '',
  ...overrides,
})


const mockApi = (handler) => {
  const fetchMock = vi.fn((input, options) => {
    const url = new URL(String(input), 'http://localhost')
    const { status = 200, body = {} } = handler(url, options) ?? { status: 404 }
    return Promise.resolve({
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve(body),
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const callsTo = (fetchMock, path) =>
  fetchMock.mock.calls.filter(([input]) => new URL(String(input), 'http://localhost').pathname === path)

// Tests unitaires 

describe('Tests unitaires', () => {
  it('RecipeCard : affiche le nom, la source, le badge IA, et appelle onSelect au clic', async () => {
    const recipe = makeRecipe(1, { name: 'Poulet rôti', source: 'MealDB', is_ai: true })
    const onSelect = vi.fn()

    render(<RecipeCard recipe={recipe} onSelect={onSelect} />)

    expect(screen.getByText('MealDB')).toBeInTheDocument()
    expect(screen.getByText('IA')).toBeInTheDocument()
    expect(screen.getByText('P')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Poulet rôti' }))
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledWith(recipe)
  })

  it('RecipeModal : liste les ingrédients, découpe les instructions par ligne et ferme au clic sur ×', async () => {
    const recipe = makeRecipe(2, {
      name: 'Crêpes',
      source: 'https://www.exemple.com/crepes',
      ingredients: [
        { name: 'Farine', measure: '250 g' },
        { name: 'Lait', measure: '50 cl' },
      ],
      instructions: 'Mélanger la farine et le lait.\r\n\r\n  Laisser reposer 1 h.  \nFaire cuire.',
    })
    const onClose = vi.fn()

    render(<RecipeModal recipe={recipe} onClose={onClose} />)

    const dialog = screen.getByRole('dialog', { name: 'Crêpes' })

    
    expect(within(dialog).getByText('Farine')).toBeInTheDocument()
    expect(within(dialog).getByText('250 g')).toBeInTheDocument()
    expect(within(dialog).getByText('Lait')).toBeInTheDocument()

    // Instructions : une étape par ligne non vide, espaces retirés
    const steps = within(dialog).getAllByRole('listitem').map((li) => li.textContent)
    expect(steps).toEqual(
      expect.arrayContaining([
        'Mélanger la farine et le lait.',
        'Laisser reposer 1 h.',
        'Faire cuire.',
      ]),
    )

   
    const link = within(dialog).getByRole('link', { name: 'exemple.com/crepes' })
    expect(link).toHaveAttribute('href', 'https://www.exemple.com/crepes')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Fermer' }))
    expect(onClose).toHaveBeenCalled()
  })
})

//Tests fonctionnels

describe('Tests fonctionnels (page Recettes)', () => {
  it('charge les recettes, affiche la pagination et passe à la page suivante', async () => {
    const fetchMock = mockApi((url) => {
      if (url.pathname !== '/api/recipes/') return undefined
      return {
        body:
          url.searchParams.get('offset') === '0'
            ? { total: 30, limit: 24, offset: 0, recipes: [makeRecipe(1), makeRecipe(2)] }
            : { total: 30, limit: 24, offset: 24, recipes: [makeRecipe(25)] },
      }
    })

    render(<Recipes />)

    expect(screen.getByText('Chargement…')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Recette 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Recette 2' })).toBeInTheDocument()
    expect(screen.getByText('Page 1 sur 2')).toBeInTheDocument()

    const firstUrl = new URL(fetchMock.mock.calls[0][0], 'http://localhost')
    expect(firstUrl.searchParams.get('limit')).toBe('24')
    expect(firstUrl.searchParams.get('offset')).toBe('0')

    // Page précédente désactivée sur la première page
    expect(screen.getByRole('button', { name: 'Page précédente' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Page suivante' }))

    expect(await screen.findByRole('button', { name: 'Recette 25' })).toBeInTheDocument()
    expect(screen.getByText('Page 2 sur 2')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Recette 1' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Page suivante' })).toBeDisabled()

    const lastUrl = new URL(fetchMock.mock.calls.at(-1)[0], 'http://localhost')
    expect(lastUrl.searchParams.get('offset')).toBe('24')
  })

  it('lance une recherche avec le paramètre q et affiche un message si aucun résultat', async () => {
    const fetchMock = mockApi((url) => {
      if (url.pathname !== '/api/recipes/') return undefined
      return {
        body: url.searchParams.get('q')
          ? { total: 0, limit: 24, offset: 0, recipes: [] }
          : { total: 1, limit: 24, offset: 0, recipes: [makeRecipe(1)] },
      }
    })

    render(<Recipes />)
    await screen.findByRole('button', { name: 'Recette 1' })

    await userEvent.type(screen.getByRole('searchbox', { name: 'Rechercher une recette' }), '  xyz  ')
    await userEvent.click(screen.getByRole('button', { name: 'Rechercher' }))

    expect(await screen.findByText('Aucun résultat pour « xyz ».')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Recette 1' })).not.toBeInTheDocument()

    // Le terme est nettoyé (trim) et la pagination repart à 0
    const lastUrl = new URL(fetchMock.mock.calls.at(-1)[0], 'http://localhost')
    expect(lastUrl.searchParams.get('q')).toBe('xyz')
    expect(lastUrl.searchParams.get('offset')).toBe('0')
  })

  it("sélectionne les restrictions de l'utilisateur connecté via « Mes restrictions », puis les réinitialise", async () => {
    localStorage.setItem('token', 'abc123')
    const fetchMock = mockApi((url) => {
      switch (url.pathname) {
        case '/api/recipes/':
          return { body: { total: 1, limit: 24, offset: 0, recipes: [makeRecipe(1)] } }
        case '/api/auth/moi':
          return { body: { id: 42 } }
        case '/api/restrictions/42/restrictions':
          return { body: { restrictions: ['gluten', 'lactose'] } }
        default:
          return undefined
      }
    })

    render(<Recipes />)
    await screen.findByRole('button', { name: 'Recette 1' })

    const gluten = screen.getByRole('button', { name: 'gluten' })
    const lactose = screen.getByRole('button', { name: 'lactose' })
    expect(gluten).toHaveAttribute('aria-pressed', 'false')
    expect(lactose).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(screen.getByRole('button', { name: 'Mes restrictions' }))

    await waitFor(() => expect(gluten).toHaveAttribute('aria-pressed', 'true'))
    expect(lactose).toHaveAttribute('aria-pressed', 'true')
    const summary = screen.getByText('Exclure ce qui contient').closest('summary')
    expect(within(summary).getByText('2')).toBeInTheDocument()

    const [, meOptions] = callsTo(fetchMock, '/api/auth/moi')[0]
    expect(meOptions.headers).toEqual({ Authorization: 'Bearer abc123' })
    const [, restrictionsOptions] = callsTo(fetchMock, '/api/restrictions/42/restrictions')[0]
    expect(restrictionsOptions.headers).toEqual({ Authorization: 'Bearer abc123' })

    await userEvent.click(screen.getByRole('button', { name: 'Réinitialiser' }))
    expect(gluten).toHaveAttribute('aria-pressed', 'false')
    expect(lactose).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('button', { name: 'Réinitialiser' })).not.toBeInTheDocument()
    expect(within(summary).queryByText('2')).not.toBeInTheDocument()
  })
})