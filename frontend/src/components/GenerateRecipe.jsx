import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import RecipeModal from "./RecipeModal";
import "./GenerateRecipe.css";

const PAGES = ["/recipes", "/group-recipes", "/frigo"];
const EXAMPLES = [
  "Pain aux bananes et chocolat",
  "Tacos au bœuf",
  "Gâteau simple aux fraises",
  "Soupe aux légumes d'hiver",
  "Lasagne végétarienne",
  "Poulet au citron et au thym",
  "Crêpes légères",
  "Curry de pois chiches",
];
const randomExample = () => EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)];

export default function GenerateRecipe() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const token = localStorage.getItem("token");
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [example, setExample] = useState(randomExample);
  const [recipe, setRecipe] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [premium, setPremium] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!token) return;
    fetch("/api/abonnements/moi", { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : { premium: false }))
      .then((data) => setPremium(data.premium))
      .catch(() => {});
  }, [token, pathname]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!token || !PAGES.includes(pathname)) return null;

  async function post(url, body) {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    if (res.status === 401) {
      localStorage.removeItem("token");
      navigate("/connexion");
      throw new Error("Session expirée");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail ?? "Une erreur est survenue.");
    return data.recipe;
  }

  async function run(action) {
    setLoading(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const generate = () =>
    run(async () => {
      setRecipe(await post("/api/recipes/genai", { request: prompt.trim() }));
      setOpen(false);
    });

  const add = () =>
    run(async () => {
      await post("/api/recipes/genai/add", recipe);
      window.dispatchEvent(new Event("group-recipes-changed"));
      setRecipe(null);
      setPrompt("");
      setNotice("Recette ajoutée aux favoris !");
      setTimeout(() => setNotice(""), 3000);
    });

  function cancel() {
    setRecipe(null);
    setError("");
  }

  function submit(e) {
    e.preventDefault();
    if (prompt.trim() && !loading) generate();
  }

  return (
    <div className="generate-recipe" ref={rootRef}>
      {notice && <p className="generate-notice">{notice}</p>}

      {open && !premium && (
        <div className="generate-form">
          <p>La génération de recettes est réservée aux abonnés.</p>
          <Link to="/abonnement" className="generate-subscribe">
            Voir l'abonnement
          </Link>
        </div>
      )}

      {open && premium && (
        <form className="generate-form" onSubmit={submit}>
          <label htmlFor="generate-prompt">On cuisine ?</label>
          <input
            id="generate-prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={example}
            maxLength={500}
            autoFocus
          />
          {error && <p className="generate-error">{error}</p>}
          <button type="submit" disabled={loading || !prompt.trim()}>
            {loading ? "Génération…" : "Générer"}
          </button>
        </form>
      )}

      <button
        type="button"
        className="generate-fab"
        onClick={() => {
          if (!open) setExample(randomExample());
          setOpen(!open);
        }}
        aria-label="Générer une recette avec l'IA"
        aria-expanded={open}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"
            fill="currentColor"
          />
        </svg>
      </button>

      {recipe && (
        <RecipeModal
          recipe={recipe}
          onClose={cancel}
          footer={
            <>
              <button
                type="button"
                className={`icon${loading ? " spinning" : ""}`}
                onClick={generate}
                disabled={loading}
                aria-label="Régénérer"
                title="Régénérer"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              {error && <p className="generate-error">{error}</p>}
              <button type="button" onClick={cancel} disabled={loading}>
                Annuler
              </button>
              <button type="button" className="primary" onClick={add} disabled={loading}>
                Ajouter
              </button>
            </>
          }
        />
      )}
    </div>
  );
}
