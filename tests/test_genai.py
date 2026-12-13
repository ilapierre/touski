import json
from datetime import datetime, timedelta
from types import SimpleNamespace

import pytest

from touski.models import Recipe, Subscription, UserRestriction
from touski.models.subscriptions import SubscriptionStatus
from touski.services import ai_service
from touski.services.ai_service import OffTopicError, RecipeGenerationError

BODY = {"name": "Soup", "image_url": "http://x/y.jpg", "instructions": "Cook.", "ingredients": [{"name": "Leek", "measure": "1"}]}
AI_RECIPE = {"name": "Soup", "image_url": "u", "instructions": ["Chop.", "Cook."], "ingredients": [{"name": "Leek", "quantity": 1, "unit": ""}]}


def subscribe(env, days=30, status=SubscriptionStatus.ACTIVE):
    with env.Session() as db:
        db.add(Subscription(group_id=env.mine, status=status, ends_at=datetime.now() + timedelta(days=days)))
        db.commit()


@pytest.fixture
def ai(monkeypatch):
    """Fausse génération: `ai.calls` garde les arguments reçus; `ai.error` force une erreur."""
    state = SimpleNamespace(calls=[], error=None)

    def fake(request, **kwargs):
        state.calls.append(kwargs)
        if state.error:
            raise state.error
        return Recipe(name="Soup", is_ai=True, source="Gemini", instructions="Cook.", ingredients=[])

    monkeypatch.setattr("touski.routers.recipes.generate_recipe", fake)
    return state


# ------ Abonnement ------ #
@pytest.mark.parametrize("sub", [None, dict(days=-1), dict(status=SubscriptionStatus.CANCELLED)])
def test_genai_requires_an_active_subscription(env, ai, sub):
    if sub:
        subscribe(env, **sub)
    assert env.client.post("/recipes/genai", json={"request": "x"}).status_code == 403
    assert env.client.post("/recipes/genai/add", json=BODY).status_code == 403
    assert ai.calls == []


# ------ Génération ------ #
def test_genai_sends_my_restrictions_to_the_model(env, ai):
    subscribe(env)
    with env.Session() as db:
        db.add(UserRestriction(user_id=env.me, restriction="peanuts"))
        db.commit()
    assert env.client.post("/recipes/genai", json={"request": "x"}).status_code == 200
    assert ai.calls[0]["restrictions"] == ["Peanuts"]


@pytest.mark.parametrize("error, status", [(OffTopicError("off_topic"), 422), (RecipeGenerationError(), 502)])
def test_genai_maps_model_errors(env, ai, error, status):
    subscribe(env)
    ai.error = error
    assert env.client.post("/recipes/genai", json={"request": "x"}).status_code == status


# ------ Ajout ------ #
def test_add_saves_the_recipe_and_favorites_it(env, monkeypatch):
    subscribe(env)
    monkeypatch.setattr("touski.routers.recipes.store_untrusted_image_from_url", lambda url, folder: "ai/x.jpg")
    assert env.client.post("/recipes/genai/add", json=BODY).status_code == 201

    with env.Session() as db:
        recipe = db.query(Recipe).one()
        assert (recipe.is_ai, recipe.image_url) == (True, "ai/x.jpg")
    assert [r["name"] for r in env.client.get("/group-recipes/").json()] == ["Soup"]


def test_add_without_image_still_works_when_the_download_fails(env, monkeypatch):
    subscribe(env)

    def fail(url, folder):
        raise OSError

    monkeypatch.setattr("touski.routers.recipes.store_untrusted_image_from_url", fail)
    assert env.client.post("/recipes/genai/add", json=BODY).status_code == 201
    with env.Session() as db:
        assert db.query(Recipe).one().image_url is None


# ------ ai_service ------ #
def fake_client(monkeypatch, *texts):
    calls = []

    def generate_content(**kwargs):
        calls.append(kwargs)
        return SimpleNamespace(text=texts[len(calls) - 1])

    monkeypatch.setattr(ai_service, "_client", SimpleNamespace(models=SimpleNamespace(generate_content=generate_content)))
    return calls


def test_generate_recipe_parses_the_model_json(monkeypatch):
    fake_client(monkeypatch, json.dumps(AI_RECIPE))
    recipe = ai_service.generate_recipe("soup")
    assert (recipe.name, recipe.is_ai, recipe.instructions) == ("Soup", True, "Chop.\nCook.")


def test_generate_recipe_retries_once_on_invalid_json(monkeypatch):
    calls = fake_client(monkeypatch, "not json", json.dumps(AI_RECIPE))
    assert ai_service.generate_recipe("soup").name == "Soup"
    assert len(calls) == 2


def test_generate_recipe_does_not_retry_off_topic(monkeypatch):
    calls = fake_client(monkeypatch, '{"error": "off_topic"}', json.dumps(AI_RECIPE))
    with pytest.raises(OffTopicError):
        ai_service.generate_recipe("weather")
    assert len(calls) == 1
