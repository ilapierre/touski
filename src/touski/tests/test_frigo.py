import uuid

import pytest
from fastapi.testclient import TestClient

import touski.models  # noqa: F401  (enregistre tous les modèles sur Base.metadata)
from touski.db.database import Base, engine, get_session
from touski.main import app
from touski.models.foods import Food

client = TestClient(app)

URL_INSCRIPTION = "/auth/inscription"
URL_CONNEXION = "/auth/connexion"
URL_FOODS = "/foods/"
URL_FRIGO = "/frigo/"

MDPTEST = "12345678"


@pytest.fixture(scope="module", autouse=True)
def demarrer_app():
    # main.py ne crée pas les tables : on crée celles qui manquent dans la BD
    # (sans effet sur celles qui existent déjà)
    Base.metadata.create_all(bind=engine)
    with client:
        yield


def headers_connecte():
    # crée un user unique, le connecte et retourne le header avec le token
    email = f"test_{uuid.uuid4().hex[:8]}@test.com"
    res = client.post(URL_INSCRIPTION, json={"name": "Testeur", "email": email, "password": MDPTEST})
    assert res.status_code == 201, f"Inscription échouée : {res.status_code} {res.text}"
    # la connexion utilise OAuth2PasswordRequestForm : formulaire avec "username"
    res = client.post(URL_CONNEXION, data={"username": email, "password": MDPTEST})
    assert res.status_code == 200, f"Connexion échouée : {res.status_code} {res.text}"
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _creer_food_en_bd():
    # insère un aliment de test directement en BD (sans dépendre du scraper)
    # seul "name" est obligatoire dans le modèle Food
    with get_session() as db:
        food = Food(name=f"Aliment test {uuid.uuid4().hex[:8]}")
        db.add(food)
        db.flush()  # génère food.id ; le commit est fait à la sortie du with
        return food.id, food.name


def creer_food(nom=None):
    # utilise un aliment déjà présent en BD (ex. importé par le scraper)
    # GET /foods/ renvoie {"limit", "offset", "total", "foods": [...]}
    res = client.get(URL_FOODS)
    if res.status_code == 200:
        foods = res.json().get("foods", [])
        if foods:
            return foods[0]["id"], foods[0]["name"]
    # BD vide (scraper pas lancé) : on crée un aliment de test
    return _creer_food_en_bd()


def url_aliment(frigo_id):
    return f"{URL_FRIGO}{frigo_id}"


def ajouter_aliment(headers, food_id, quantite=3):
    return client.post(URL_FRIGO, json={"food_id": food_id, "quantity": quantite}, headers=headers)


# test pour ajout d'un aliment dans le frigo
def test_ajout_aliment():
    headers = headers_connecte()
    food_id, _ = creer_food()
    res = ajouter_aliment(headers, food_id)
    assert res.status_code == 201, res.text
    assert res.json()["quantity"] == 3
    assert "frigo_id" in res.json()


def test_ajout_aliment_apparait_dans_frigo():
    headers = headers_connecte()
    food_id, nom = creer_food("Lait")
    ajouter_aliment(headers, food_id, 1)

    res = client.get(URL_FRIGO, headers=headers)
    assert res.status_code == 200, res.text
    noms = [aliment["name"] for aliment in res.json()]
    assert nom in noms


def test_ajout_meme_aliment_additionne_quantite():
    headers = headers_connecte()
    food_id, _ = creer_food()
    ajouter_aliment(headers, food_id, 2)
    res = ajouter_aliment(headers, food_id, 3)
    assert res.json()["quantity"] == 5


def test_ajout_aliment_sans_food_id():
    headers = headers_connecte()
    res = client.post(URL_FRIGO, json={"quantity": 2}, headers=headers)
    assert res.status_code == 422


def test_ajout_aliment_inexistant():
    headers = headers_connecte()
    res = ajouter_aliment(headers, 999999)
    assert res.status_code == 404


def test_ajout_aliment_sans_token():
    food_id, _ = creer_food()
    res = client.post(URL_FRIGO, json={"food_id": food_id, "quantity": 3})
    assert res.status_code == 401


# test pour suppression d'un aliment du frigo
def test_suppression_aliment():
    headers = headers_connecte()
    food_id, _ = creer_food()
    frigo_id = ajouter_aliment(headers, food_id).json()["frigo_id"]

    res = client.delete(url_aliment(frigo_id), headers=headers)
    assert res.status_code == 204

    res = client.get(URL_FRIGO, headers=headers)
    ids = [aliment["frigo_id"] for aliment in res.json()]
    assert frigo_id not in ids


def test_suppression_aliment_inexistant():
    headers = headers_connecte()
    res = client.delete(url_aliment(999999), headers=headers)
    assert res.status_code == 404


# test pour modifier un aliment (quantité) -> la route est en PATCH
def test_modifier_quantite():
    headers = headers_connecte()
    food_id, _ = creer_food("Oeufs")
    frigo_id = ajouter_aliment(headers, food_id, 12).json()["frigo_id"]

    res = client.patch(url_aliment(frigo_id), json={"quantity": 6}, headers=headers)
    assert res.status_code == 200, res.text
    assert res.json()["quantity"] == 6


def test_modifier_quantite_negative():
    headers = headers_connecte()
    food_id, _ = creer_food()
    frigo_id = ajouter_aliment(headers, food_id).json()["frigo_id"]

    res = client.patch(url_aliment(frigo_id), json={"quantity": -1}, headers=headers)
    assert res.status_code == 422


def test_modifier_aliment_dun_autre_user():
    # un user ne doit pas pouvoir modifier le frigo d'un autre
    headers_a = headers_connecte()
    headers_b = headers_connecte()
    food_id, _ = creer_food()
    frigo_id = ajouter_aliment(headers_a, food_id).json()["frigo_id"]

    res = client.patch(url_aliment(frigo_id), json={"quantity": 1}, headers=headers_b)
    assert res.status_code == 404
