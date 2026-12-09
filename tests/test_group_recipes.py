from touski.models import GroupeRecipe, GroupUser
from touski.models.groups_users import UserRole


def names(env):
    return [r["name"] for r in env.client.get("/group-recipes/").json()]


def test_add_list_and_remove(env):
    recipe_id = env.recipe("Soup")
    assert env.client.post(f"/group-recipes/{recipe_id}").status_code == 201
    assert env.client.post(f"/group-recipes/{recipe_id}").status_code == 201  # sans doublon
    assert names(env) == ["Soup"]

    assert env.client.delete(f"/group-recipes/{recipe_id}").status_code == 204
    assert names(env) == []
    assert env.client.delete(f"/group-recipes/{recipe_id}").status_code == 404


def test_favorites_of_another_group_are_not_listed(env):
    recipe_id = env.recipe()
    with env.Session() as db:
        db.add(GroupeRecipe(group_id=env.theirs, recipe_id=recipe_id))
        db.commit()
    assert names(env) == []
    assert env.client.delete(f"/group-recipes/{recipe_id}").status_code == 404


def test_remove_clears_every_group_of_the_user(env):
    recipe_id = env.recipe()
    with env.Session() as db:
        db.add(GroupUser(group_id=env.theirs, user_id=env.me, role=UserRole.STANDARD))
        db.add_all([GroupeRecipe(group_id=g, recipe_id=recipe_id) for g in (env.mine, env.theirs)])
        db.commit()
    assert env.client.delete(f"/group-recipes/{recipe_id}").status_code == 204
    assert names(env) == []


def test_add_requires_a_group(env):
    with env.Session() as db:
        db.query(GroupUser).filter_by(user_id=env.me).delete()
        db.commit()
    assert env.client.post(f"/group-recipes/{env.recipe()}").status_code == 403
