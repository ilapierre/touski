import sys
from pathlib import Path
from dotenv import find_dotenv, load_dotenv, get_key

# Valider l'existence du fichier .env
env_file = find_dotenv()
load_dotenv(env_file)

if not env_file:
    # TODO: Remplacer par un Logger
    print(
        "[ERREUR] Fichier .env manquant! Veuillez le créer à la racine du répertoire et réessayer."
    )
    sys.exit(1)

# Variables d'environnement
ENVIRONMENT = get_key(env_file, "ENVIRONMENT")
DATABASE_URL = get_key(env_file, "DATABASE_URL")
SECRET_KEY = get_key(env_file, "SECRET_KEY")

GEMINI_API_KEY = get_key(env_file, "GEMINI_API_KEY")
GEMINI_MODEL = get_key(env_file, "GEMINI_MODEL")

if [var for var in [ENVIRONMENT, DATABASE_URL, SECRET_KEY, GEMINI_API_KEY, GEMINI_MODEL] if var is None]:
    # TODO: Remplacer par un Logger
    print("[ERREUR] Variable(s) d'environnement manquantes")
    sys.exit(1)

# Création du répertoire static
static_dir = Path("static/")
if not static_dir.exists():
    Path(static_dir / "images").mkdir(parents=True)
    Path(static_dir / "uploads").mkdir(parents=True)
    Path(static_dir / "media").mkdir(parents=True)

    print("Répertoire 'static/' créé (stockage de média)")

    sys.exit(1)
