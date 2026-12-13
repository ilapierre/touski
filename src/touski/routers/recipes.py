from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from google.genai.errors import APIError
from pydantic import BaseModel, Field

from touski.core.dependencies import get_current_user
from touski.db.database import get_session_dependency
from touski.models import GroupeRecipe, GroupUser, Recipe
from touski.restrictions import LABELS
from touski.routers.abonnements import require_subscriber
from touski.services.ai_service import (
    OffTopicError,
    RecipeGenerationError,
    generate_recipe,
)
from touski.services.pantry_service import fridge_foods, match_ingredients
from touski.services.recipe_service import fetch_mealdb_recipes
from touski.services.restriction_service import user_restrictions
from touski.services.static_service import store_untrusted_image_from_url, with_image_url

router = APIRouter(prefix="/recipes", tags=["recipes"])

# Nombre max d'aliments du frigo envoyés à l'IA
MAX_FRIDGE_ITEMS = 50

Limit = Annotated[int, Query(ge=1, le=100, description="Nombre max de recettes")]
Offset = Annotated[int, Query(ge=0, description="Nombre de recettes à sauter")]


# GET les recettes (paginées), avec le total pour calculer le nombre de pages
@router.get("/")
def list_recipes(
    request: Request,
    q: Annotated[str | None, Query(description="Recherche par nom")] = None,
    limit: Limit = 50,
    offset: Offset = 0,
    session=Depends(get_session_dependency),
):
    query = session.query(Recipe)
    if q:
        # Importe d'abord les recettes correspondantes depuis MealDB
        fetch_mealdb_recipes(q)
        query = query.filter(Recipe.name.like(f"%{q}%"))
    total = query.count()
    recipes = query.order_by(Recipe.id).limit(limit).offset(offset).all()

    base_url = str(request.base_url)

    return {
        "limit": limit,
        "offset": offset,
        "total": total,
        "recipes": [with_image_url(r, base_url) for r in recipes],
    }


# GET Les recettes qu'on peut faire avec le frigo, les mieux couvertes d'abord
@router.get("/makeable")
def makeable_recipes(
    request: Request,
    limit: Limit = 24,
    session=Depends(get_session_dependency),
    user=Depends(get_current_user),
):
    foods = fridge_foods(session, user.id)
    scored = []
    for recipe in session.query(Recipe):
        if not recipe.ingredients:
            continue
        matches = match_ingredients(recipe.ingredients, foods)
        have = sum(m is not None for m in matches)
        if have:
            scored.append((have / len(matches), have, len(matches), recipe))

    scored.sort(key=lambda s: (-s[0], -s[1]))
    base_url = str(request.base_url)
    return {
        "recipes": [
            {**with_image_url(r, base_url), "have": have, "total": total}
            for _, have, total, r in scored[:limit]
        ]
    }


# GET Recette par ID
@router.get("/{recipe_id}")
def get_recipe(
    recipe_id: int, request: Request, session=Depends(get_session_dependency)
):
    if recipe := session.get(Recipe, recipe_id):
        return {"recipe": with_image_url(recipe, str(request.base_url))}

    raise HTTPException(404, detail="Recipe not found")


# GET Pour chaque ingrédient, l'aliment du frigo de l'utilisateur qui le couvre (ou null)
@router.get("/{recipe_id}/pantry")
def recipe_pantry(
    recipe_id: int,
    session=Depends(get_session_dependency),
    user=Depends(get_current_user),
):
    recipe = session.get(Recipe, recipe_id)
    if not recipe:
        raise HTTPException(404, detail="Recipe not found")

    foods = fridge_foods(session, user.id)
    return {"matches": match_ingredients(recipe.ingredients or [], foods)}


# TODO: ------ Les endpoints suivants nécessitent l'authentification ------


# POST Créer une recette
@router.post("/", status_code=201)
def create_recipe():
    return {"message": "Recette créée avec succès"}


