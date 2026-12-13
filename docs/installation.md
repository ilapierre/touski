---
title: Installation
nav_order: 2
---

# Installation

## Prérequis

- [uv](https://docs.astral.sh/uv/) (backend, gestion des paquets Python)
- [Node.js](https://nodejs.org/en/download) et npm (frontend)

## Backend
### Local
1. À la racine du projet, créer le fichier `.env` à partir du modèle :
```bash
cp .env.template .env
```

2. Remplir les variables du `.env` :

| Variable | Description |
|---|---|
| `ENVIRONMENT` | Nom de l'environnement (`prod`, `dev` ou `test`) |
| `DATABASE_URL` | URL de connexion à la base de données |
| `SECRET_KEY` | Clé secrète |
| `GEMINI_API_KEY` | Clé de l'API Gemini (génération de recettes) |
| `GEMINI_MODEL` | Modèle Gemini utilisé (ex. `gemini-2.5-flash`) |

Touski utilise MySQL pour la production ou SQLite pour le développement. La variable d'environnement `ENVIRONMENT` dicte le dialecte de BD utilisé.
```bash
# MySQL
DATABASE_URL="mysql+pymysql://<user>:<password>@<host>:<port>/<db>"

# SQLite
DATABASE_URL="sqlite:///touski.db"
```

3. Installer les dépendances et créer les tables:
```bash
uv sync
```

4. Créer les tables:
```bash
make migrate
```

5. Ajouter des aliments (optionnel). Alternative simple au [scraper]({{ site.baseurl }}{% link scraper.md %}), sans fichier à télécharger: le script récupère les images et les macros sur Open Food Facts.
```bash
uv run python scripts/seed_foods.py                # liste d'aliments courants
uv run python scripts/seed_foods.py butter eggs    # aliments au choix (en anglais)
uv run python scripts/seed_foods.py --group 1      # les ajoute aussi au frigo du groupe 1
```

6. Lancer le backend:
```bash
make run-app
```

> [!NOTE]  
> Pour lancer l'application en mode développement:
> `make run-dev`

### Docker
TODO

## Frontend
Installer et démarrer l'application web:
```bash
make run-frontend
```

## Commandes
Les commandes disponibles sont définies dans le `Makefile` à la racine du projet. Elles sont exécutables à partir du préfixe `make` (ex: `make run`)
