from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from touski.core.dependencies import get_current_user
from touski.db.database import get_session_dependency as get_db
from touski.models.groups_recipes import GroupeRecipe
from touski.models.groups_users import GroupUser
from touski.models.recipes import Recipe
from touski.services.static_service import with_image_url

router = APIRouter(prefix="/group-recipes", tags=["group-recipes"])


def user_group_ids(db: Session, user):
    return db.query(GroupUser.group_id).filter(GroupUser.user_id == user.id)


@router.get("/")
def get_group_recipes(
    request: Request,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    recipes = (
        db.query(Recipe)
        .join(GroupeRecipe, GroupeRecipe.recipe_id == Recipe.id)
        .filter(GroupeRecipe.group_id.in_(user_group_ids(db, user)))
        .distinct()
        .order_by(Recipe.name)
        .all()
    )
    return [with_image_url(r, str(request.base_url)) for r in recipes]


@router.post("/{recipe_id}", status_code=201)
def add_group_recipe(
    recipe_id: int,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    if not db.get(Recipe, recipe_id):
        raise HTTPException(404, "Recette introuvable")

    membership = db.query(GroupUser).filter_by(user_id=user.id).first()
    if not membership:
        raise HTTPException(403, "Vous devez faire partie d'un groupe")

    if not db.query(GroupeRecipe).filter_by(
        group_id=membership.group_id, recipe_id=recipe_id
    ).first():
        db.add(GroupeRecipe(group_id=membership.group_id, recipe_id=recipe_id))
    db.commit()
    return {"recipe_id": recipe_id, "group_id": membership.group_id}


@router.delete("/{recipe_id}", status_code=204)
def remove_group_recipe(
    recipe_id: int,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    # Retirée de tous les groupes de l'utilisateur, sinon elle resterait listée
    deleted = (
        db.query(GroupeRecipe)
        .filter(
            GroupeRecipe.recipe_id == recipe_id,
            GroupeRecipe.group_id.in_(user_group_ids(db, user)),
        )
        .delete(synchronize_session=False)
    )
    if not deleted:
        raise HTTPException(404, "Recette absente des favoris")
    db.commit()
