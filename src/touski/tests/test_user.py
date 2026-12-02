import uuid

from fastapi.testclient import TestClient
from touski.main import app

client = TestClient(app)

URL_INSCRIPTION = "/inscription"
URL_CONNEXION = "/connexion"
URL_PROFILE = "/profile"

MDPTEST = "12345678"

def nouvel_email():
    # email unique pour ne pas avoir de conflit entre les tests
    return f"test_{uuid.uuid4().hex[:8]}@test.com"


def inscrire(email, mot_de_passe=MDPTEST):
    return client.post(URL_INSCRIPTION, json={"email": email, "password": mot_de_passe})


def connecter(email, mot_de_passe=MDPTEST):
    return client.post(URL_CONNEXION, json={"email": email, "password": mot_de_passe})


def token_pour(email):
    inscrire(email)
    res = connecter(email)
    return res.json()["access_token"]


# test pour créer un utilisateur (inscription)
def test_inscription_reussie():
    res = inscrire(nouvel_email())
    assert res.status_code in (200, 201)


def test_inscription_email_deja_utilise():
    email = nouvel_email()
    inscrire(email)
    res = inscrire(email)
    assert res.status_code in (400, 409)


def test_inscription_email_invalide():
    res = inscrire("pas-un-email")
    assert res.status_code == 422


# test pour connexion d'un utilisateur (connexion)
def test_connexion_reussie():
    email = nouvel_email()
    inscrire(email)
    res = connecter(email)
    assert res.status_code == 200
    assert "access_token" in res.json()


def test_connexion_mauvais_mot_de_passe():
    email = nouvel_email()
    inscrire(email)
    res = connecter(email, "mauvais")
    assert res.status_code in (400, 401)


def test_moi_sans_token():
    res = client.get(URL_PROFILE)
    assert res.status_code == 401


def test_moi_avec_token():
    email = nouvel_email()
    token = token_pour(email)
    res = client.get(URL_PROFILE, headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert res.json()["email"] == email


# test pour modification du profile (profile)
def test_modification_profil():
    email = nouvel_email()
    token = token_pour(email)
    headers = {"Authorization": f"Bearer {token}"}

    res = client.put(URL_PROFILE, json={"nickname": "Gaëlle"}, headers=headers)
    assert res.status_code == 200

    res = client.get(URL_PROFILE, headers=headers)
    assert res.json()["nickname"] == "Gaëlle"


def test_modification_profil_sans_token():
    res = client.put(URL_PROFILE, json={"nickname": "Pirate"})
    assert res.status_code == 401
