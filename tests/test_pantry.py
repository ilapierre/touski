from datetime import datetime, timedelta

import pytest
from google.genai.errors import APIError
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from touski.core.dependencies import get_current_user
from touski.db.database import Base, get_session_dependency
from touski.main import app
from touski.models import Food, Group, GroupFood, GroupUser, Recipe, User
from touski.models.groups_users import UserRole
from touski.routers.abonnements import require_subscriber
from touski.services.pantry_service import match_ingredients, words


def test_words_normalizes_accents_and_plurals():
    assert words("Tomatoes") == {"tomato"}
    assert words("Crème Fraîche") == {"creme", "fraiche"}
    assert words("Olives, Basil") == {"olive", "basil"}
    assert words("Glass") == {"glass"}


def foods(*names):
    return [Food(name=n) for n in names]


def test_ingredient_matches_when_all_its_words_are_in_the_food():
    pantry = foods("Extra virgin olive oil", "Basmati Rice Uncle Ben's", "Chicken breast")
    ingredients = [{"name": n} for n in ("Olive Oil", "Rice", "Chicken", "Garlic")]
    assert match_ingredients(ingredients, pantry) == [
        "Extra virgin olive oil",
        "Basmati Rice Uncle Ben's",
        "Chicken breast",
        None,
    ]


def test_partial_words_do_not_match():
    # "Chicken Legs" a besoin des deux mots; "Rice" ne doit pas valider "Licorice"
    assert match_ingredients([{"name": "Chicken Legs"}], foods("Chicken breast")) == [None]
    assert match_ingredients([{"name": "Rice"}], foods("Licorice sticks")) == [None]


def test_shortest_food_name_wins():
    pantry = foods("Tomato sauce with basil", "Tomato", "Tomatoes in juice")
    assert match_ingredients([{"name": "Tomatoes"}], pantry) == ["Tomato"]


def test_description_is_ignored():
    # Les descriptions OFF citent des ingrédients: trop de faux positifs
    pantry = [Food(name="Soup", description="Tomato soup with black pepper")]
    assert match_ingredients([{"name": "Black Pepper"}], pantry) == [None]


@pytest.fixture
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(engine)
    with Session() as db:
        me, other = User(name="Me", email="a@a", hashed_password="x"), User(name="O", email="b@b", hashed_password="x")
        mine, theirs = Group(name="Mine"), Group(name="Theirs")
        db.add_all([me, other, mine, theirs])
        db.flush()
        db.add_all([
            GroupUser(group_id=mine.id, user_id=me.id, role=UserRole.OWNER),
            GroupUser(group_id=theirs.id, user_id=other.id, role=UserRole.OWNER),
        ])
        past, future = datetime.now() - timedelta(days=1), datetime.now() + timedelta(days=1)
        for group, name, expires in [
            (mine, "Chicken breast", None),
            (mine, "Fresh basil", future),
            (mine, "Expired milk", past),
            (theirs, "Garlic", None),
        ]:
            food = Food(name=name)
            db.add(food)
            db.flush()
            db.add(GroupFood(group_id=group.id, food_id=food.id, expires_at=expires))
        db.add(Recipe(name="R", is_ai=False, source="s", ingredients=[
            {"name": "Chicken", "measure": "1"}, {"name": "Basil", "measure": "2"},
            {"name": "Milk", "measure": "1 cup"}, {"name": "Garlic", "measure": "2"},
        ]))
        db.add(Recipe(name="Simple", is_ai=False, source="s", ingredients=[{"name": "Chicken", "measure": "1"}]))
        db.add(Recipe(name="Nothing", is_ai=False, source="s", ingredients=[{"name": "Caviar", "measure": "1"}]))
        db.add(Recipe(name="Empty", is_ai=False, source="s", ingredients=None))
        db.commit()
        user_id = me.id

    app.dependency_overrides[get_session_dependency] = lambda: Session()
    app.dependency_overrides[get_current_user] = lambda: Session().get(User, user_id)
    app.dependency_overrides[require_subscriber] = lambda: Session().get(User, user_id)
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_endpoint_uses_my_fridge_only_and_ignores_expired(client):
    res = client.get("/recipes/1/pantry")
    assert res.status_code == 200
    assert res.json() == {"matches": ["Chicken breast", "Fresh basil", None, None]}


def test_endpoint_unknown_recipe_is_404(client):
    assert client.get("/recipes/99/pantry").status_code == 404


def test_makeable_ranks_by_coverage_and_skips_uncovered_recipes(client):
    recipes = client.get("/recipes/makeable").json()["recipes"]
    assert [(r["name"], r["have"], r["total"]) for r in recipes] == [("Simple", 1, 1), ("R", 2, 4)]


def test_makeable_limit(client):
    assert len(client.get("/recipes/makeable?limit=1").json()["recipes"]) == 1


def test_genai_receives_my_fridge_but_not_expired_or_foreign_foods(client, monkeypatch):
    seen = {}

    def fake(request, ingredients=None, restrictions=None, **kw):
        seen["ingredients"] = ingredients
        return Recipe(name="X", is_ai=True, source="Gemini", instructions="a", ingredients=[])

    monkeypatch.setattr("touski.routers.recipes.generate_recipe", fake)
    assert client.post("/recipes/genai", json={"request": "idées ?"}).status_code == 200
    assert sorted(seen["ingredients"]) == ["Chicken breast", "Fresh basil"]


def test_genai_preview_includes_fridge_matches_for_its_ingredients(client, monkeypatch):
    ai = Recipe(name="X", is_ai=True, source="Gemini", instructions="a", ingredients=[
        {"name": "Chicken", "quantity": 2, "unit": "pieces"}, {"name": "Caviar", "quantity": 1, "unit": ""},
    ])
    monkeypatch.setattr("touski.routers.recipes.generate_recipe", lambda *a, **kw: ai)
    recipe = client.post("/recipes/genai", json={"request": "x"}).json()["recipe"]
    assert recipe["ingredients"][0] == {"name": "Chicken", "measure": "2 pieces"}
    assert recipe["matches"] == ["Chicken breast", None]


def test_genai_reports_an_unavailable_ai_service_as_503(client, monkeypatch):
    def down(*a, **kw):
        raise APIError(503, {"error": {"message": "overloaded"}})

    monkeypatch.setattr("touski.routers.recipes.generate_recipe", down)
    assert client.post("/recipes/genai", json={"request": "x"}).status_code == 503
