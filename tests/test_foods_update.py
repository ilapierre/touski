import pytest

from touski.models import Food, User

BODY = {"name": "Nouveau", "calories": 100, "fat": 1, "proteines": 2, "carbohydrates": 3}


@pytest.fixture
def food(env):
    with env.Session() as db:
        f = Food(name="Ancien", kcal=1, fat=1, proteins=1, carbohydrates=1)
        db.add(f)
        db.commit()
        return f.id


def make_admin(env):
    with env.Session() as db:
        db.get(User, env.me).is_admin = True
        db.commit()


def test_update_food_requires_admin(env, food):
    assert env.client.put(f"/foods/{food}", json=BODY).status_code == 403


def test_update_food_maps_form_fields_to_columns(env, food):
    make_admin(env)
    res = env.client.put(f"/foods/{food}", json=BODY)
    assert res.status_code == 200
    with env.Session() as db:
        f = db.get(Food, food)
        assert (f.name, f.kcal, f.fat, f.proteins, f.carbohydrates) == ("Nouveau", 100, 1, 2, 3)


def test_update_food_only_changes_sent_fields(env, food):
    make_admin(env)
    assert env.client.put(f"/foods/{food}", json={"name": "Seulement"}).status_code == 200
    with env.Session() as db:
        f = db.get(Food, food)
        assert (f.name, f.kcal) == ("Seulement", 1)


def test_update_unknown_food_is_404(env):
    make_admin(env)
    assert env.client.put("/foods/999", json=BODY).status_code == 404
