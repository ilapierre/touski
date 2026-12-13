import { useEffect, useRef, useState } from 'react'
import './RecipeModal.css'

// Les instructions sont un texte brut : une étape par ligne non vide
const toParagraphs = (text) =>
  (text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

function RecipeModal({ recipe, onClose, action, footer }) {
  const dialogRef = useRef(null)
  // Liés à la recette affichée: la modale reste ouverte quand on régénère une recette IA
  const [failedImage, setFailedImage] = useState(null)
  const failed = failedImage === recipe.image_url
  const ingredients = recipe.ingredients ?? []
  const token = localStorage.getItem('token')
  const [fetched, setFetched] = useState({ id: null, matches: [] })
  // aliment du frigo par ingrédient, ou null
  const matches = recipe.matches ?? (fetched.id === recipe.id ? fetched.matches : [])
  const owned = matches.filter(Boolean).length
  const paragraphs = toParagraphs(recipe.instructions)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  useEffect(() => {
    if (!token || !recipe.id || recipe.matches) return
    fetch(`/api/recipes/${recipe.id}/pantry`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : { matches: [] }))
      .then((data) => setFetched({ id: recipe.id, matches: data.matches ?? [] }))
      .catch(() => {})
  }, [recipe.id, recipe.matches, token])

  // Clic sur l'arrière-plan (le <dialog> lui-même) = fermeture
  const handleBackdropClick = (e) => {
    if (e.target === dialogRef.current) onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      className="recipe-modal"
      aria-labelledby="recipe-modal-title"
      onClose={onClose}
      onClick={handleBackdropClick}
    >
      <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer">
        ×
      </button>

      <div className="modal-image">
        {recipe.image_url && !failed ? (
          <img src={recipe.image_url} alt={recipe.name} onError={() => setFailedImage(recipe.image_url)} />
        ) : (
          <span aria-hidden="true">{recipe.name?.charAt(0).toUpperCase()}</span>
        )}
      </div>

      <div className="modal-body">
        <div className="modal-header">
          <h2 id="recipe-modal-title">{recipe.name}</h2>
          {recipe.is_ai && <span className="ai-badge">IA</span>}
          {action}
        </div>

        <dl className="modal-details">
          <div>
            <dt>Source</dt>
            <dd>
              {/^https?:\/\//.test(recipe.source) ? (
                <a href={recipe.source} target="_blank" rel="noreferrer" className="external-link">
                  {recipe.source.replace(/^https?:\/\/(www\.)?/, '')}
                  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                    <path
                      d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </a>
              ) : (
                recipe.source || '—'
              )}
            </dd>
          </div>
          <div>
            <dt>Origine</dt>
            <dd>{recipe.is_ai ? 'Générée par IA' : 'Recette importée'}</dd>
          </div>
        </dl>

        {ingredients.length > 0 && (
          <section className="modal-section">
            <h3>Ingrédients</h3>
            {matches.length > 0 && (
              <p className="pantry-summary">
                {owned} / {ingredients.length} dans ton frigo
              </p>
            )}
            <ul className="modal-ingredients">
              {ingredients.map((ing, i) => (
                <li
                  key={i}
                  className={matches.length ? (matches[i] ? 'have' : 'missing') : undefined}
                  title={matches[i] ? `Dans ton frigo : ${matches[i]}` : undefined}
                >
                  <span>{ing.name}</span>
                  {ing.measure && <span className="measure">{ing.measure}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {paragraphs.length > 0 && (
          <section className="modal-section">
            <h3>Instructions</h3>
            <ul className="modal-instructions">
              {paragraphs.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </section>
        )}

      </div>
      {footer && <div className="modal-footer">{footer}</div>}
    </dialog>
  )
}

export default RecipeModal
