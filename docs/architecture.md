---
title: Architecture
nav_order: 3
---

# Architecture

## Vue d'ensemble

Le projet est divisé en deux parties :

- **Backend** (Python) dans `src/touski/`, avec FastAPI et SQLAlchemy.
- **Frontend** (React + Vite) dans `frontend/touski/`.

## Backend

```
src/touski/
├── main.py
├── core/
│   └── config.py
├── db/
│   ├── database.py
│   └── utils.py
└── models/
```

- **`core/config.py`**: Charge le fichier d'environnement `.env` et expose ses variables. Le programme s'arrête si le fichier ou une variable est
  manquant.
- **`db/database.py`**: Définit modèle de base `Base`, dont héritent tous les modèles. Gère également les sessions et les connexions à la BD.
- **`models/`**: Contient les tables. Tous les modèles doivent être importés dans `models/__init__.py` afin de faciliter l'import.
- **`routers/`**: Un fichier par ressource (voir [Routes](#routes)).
- **`services/`**: Logique métier et accès aux ressources externes (voir [Services](#services)).
- **`scripts/`**: Commandes exécutables en dehors du serveur, comme le [scraper]({{ site.baseurl }}{% link scraper.md %}).

### Routes

| Préfixe | Fichier | Contenu |
|---|---|---|
| `/auth` | `routers/auth.py` | Inscription, connexion, déconnexion, utilisateur courant |
| `/users` | `routers/users.py` | Gestion des utilisateurs, de leur profil, de leurs groupes |
| `/foods` | `routers/foods.py` | CRUD des aliments |
| `/restrictions` | `routers/restrictions.py` | Liste des 14 restrictions (allergènes) et restrictions d'un utilisateur |
| `/recipes` | `routers/recipes.py` | CRUD des recettes, recettes réalisables, génération IA (voir [Recettes]({{ site.baseurl }}{% link recettes.md %})) |
| `/group-recipes` | `routers/group_recipes.py` | Recettes favorites (table `groups_recipes`) |
| `/frigo` | `routers/frigo.py` | Aliments du frigo d'un utilisateur |
| `/groupes` | `routers/groupes.py` | CRUD des groupes et gestion de leurs membres |
| `/abonnements` | `routers/abonnements.py` | Abonnements utilisateurs |

### Services

| Fichier | Contenu |
|---|---|
| `ai_service.py` | Génération de recettes avec Gemini |
| `pantry_service.py` | Rapprochement des ingrédients d'une recette avec le frigo |
| `recipe_service.py` | Import des recettes TheMealDB |
| `restriction_service.py` | Restrictions des utilisateurs et des groupes |
| `static_service.py` | Stockage des images dans `static/` |

La liste complète des routes est disponible via l'adresse `/docs` (Swagger) lorsque le backend est démarré, par exemple `http://127.0.0.1:8080/docs`.

## Base de données

Le schéma est géré avec Alembic (voir [migrations.md](migrations.md)). Le schéma des tables est décrit dans [database.md](database.md).

## Frontend

```
frontend/src/
├── main.jsx
├── App.jsx
├── components/
└── pages/
```

- **`App.jsx`**: Déclare les routes de l'application (React Router). La route `/profil` est protégée : sans jeton dans le `localStorage`, l'utilisateur est redirigé vers `/connexion`.
- **`pages/`**: Une page par route (`Landing`, `Foods`, `Recipes`, `Frigo`, `GroupRecipes`, `Connexion`, `Inscription`, `Profil`, `groupes`, `Abonnement`).
- **`components/`**: Composants réutilisables (`TopBar`, `FoodCard`, `FoodModal`, `RecipeCard`, `RecipeModal`, `GenerateRecipe`).

En développement, Vite redirige les appels vers le backend (`frontend/vite.config.js`) :

| Préfixe côté frontend | Destination |
|---|---|
| `/api/*` | `http://127.0.0.1:8080/*` (le préfixe `/api` est retiré) |
| `/static/*` | `http://127.0.0.1:8080/static/*` |

Le backend doit donc tourner sur le port 8080 pour que le frontend fonctionne.
