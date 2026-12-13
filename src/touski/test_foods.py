from io import BytesIO
import uuid


from fastapi.testclient import TestClient
from touski.main import app
from unittest.mock import patch

client = TestClient(app)

URL_LIST_FOODS = "/foods/"
URL_GET_FOOD = "/foods/{food_id}"
URL_ADD_FOOD = "/foods/addFood"
URL_UPDATE_FOOD = "/foods/{food_id}"
URL_UPLOAD_IMAGE = "/foods/{food_id}/image"
URL_INSCRIPTION = "/auth/inscription"
URL_CONNEXION = "/auth/connexion"
MDPTEST = "12345678"

def headers_connecte():
    # crée un user unique, le connecte et retourne le header avec le token
    email = f"test_{uuid.uuid4().hex[:8]}@test.com"
    client.post(URL_INSCRIPTION, json={"name": "Testeur", "email": email, "password": MDPTEST})
    # la connexion utilise OAuth2PasswordRequestForm : formulaire avec "username"
    res = client.post(URL_CONNEXION, data={"username": email, "password": MDPTEST})
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}

def creer_food(nom=None):
    foods = client.get(URL_LIST_FOODS).json()["foods"]
    assert foods, "Aucun aliment en BD : lance d'abord le scraper ou ajoute un aliment manuellement"
    if nom:
        food = next((f for f in foods if f["name"] == nom), None)
        assert food, f"Aucun aliment nommé '{nom}' en BD"
        return food["id"], food["name"]
    return foods[0]["id"], foods[0]["name"]

def url_aliment(food_id):
    return f"{URL_UPDATE_FOOD.format(food_id=food_id)}"

# tests pour ajout d'aliment
def test_creation_aliment_sans_token():  
    res = client.post(URL_ADD_FOOD, json={
        "name": "Fraise",
        "calories": 58,
        "fat": 0,
        "proteines": 0.7,
        "carbohydrates": 0,
    })
    assert res.status_code == 401
    
def test_creation_aliment_avec_token():
    headers = headers_connecte()
    res = client.post(URL_ADD_FOOD, json={
    "name": "Fraise",
            "calories": 58,
            "fat": 0,
            "proteines": 0.7,
            "carbohydrates": 0,
        }, headers=headers)
    assert res.status_code == 201
    data = res.json()
    assert "message" in data
    assert "Aliment créé avec succès" in data["message"]
    
def test_creation_aliment_avec_image():
    headers = headers_connecte()
    image_data = BytesIO(b"fake image data")
    image_data.name = "test.jpg"
    files = {"image_url": ("test.jpg", image_data, "image/jpeg")}

    with patch("touski.routers.foods.store_image_bytes") as mock_store:
        mock_store.return_value = "static/images/test.jpg"
        res = client.post(
            URL_ADD_FOOD,
            data={
                "name": "Fraise",
                "calories": 58,
                "fat": 0,
                "proteines": 0.7,
                "carbohydrates": 0,
            },
            files=files,
            headers=headers,
        )
        assert res.status_code == 201
        data = res.json()
        assert "data" in data
        
def test_upload_image_sans_token():
    res = client.post(URL_UPLOAD_IMAGE.format(food_id=1), files={"image": ("test.jpg", b"fake image")})
    assert res.status_code == 401

def test_upload_image_format_invalide():
    headers = headers_connecte()
    res = client.post(URL_UPLOAD_IMAGE.format(food_id=1), files={"image": ("test.txt", b"fake data")}, headers=headers)
    assert res.status_code == 400
    assert "Format accepté" in res.json()["detail"]

def test_upload_image_trop_lourde():
    headers = headers_connecte()
    large_image = BytesIO(b"x" * (6 * 1024 * 1024))  # 6 Mo
    large_image.name = "large.jpg"
    res = client.post(URL_UPLOAD_IMAGE.format(food_id=1), files={"image": ("large.jpg", large_image, "image/jpeg")}, headers=headers)
    assert res.status_code == 400
    assert "Image trop lourde" in res.json()["detail"]

def test_upload_image_aliment_inexistant():
    headers = headers_connecte()
    res = client.post(URL_UPLOAD_IMAGE.format(food_id=9999), files={"image": ("test.jpg", b"fake image")}, headers=headers)
    assert res.status_code == 404
    assert "Aliment non trouvé" in res.json()["detail"]

def test_upload_image_succes():
    headers = headers_connecte()
    with patch("touski.routers.foods.store_image_bytes") as mock_store:
        mock_store.return_value = "static/images/test.jpg"
        res = client.post(URL_UPLOAD_IMAGE.format(food_id=1), files={"image": ("test.jpg", b"fake image", "image/jpeg")}, headers=headers)
        assert res.status_code == 200
        data = res.json()
        assert "image_url" in data
        
# tests pour modifier un aliment
def test_modification_aliment_sans_token():
    res = client.put(url_aliment(1), json={"name": "Mangue Modifiée"})
    assert res.status_code == 401
    
def test_modification_aliment_avec_token():
    headers = headers_connecte()
    res = client.put(url_aliment(1), json={"name": "Banane Modifiée"}, headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert "message" in data
    assert "Mis à jour avec succès" in data["message"]   
    
def test_modification_aliment_inexistant():
    headers = headers_connecte()
    res = client.put(url_aliment(9999), json={"name": "Pomme"}, headers=headers)
    assert res.status_code == 404
    assert "Non trouvé" in res.json()["detail"]

def test_modification_aliment_donnees_invalides():
    headers = headers_connecte()
    res = client.put(url_aliment(1), json={"calories": "invalid"}, headers=headers)
    assert res.status_code == 422
    
# tests pour lister et obtenir aliments
def test_lister_aliments():
    res = client.get(URL_LIST_FOODS)
    assert res.status_code == 200
    data = res.json()
    assert data["total"] >= 1
    assert len(data["foods"]) >= 1

def test_lister_aliments_avec_recherche():
    res = client.get(URL_LIST_FOODS, params={"q": "Fraise"})
    assert res.status_code == 200
    data = res.json()
    assert data["total"] >= 1
    assert "Fraise" in data["foods"][0]["name"]

def test_obtenir_aliment_par_id():
    food_id, _ = creer_food()
    res = client.get(url_aliment(food_id))
    assert res.status_code == 200
    data = res.json()
    assert data["food"]["id"] == food_id

def test_obtenir_aliment_inexistant():
    res = client.get(url_aliment(9999))
    assert res.status_code == 404
    assert "Food not found" in res.json()["detail"]