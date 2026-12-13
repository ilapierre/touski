from typing import Annotated
import uuid

from fastapi import status
from fastapi import HTTPException, Request, APIRouter, Depends, Query, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy.orm import selectinload
from touski.db.database import get_session_dependency
from touski.routers.auth import get_current_user
from touski.models.users import User
from touski.models import Food
from touski.restrictions import Restriction
from touski.services.restriction_service import blocked_food_ids
from touski.services.static_service import with_image_url
from pydantic import BaseModel
from touski.services.static_service import store_image_bytes
from touski.services.static_service import store_image_bytes
from pathlib import Path


router = APIRouter(prefix="/foods", tags=["foods"])

# Pagination: nombre d'éléments à retourner et position de départ
Limit = Annotated[int, Query(ge=1, le=100, description="Nombre max d'aliments")]
Offset = Annotated[int, Query(ge=0, description="Nombre d'aliments à sauter")]

#Modèles Pydantic pour la validation des données
class AddFood(BaseModel):
    name: str
    image_url: UploadFile = File(None)
    calories: int | None = None
    fat: int | None = None
    proteines: int | None = None
    carbohydrates: int | None = None


def food_out(food: Food, base_url: str) -> dict:
    allergens = sorted(r.restriction for r in food.restrictions)
    data = with_image_url(food, base_url)
    data.pop("restrictions", None)
    return {**data, "allergens": allergens}


# GET les aliments (paginés), avec le total pour calculer le nombre de pages
@router.get("/")
def list_foods(
    request: Request,
    q: Annotated[str | None, Query(description="Search food by name")] = None,
    exclude: Annotated[
        list[Restriction], Query(description="Exclure les aliments avec ces restrictions")
    ] = [],
    limit: Limit = 50,
    offset: Offset = 0,
    session=Depends(get_session_dependency),
):
    query = session.query(Food)
    if q:
        query = query.filter(Food.name.like(f"%{q}%"))
    if exclude:
        query = query.filter(Food.id.not_in(blocked_food_ids(exclude)))
    total = query.count()
    foods = (
        query.options(selectinload(Food.restrictions))
        .order_by(Food.id)
        .limit(limit)
        .offset(offset)
        .all()
    )

    base_url = str(request.base_url)

    return {
        "limit": limit,
        "offset": offset,
        "total": total,
        "foods": [food_out(f, base_url) for f in foods],
    }


# GET Aliment par ID
@router.get("/{food_id}")
def get_food(food_id: int, request: Request, session=Depends(get_session_dependency)):
    if food := session.get(Food, food_id):
        return {"food": food_out(food, str(request.base_url))}

    raise HTTPException(404, detail="Food not found")


# TODO: ------ Les endpoints suivants nécessitent l'authentification ------

# POST Créer un aliment (ajout manuel)
@router.post("/addFood", status_code=201)
def create_food(
    data: AddFood,
    request: Request,
    db: Session = Depends(get_session_dependency),
    current_user: User = Depends(get_current_user),
 ):
 if not current_user.is_admin:
    raise HTTPException(
        status_code=403,
        detail="Vous n'avez pas la permission de créer un aliment."
        )
 try:

  image_url = None
  if hasattr(data, "photo") and data.photo:
      unique_filename = f"{uuid.uuid4()}{Path(data.photo.filename).suffix}"
      image_path = unique_filename

      with open(image_path, "wb") as buffer:
          buffer.write(data.photo.file.read())
          image_url = f"/static/images/{unique_filename}"
  new_food = Food(
    name = data.name,
    image_url = image_url,
    kcal = data.calories,
    fat = data.fat,
    proteins = data.proteines,
    carbohydrates = data.carbohydrates,
)
  db.add(new_food)
  db.commit()
  db.refresh(new_food)
  return {
         "message": "Aliment créé avec succès !",
         "data": food_out(new_food, str(request.base_url))
    }
 except Exception as e:
     db.rollback()
     raise HTTPException(
          status_code=status.HTTP_400_BAD_REQUEST,
         detail=f"Erreur lors de la création de l'aliment : {str(e)}"
      )


# POST Image d'un aliment
@router.post("/{food_id}/image")
async def upload_food_image(
    food_id: int,
    request: Request,
    image: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_session_dependency),
):
    if image.content_type not in ("image/jpeg", "image/png", "image/gif", "image/webp"):
        raise HTTPException(status_code=400, detail="Format accepté : JPG, PNG, GIF ou WEBP")

    contenu = await image.read()
    if len(contenu) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image trop lourde (max 5 Mo)")

    food = db.get(Food, food_id)
    if not food:
        raise HTTPException(status_code=404, detail="Aliment non trouvé")

    food.image_url = store_image_bytes(contenu, image.content_type, "foods")
    db.commit()
    db.refresh(food)
    return food_out(food, str(request.base_url))


# PUT Modification d'un aliment
@router.put("/{food_id}")
def update_food(
    food_id: int,
    data : AddFood,
    db: Session = Depends(get_session_dependency),
    current_user: User = Depends(get_current_user),
):
 if "update_food" not in current_user.get("permissions", []):
       raise HTTPException(
           status_code=403,
           detail="Vous n'avez pas la permission de modifier un aliment."
           )
 try:
     db_food = db.query(Food).filter(Food.id == food_id).first()
     if not db_food:
         raise HTTPException(
             status_code=status.HTTP_404_NOT_FOUND,
              detail=f"Aliment avec l'ID {food_id} non trouvé."
            )
     update_food = data.dict(exclude_unset=True)
     for key, value in update_food.items():
          setattr(db_food, key, value)

     db.commit()
     db.refresh(db_food)

     return {
        "message": f"Aliment {food_id} mis à jour avec succès !",
        "data": db_food
    }
 except HTTPException:
    raise
 except Exception as e:
    db.rollback()
    raise HTTPException(
     status_code=status.HTTP_400_BAD_REQUEST,
      detail=f"Erreur lors de la modification de l'aliment : {str(e)}"
    )

# DELETE Suppression d'un aliment
@router.delete("/{food_id}")
def delete_food(food_id: int):
 return {}
