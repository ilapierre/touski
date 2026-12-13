"""Ajoute des aliments courants (images et macros d'Open Food Facts) dans la BD.

Lancer depuis la racine du projet:
    uv run python scripts/seed_foods.py                  # liste par défaut
    uv run python scripts/seed_foods.py butter eggs      # aliments choisis
    uv run python scripts/seed_foods.py --group 1        # ajoute aussi au frigo du groupe 1
"""

import argparse

import requests
from sqlalchemy import select

from touski.db.database import get_session
from touski.models import Food, GroupFood
from touski.scripts.scraper import extract_image_url, extract_restrictions, normalize_off_details
from touski.services.pantry_service import words
from touski.services.static_service import store_image_from_url

DEFAULT = (
    "butter, eggs, milk, flour, sugar, salt, olive oil, garlic, onion, tomatoes, potatoes, carrots, "
    "chicken breast, minced beef, bacon, spaghetti, rice, cheddar, parmesan, mozzarella, cream cheese, "
    "yogurt, lemon, apples, banana, honey, soy sauce, mushrooms, broccoli, avocado, salmon, bread"
)
FIELDS = "code,product_name,images,nutriments,brands,quantity,serving_size,nutriscore_grade,origins_tags,allergens_tags"


def find_product(name: str) -> dict | None:
    """Produit OFF le plus court dont le nom contient tous les mots, avec image et calories."""
    res = requests.get(
        "https://search.openfoodfacts.org/search",
        params={"q": name, "page_size": 40, "fields": FIELDS},
        headers={"User-Agent": "touski-school-project"},
        timeout=30,
    )
    res.raise_for_status()
    hits = [
        h
        for h in res.json()["hits"]
        if h.get("product_name")
        and words(name) <= words(h["product_name"])
        and h.get("nutriments", {}).get("energy-kcal_100g") is not None
        and extract_image_url(h)
    ]
    return min(hits, key=lambda h: len(h["product_name"])) if hits else None


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("names", nargs="*", help="Noms des aliments (anglais)")
    parser.add_argument("--group", type=int, help="ID du groupe dont le frigo reçoit les aliments")
    args = parser.parse_args()
    names = args.names or [n.strip() for n in DEFAULT.split(",")]

    with get_session() as session:
        for name in names:
            name = name.capitalize()
            food = session.scalar(select(Food).where(Food.name == name))
            if not food:
                hit = find_product(name)
                if not hit:
                    print(f"Introuvable: {name}")
                    continue
                n = hit["nutriments"]
                food = Food(
                    name=name,
                    per="100g",
                    kcal=n.get("energy-kcal_100g"),
                    fat=n.get("fat_100g"),
                    proteins=n.get("proteins_100g"),
                    carbohydrates=n.get("carbohydrates_100g"),
                    values=n,
                    image_url=store_image_from_url(extract_image_url(hit), "foods"),
                    restrictions=extract_restrictions(hit),
                    **normalize_off_details(hit),
                )
                # Le même produit ne peut pas être utilisé par deux aliments (off_id unique)
                if session.scalar(select(Food.id).where(Food.off_id == hit["code"])):
                    food.off_id = food.source = None
                else:
                    food.off_id = hit["code"]
                session.add(food)
                session.flush()
                print(f"Ajouté: {name}")
            if args.group and not session.scalar(
                select(GroupFood.id).where(GroupFood.group_id == args.group, GroupFood.food_id == food.id)
            ):
                session.add(GroupFood(group_id=args.group, food_id=food.id))
            session.commit()


if __name__ == "__main__":
    main()
