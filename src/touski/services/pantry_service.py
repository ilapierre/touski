import re
import unicodedata
from datetime import datetime
from functools import lru_cache

from sqlalchemy import or_
from sqlalchemy.orm import Session

from touski.models import Food, GroupFood, GroupUser


@lru_cache(maxsize=10_000)
def words(text: str) -> frozenset[str]:
    """Mots d'un texte en minuscules, sans accents ni pluriel simple (tomatoes -> tomato)."""
    text = unicodedata.normalize("NFKD", text.lower()).encode("ascii", "ignore").decode()
    result = set()
    for w in re.findall(r"[a-z]{2,}", text):
        if w.endswith("oes"):
            w = w[:-2]
        elif w.endswith("s") and not w.endswith("ss"):
            w = w[:-1]
        result.add(w)
    return frozenset(result)


def fridge_foods(session: Session, user_id: int) -> list[Food]:
    """Aliments non périmés des frigos (groupes) de l'utilisateur."""
    return (
        session.query(Food)
        .join(GroupFood, GroupFood.food_id == Food.id)
        .join(GroupUser, GroupUser.group_id == GroupFood.group_id)
        .filter(
            GroupUser.user_id == user_id,
            or_(GroupFood.expires_at.is_(None), GroupFood.expires_at > datetime.now()),
        )
        .distinct()
        .all()
    )


def match_ingredients(ingredients: list[dict], foods: list[Food]) -> list[str | None]:
    """Pour chaque ingrédient, le nom de l'aliment du frigo qui le couvre, sinon None.

    Un aliment couvre un ingrédient si tous les mots de l'ingrédient apparaissent
    dans son nom. S'il y en a plusieurs, on garde le nom le plus court.
    """
    indexed = [(f.name, words(f.name)) for f in foods]
    matches = []
    for ingredient in ingredients:
        needed = words(ingredient["name"])
        hits = [name for name, have in indexed if needed and needed <= have]
        matches.append(min(hits, key=len) if hits else None)
    return matches
