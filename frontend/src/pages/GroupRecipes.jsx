import { useState, useEffect } from "react";
import RecipeCard from "../components/RecipeCard";
import RecipeModal from "../components/RecipeModal";
import "./GroupRecipes.css";

export default function GroupRecipes() {
  const [recipes, setRecipes] = useState([]);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");

  const headers = {
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  };

  useEffect(() => {
    async function loadGroupRecipes() {
      const res = await fetch("/api/group-recipes/", { headers });
      if (res.ok) setRecipes(await res.json());
    }
    loadGroupRecipes();
    window.addEventListener("group-recipes-changed", loadGroupRecipes);
    return () => window.removeEventListener("group-recipes-changed", loadGroupRecipes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function remove(recipe) {
    if (!window.confirm(`Retirer « ${recipe.name} » des favoris ?`)) return;

    const res = await fetch(`/api/group-recipes/${recipe.id}`, {
      method: "DELETE",
      headers,
    });
    if (res.ok) {
      setRecipes((prev) => prev.filter((r) => r.id !== recipe.id));
    }
  }

  const filteredRecipes = recipes.filter((r) =>
    r.name?.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <main className="group-recipes">
      <div className="group-recipes-header">
        <h1>Mes recettes favorites</h1>
        <input
          type="search"
          placeholder="Rechercher une recette..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {filteredRecipes.length === 0 ? (
        <p className="group-recipes-empty">
          {recipes.length === 0
            ? "Aucune recette favorite pour l'instant !"
            : "Aucune recette trouvée."}
        </p>
      ) : (
        <div className="group-recipes-grid">
          {filteredRecipes.map((recipe) => (
            <div key={recipe.id} className="group-recipes-item">
              <RecipeCard recipe={recipe} onSelect={setSelected} />

              <div className="group-recipes-actions">
                <button
                  type="button"
                  className="group-recipes-remove"
                  onClick={() => remove(recipe)}
                >
                  Retirer
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <RecipeModal recipe={selected} onClose={() => setSelected(null)} />
      )}
    </main>
  );
}
