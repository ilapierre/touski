from datetime import datetime
from touski.models.groups import Group
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from touski.core.dependencies import get_current_user
from touski.db.database import get_session_dependency as get_db
from touski.models.foods import Food
from touski.models.groups_foods import GroupFood
from touski.models.groups_users import GroupUser, UserRole

router = APIRouter(prefix="/frigo", tags=["frigo"])


class FrigoAdd(BaseModel):
    food_id: int
    quantity: int = Field(default=1, ge=1)
    group_id: int | None = None
    expires_at: datetime | None = None

class FrigoUpdate(BaseModel):
    quantity: float = Field(gt=0)


@router.post("/", status_code=201)
def add_to_frigo(
    data: FrigoAdd,
    db: Session = Depends(get_db),
    user = Depends(get_current_user),
):
    if not db.get(Food, data.food_id):
        raise HTTPException(404, "Aliment introuvable")

    query = db.query(GroupUser).filter_by(user_id=user.id)
    if data.group_id:
        query = query.filter_by(group_id=data.group_id)
        
        
    membership = query.first()

    if not membership:
        group = Group(name=f"Frigo {user.name}"[:20])
        db.add(group)
        db.flush()  # pour avoir group.id avant le commit

        membership = GroupUser(
            group_id=group.id,
            user_id=user.id,
            role=UserRole.OWNER,
        )
        db.add(membership)
    item = (
        db.query(GroupFood)
        .filter_by(group_id=membership.group_id, food_id=data.food_id)
        .first()
    )
    if item:
        item.quantity += data.quantity
    else:
        item = GroupFood(
            group_id=membership.group_id,
            food_id=data.food_id,
            expires_at=data.expires_at,
            quantity=data.quantity,
        )
        db.add(item)

    db.commit()
    db.refresh(item)

    return {"frigo_id": item.id, "group_id": item.group_id, "quantity": item.quantity}

@router.get("/")
def get_frigo(
    request: Request,
    db: Session = Depends(get_db),
    user = Depends(get_current_user),
):
    rows = (
        db.query(GroupFood, Food)
        .join(Food, Food.id == GroupFood.food_id)
        .join(GroupUser, GroupUser.group_id == GroupFood.group_id)
        .filter(GroupUser.user_id == user.id)
        .all()
    )

    base_url = str(request.base_url)
    return [
        {
            **{c.name: getattr(food, c.name) for c in Food.__table__.columns},
            "image_url": f"{base_url}static/images/{food.image_url}" if food.image_url else None,
            "frigo_id": gf.id,
            "frigo_quantity": gf.quantity,
            "expires_at": gf.expires_at,
        }
        for gf, food in rows
    ]
    
    
def get_item_du_user(db: Session, frigo_id: int, user) -> GroupFood:
    item = (
        db.query(GroupFood)
        .join(GroupUser, GroupUser.group_id == GroupFood.group_id)
        .filter(GroupFood.id == frigo_id, GroupUser.user_id == user.id)
        .first()
    )
    if not item:
        raise HTTPException(404, "Aliment introuvable dans le frigo")
    return item


@router.patch("/{frigo_id}")
def update_quantite(
    frigo_id: int,
    data: FrigoUpdate,
    db: Session = Depends(get_db),
    user = Depends(get_current_user),
):
    item = get_item_du_user(db, frigo_id, user)
    item.quantity = data.quantity
    db.commit()
    return {"frigo_id": item.id, "quantity": item.quantity}


@router.delete("/{frigo_id}", status_code=204)
def supprimer_du_frigo(
    frigo_id: int,
    db: Session = Depends(get_db),
    user = Depends(get_current_user),
):
    item = get_item_du_user(db, frigo_id, user)
    db.delete(item)
    db.commit()