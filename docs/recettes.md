---
title: Recettes
nav_order: 5
---

# Recettes

Les recettes viennent de TheMealDB ou de Gemini (`is_ai`). Leurs ingrédients sont du JSON dans `recipes.ingredients` : `[{"name": "Olive Oil", "measure": "1 tbs"}]`.

Les recettes sont **en anglais seulement** (TheMealDB est en anglais et Gemini répond toujours en anglais). L'interface reste en français. Une traduction se ferait à l'affichage.

## Favoris

Une recette favorite est une ligne de `groups_recipes` dans un groupe de l'utilisateur.

| Route | Rôle |
|---|---|
| `GET /group-recipes/` | Favoris des groupes de l'utilisateur |
| `POST /group-recipes/{id}` | Ajoute au premier groupe de l'utilisateur (403 sans groupe) |
| `DELETE /group-recipes/{id}` | Retire de tous ses groupes |

## Frigo

Rien ne relie un ingrédient (`Chicken`) à un aliment (`Organic Chicken Drumsticks`) en base : `services/pantry_service.py` les rapproche à la lecture. Un aliment non périmé du frigo couvre un ingrédient si tous les mots de l'ingrédient sont dans son nom (sans accents ni pluriels simples). Les quantités ne sont pas comparées.

| Route | Rôle |
|---|---|
| `GET /recipes/{id}/pantry` | Pour chaque ingrédient, l'aliment qui le couvre ou `null` |
| `GET /recipes/makeable` | Recettes classées par part d'ingrédients couverts (`have` / `total`) |

## Génération IA

Réservée aux abonnés (403 sinon). Gemini reçoit les restrictions de l'utilisateur et son frigo (50 aliments au maximum).

| Route | Rôle |
|---|---|
| `POST /recipes/genai` | Génère un aperçu, sans l'enregistrer, avec `matches` (rapprochement avec le frigo). 422 si la demande est hors sujet |
| `POST /recipes/genai/add` | Enregistre la recette et l'ajoute aux favoris |
