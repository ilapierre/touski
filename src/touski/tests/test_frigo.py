import uuid

from fastapi.testclient import TestClient
from touski.main import app

client = TestClient(app)

URL_INSCRIPTION = "/api/auth/inscription"
URL_CONNEXION = "/api/auth/connexion"
URL_FRIGO = "/api/frigo"

MDPTEST = "12345678"


def headers_connecte():
    # crée un user unique, le connecte et retourne le header avec le token
    email = f"test_{uuid.uuid4().hex[:8]}@test.com"
    client.post(URL_INSCRIPTION, json={"email": email, "password": MDPTEST})
    res = client.post(URL_CONNEXION, json={"email": email, "password": MDPTEST})
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def ajouter_aliment(headers, nom="Pomme", quantite=3):
    return client.post(URL_FRIGO, json={"name": nom, "quantity": quantite}, headers=headers)


#test pour ajout d'un aliment dans le frigo
def test_ajout_aliment():
    headers = headers_connecte()
    res = ajouter_aliment(headers)
    assert res.status_code in (200, 201)
    assert res.json()["name"] == "Pomme"
    assert res.json()["quantity"] == 3


def test_ajout_aliment_apparait_dans_frigo():
    headers = headers_connecte()
    ajouter_aliment(headers, "Lait", 1)
    res = client.get(URL_FRIGO, headers=headers)
    assert res.status_code == 200
    noms = [aliment["name"] for aliment in res.json()]
    assert "Lait" in noms


def test_ajout_aliment_sans_nom():
    headers = headers_connecte()
    res = client.post(URL_FRIGO, json={"quantity": 2}, headers=headers)
    assert res.status_code == 422


def test_ajout_aliment_sans_token():
    res = client.post(URL_FRIGO, json={"name": "Pomme", "quantity": 3})
    assert res.status_code == 401


# test pour suppression d'un aliment du frigo
def test_suppression_aliment():
    headers = headers_connecte()
    aliment_id = ajouter_aliment(headers).json()["id"]

    res = client.delete(f"{URL_FRIGO}/{aliment_id}", headers=headers)
    assert res.status_code in (200, 204)

    res = client.get(URL_FRIGO, headers=headers)
    ids = [aliment["id"] for aliment in res.json()]
    assert aliment_id not in ids


def test_suppression_aliment_inexistant():
    headers = headers_connecte()
    res = client.delete(f"{URL_FRIGO}/999999", headers=headers)
    assert res.status_code == 404


# test pour modifier un aliment (quantité)
def test_modifier_quantite():
    headers = headers_connecte()
    aliment_id = ajouter_aliment(headers, "Oeufs", 12).json()["id"]

    res = client.put(f"{URL_FRIGO}/{aliment_id}", json={"quantity": 6}, headers=headers)
    assert res.status_code == 200
    assert res.json()["quantity"] == 6


def test_modifier_quantite_negative():
    headers = headers_connecte()
    aliment_id = ajouter_aliment(headers).json()["id"]

    res = client.put(f"{URL_FRIGO}/{aliment_id}", json={"quantity": -1}, headers=headers)
    assert res.status_code in (400, 422)
