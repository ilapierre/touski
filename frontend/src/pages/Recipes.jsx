import { useEffect, useState } from 'react'
import RecipeCard from '../components/RecipeCard'
import RecipeModal from '../components/RecipeModal'
import RestrictionFilter from '../components/RestrictionFilter'
import './Recipes.css'

const PAGE_SIZE = 24

function Recipes() {
  const [recipes, setRecipes] = useState([])
  const [page, setPage] = useState(0)
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selected, setSelected] = useState(null)
  const token = localStorage.getItem('token')
  const [makeable, setMakeable] = useState(false) // seulement ce que le frigo permet de faire
  // TODO: pas encore branché au backend (les recettes n'ont pas de restrictions)
  const [excluded, setExcluded] = useState([])

  useEffect(() => {
    const controller = new AbortController()

    const params = new URLSearchParams({
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    })
    if (query) params.set('q', query)

    const url = makeable ? '/api/recipes/makeable' : `/api/recipes/?${params}`
    const headers = makeable ? { Authorization: `Bearer ${token}` } : undefined

    fetch(url, { signal: controller.signal, headers })
      .then((res) => {
        if (!res.ok) throw new Error(`Erreur ${res.status}`)
        return res.json()
      })
      .then((data) => {
        setTotal(data.total ?? data.recipes.length)
        setRecipes(data.recipes)
        setLoading(false)
      })
      .catch((err) => {
        if (err.name === 'AbortError') return
        setError(err.message)
        setLoading(false)
      })

    return () => controller.abort()
  }, [page, query, makeable, token])

  const goToPage = (next) => {
    setLoading(true)
    setError(null)
    setPage(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleSearch = (e) => {
    e.preventDefault()
    const next = input.trim()
    if (next === query) return
    setLoading(true)
    setError(null)
    setPage(0)
    setQuery(next)
  }

  const toggleMakeable = () => {
    setLoading(true)
    setError(null)
    setPage(0)
    setMakeable(!makeable)
  }

  const toggleRestriction = (key) =>
    setExcluded((current) =>
      current.includes(key) ? current.filter((k) => k !== key) : [...current, key],
    )

  const authHeaders = { Authorization: `Bearer ${token}` }
  const [groupRecipes, setGroupRecipes] = useState(new Set())

  useEffect(() => {
    if (!token) return
    const load = () =>
      fetch('/api/group-recipes/', { headers: { Authorization: `Bearer ${token}` } })
        .then((res) => (res.ok ? res.json() : []))
        .then((data) => setGroupRecipes(new Set(data.map((r) => r.id))))
        .catch(() => {})
    load()
    window.addEventListener('group-recipes-changed', load)
    return () => window.removeEventListener('group-recipes-changed', load)
  }, [token])

  const toggleGroupRecipe = async ({ id }) => {
    const isSaved = groupRecipes.has(id)
    const res = await fetch(`/api/group-recipes/${id}`, {
      method: isSaved ? 'DELETE' : 'POST',
      headers: authHeaders,
    })
    if (!res.ok) return
    setGroupRecipes((current) => {
      const next = new Set(current)
      if (isSaved) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const saveButton = (recipe) => {
    if (!token) return null
    const isSaved = groupRecipes.has(recipe.id)
    return (
      <button
        type="button"
        className={`group-recipe-btn${isSaved ? ' active' : ''}`}
        onClick={() => toggleGroupRecipe(recipe)}
        aria-pressed={isSaved}
        aria-label={isSaved ? 'Retirer des favoris' : 'Ajouter aux favoris'}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 20.5s-7-4.3-9-8.8C1.7 8.6 3.4 5.5 6.4 5.5c1.9 0 3 .9 3.6 2h4c.6-1.1 1.7-2 3.6-2 3 0 4.7 3.1 3.4 6.2-2 4.5-9 8.8-9 8.8z"
            fill={isSaved ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    )
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const pagination = (
    <nav className="pagination" aria-label="Pagination">
      <button
        type="button"
        onClick={() => goToPage(page - 1)}
        disabled={page === 0 || loading}
        aria-label="Page précédente"
      >
        ←
      </button>
      <span>
        Page {page + 1} sur {totalPages}
      </span>
      <button
        type="button"
        onClick={() => goToPage(page + 1)}
        disabled={page + 1 >= totalPages || loading}
        aria-label="Page suivante"
      >
        →
      </button>
    </nav>
  )

  return (
    <main className="recipes">
      <h2>Recettes</h2>
      {token && (
        <button
          type="button"
          className={`makeable-toggle${makeable ? ' active' : ''}`}
          onClick={toggleMakeable}
          aria-pressed={makeable}
        >
          Ce que je peux faire
        </button>
      )}
      {!makeable && (
        <form className="search" role="search" onSubmit={handleSearch}>
          <input
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Rechercher une recette…"
            aria-label="Rechercher une recette"
          />
          <button type="submit">Rechercher</button>
        </form>
      )}
      <RestrictionFilter
        excluded={excluded}
        onToggle={toggleRestriction}
        onSelect={setExcluded}
        onReset={() => setExcluded([])}
      />
      {loading && <p className="status">Chargement…</p>}
      {error && <p className="status error">Impossible de charger les recettes : {error}</p>}
      {!loading && !error && recipes.length === 0 && (
        <p className="status">
          {makeable
            ? "Aucune recette ne correspond à ce qu'il y a dans ton frigo."
            : query
              ? `Aucun résultat pour « ${query} ».`
              : 'Aucune recette pour le moment.'}
        </p>
      )}
      <ul className="recipes-grid">
        {recipes.map((r) => (
          <li key={r.id}>
            <RecipeCard recipe={r} onSelect={setSelected} />
            {saveButton(r)}
            {makeable && (
              <span className="pantry-badge">
                {r.have} / {r.total}
              </span>
            )}
          </li>
        ))}
      </ul>
      {!makeable && pagination}
      {selected && (
        <RecipeModal
          recipe={selected}
          onClose={() => setSelected(null)}
          action={saveButton(selected)}
        />
      )}
    </main>
  )
}

export default Recipes