# PUT Modifier une recette
@router.put("/{recipe_id}")
def update_recipe(recipe_id: int):
    return {"message": f"Recette {recipe_id} mise à jour avec succès"}


# DELETE Supprimer une recette
@router.delete("/{recipe_id}")
def delete_recipe(recipe_id: int):
    return {"message": f"Recette {recipe_id} supprimée avec succès"}


class GenAIRequest(BaseModel):
    request: str = Field(min_length=1, max_length=500)


class GenAIIngredient(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    measure: str | None = Field(default=None, max_length=255)


class GenAIRecipe(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    image_url: str | None = None
    instructions: str
    ingredients: list[GenAIIngredient]


# POST Génère une recette par l'IA sans l'enregistrer (abonnés seulement)
@router.post("/genai")
def generate_recipe_ai(
    body: GenAIRequest,
    session=Depends(get_session_dependency),
    user=Depends(require_subscriber),
):
    restrictions = [LABELS[r]["en"] for r in user_restrictions(session, user.id)]
    foods = fridge_foods(session, user.id)
    fridge = [f.name[:60] for f in foods[:MAX_FRIDGE_ITEMS]]
    try:
        recipe = generate_recipe(body.request, ingredients=fridge, restrictions=restrictions)
    except OffTopicError:
        raise HTTPException(422, "Je ne peux répondre qu'aux questions de cuisine.")
    except RecipeGenerationError:
        raise HTTPException(502, "L'IA n'a pas retourné de recette valide.")
    except APIError:
        raise HTTPException(503, "Le service d'IA est indisponible. Veuillez réessayer.")

    ingredients = [
        {
            "name": i["name"],
            "measure": " ".join(str(v) for v in (i.get("quantity"), i.get("unit")) if v),
        }
        for i in recipe.ingredients
    ]
    return {
        "recipe": {
            "name": recipe.name,
            "is_ai": True,
            "source": recipe.source,
            "image_url": recipe.image_url,
            "instructions": recipe.instructions,
            "ingredients": ingredients,
            # Pas d'id avant l'ajout: le rapprochement avec le frigo est fait ici
            "matches": match_ingredients(ingredients, foods),
        }
    }


# POST Enregistre une recette générée par l'IA et la met en favori
@router.post("/genai/add", status_code=201)
def add_recipe_ai(
    body: GenAIRecipe,
    request: Request,
    session=Depends(get_session_dependency),
    user=Depends(require_subscriber),
):
    # L'abonnement est lié au premier groupe: un abonné a forcément un groupe
    membership = session.query(GroupUser).filter_by(user_id=user.id).first()

    image = None
    if body.image_url:
        try:
            image = store_untrusted_image_from_url(body.image_url, "ai")
        except Exception:
            pass  # la recette est ajoutée sans image

    recipe = Recipe(
        name=body.name,
        is_ai=True,
        source="Gemini",
        image_url=image,
        instructions=body.instructions,
        ingredients=[i.model_dump() for i in body.ingredients],
    )
    session.add(recipe)
    session.flush()
    session.add(GroupeRecipe(group_id=membership.group_id, recipe_id=recipe.id))
    session.commit()
    session.refresh(recipe)
    return {"recipe": with_image_url(recipe, str(request.base_url))}


# POST Ajouter un ingrédient (quantité + unité)
@router.post("/{recipe_id}/foods", status_code=201)
def add_ingredient(recipe_id: int):
    return {"message": f"Ingrédient ajouté à la recette {recipe_id}"}


# PUT Modifier un ingrédient (quantité, unité)
@router.put("/{recipe_id}/foods/{food_id}")
def update_ingredient(recipe_id: int, food_id: int):
    return {"message": f"Ingrédient {food_id} de la recette {recipe_id} mis à jour"}


# DELETE Retirer un ingrédient
@router.delete("/{recipe_id}/foods/{food_id}")
def remove_ingredient(recipe_id: int, food_id: int):
    return {"message": f"Ingrédient {food_id} retiré de la recette {recipe_id}"}
