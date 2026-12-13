import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from touski.core.dependencies import get_current_user
from touski.db.database import Base, get_session_dependency as get_db
from touski.main import app
from touski.models.groups_users import Group, GroupUser, User, UserRole

engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSession = sessionmaker(bind=engine, expire_on_commit=False)


@pytest.fixture
def client():
    Base.metadata.create_all(bind=engine)
    db = TestingSession()

    user = User(name="Owner", email="owner@test.com", hashed_password="pw")
    db.add(user)
    db.commit()

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: user

    with TestClient(app) as c:
        yield c

    app.dependency_overrides.clear()
    db.close()
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def groupe(client):
    db = TestingSession()
    owner = db.query(User).filter_by(email="owner@test.com").first()

    group = Group(name="Groupe Test")
    db.add(group)
    db.commit()

    db.add(GroupUser(group_id=group.id, user_id=owner.id, role=UserRole.OWNER, nickname="Owner"))
    db.commit()
    db.close()
    return group

@pytest.fixture
def member_client(client, groupe):
    db = TestingSession()
    member = User(name="Member", email="member@test.com", hashed_password="pw")
    db.add(member)
    db.commit()

    db.add(GroupUser(group_id=groupe.id, user_id=member.id, role=UserRole.STANDARD, nickname="Member"))
    db.commit()
    db.close()

    app.dependency_overrides[get_current_user] = lambda: member
    return client

# GET : liste de groupes
def test_list_groupes(client, groupe):
    res = client.get("/groupes/")
    assert res.status_code == 200, res.text
    assert {"id": groupe.id, "name": groupe.name} in res.json()
    
# GET : groupe id
def test_groupes_exist(client, groupe):
    res = client.get(f"/groupes/{groupe.id}")
    assert res.status_code == 200, res.text
    assert res.json() == {"id": groupe.id, "name": groupe.name}
    
# POST : créer groupe
def test_create_groupe(client):
    res = client.post("/groupes", json={"name": "Nouveau Groupe"})
    assert res.status_code == 201, res.text
    assert res.json()["name"] == "Nouveau Groupe"

# PUT : modifier groupe
def test_update_groupe(client, groupe):
    res = client.put(f"/groupes/{groupe.id}")
    assert res.status_code == 200, res.text
    assert res.json() == {"message": f"Groupe {groupe.id} mis à jour avec succès"}
    
# DELETE : supprime groupe
def test_supprime_groupe(client, groupe):
    res = client.delete(f"/groupes/{groupe.id}")
    assert res.status_code == 200, res.test
    assert res.json() == {"message": f"Groupe {groupe.id} supprimé avec succès"}
    
# groupe non existant
# Erreur de retourne : [DÉBOGAGE] Vérifier l'existence du groupe en premier dans la route de suppression.
# Erreur de requête : [DÉBOGAGE] Correction du code le statut 404 dans la route de suppression.
def test_groupe(client):
    res = client.delete("/groupes/26")
    assert res.status_code == 404, res.text
    assert res.json() == {"erreur": "Groupe Introuvable"}
    
# membre supprime groupe
def test_delete_membre(member_client, groupe):
    res = member_client.delete(f"/groupes/{groupe.id}")
    assert res.status_code == 400, res.text
    assert res.json() == {"erreur": "C'est le proprétaire qui peut supprimer ce groupe."}
    
#----------CE QUI CONCERNE LES MEMBRES D UN GROUPE----------#

# GET : membres groupe
def test_list_membres(member_client, groupe):
    res = member_client.get(f"/groupes/{groupe.id}/membres")
    assert res.status_code == 200, res.text

    emails = [m["email"] for m in res.json()]
    assert "owner@test.com" in emails
    assert "member@test.com" in emails
    
# POST : ajout membre 
def test_add_membre(client, groupe):
    with TestingSession() as db:
        db.add(User(name="new", email="new@test.com", hashed_password="pw"))
        db.commit()

    res = client.post(
        f"/groupes/{groupe.id}/membres",
        json={"email": "new@test.com", "nickname": "new", "role": "standard"},
    )
    assert res.status_code == 201, res.text
    assert res.json()["membre"]["email"] == "new@test.com"
    
# personne exist pas
def test_membre(client, groupe):
    res = client.post(
        f"/groupes/{groupe.id}/membres",
        json={"email" : "new@test.com", "nickname": "new", "role": "standard"},
    )
    assert res.status_code == 404, res.text
    assert res.json() == {"erreur": f"Aucun utilisateur trouvé avec le courriel 'new@test.com'."}
    
# membre déjà du groupe
def test_membre_groupe(client, groupe):
    with TestingSession() as db:
        member = User(name="Membre", email="membre@test.com", hashed_password="pw")
        db.add(member)
        db.commit()
        db.refresh(member)

        db.add(GroupUser(group_id=groupe.id, user_id=member.id, role=UserRole.STANDARD, nickname="membre"))
        db.commit()

    res = client.post(
        f"/groupes/{groupe.id}/membres",
        json={"email": "membre@test.com", "nickname": "membre", "role": "standard"},
    )
    assert res.status_code == 400, res.text
    assert res.json() == {"erreur": "L'utilisateur est déjà membre de ce groupe."}
    
# standart interdit d'ajout
def test_membre_standard(member_client, groupe):
    res = member_client.post(
        f"/groupes/{groupe.id}/membres",
        json={"email": "new@test.com", "nickname": "new", "role": "standard"},
    )
    assert res.status_code == 403, res.text
    assert res.json() == {"erreur": "Action non autorisée. Seul le propriétaire ou un privilégié peut inviter des membres."}
   
# PUT : changement rôle 
def test_upd_role(client, groupe):
    with TestingSession() as db:
        membre = User(name="Membre", email="membre@test.com", hashed_password="pw")
        db.add(membre)
        db.commit()
        db.add(GroupUser(group_id=groupe.id, user_id=membre.id, role=UserRole.STANDARD))
        db.commit()
        membre_id = membre.id
    res = client.put(f"/groupes/{groupe.id}/membres/{membre_id}", json={"role": "privileged"})
    assert res.status_code == 200, res.text
    assert res.json() == {"message": f"Membre {membre_id} du groupe {groupe.id} mis à jour"}

# membre standard modifie
def test_upd_membres(member_client, groupe):
    res = member_client.put(
        f"/groupes/{groupe.id}/membres/12",
        json={"role": "privileged"},
    )
    assert res.status_code == 403, res.text
    assert res.json() == {"erreur": "Action non autorisée. Seul le propriétaire peut modifier les rôles."}
    
# modifie membre non-existant
def test_upd_membres_existant(client, groupe):
    res = client.put(
        f"/groupes/{groupe.id}/membres/15",
        json={"role": "privileged"},
    )
    assert res.status_code == 404, res.text
    assert res.json() == {"erreur": "Membre introuvable."}
    
# DELETE : supprime membre
def test_supprime_membre(client, groupe):
    with TestingSession() as db:
        membre = User(name="Membre", email="membre@test.com", hashed_password="pw")
        db.add(membre)
        db.commit()
        db.add(GroupUser(group_id=groupe.id, user_id=membre.id, role=UserRole.STANDARD))
        db.commit()
        membre_id = membre.id

    res = client.delete(f"/groupes/{groupe.id}/membres/{membre_id}")
    assert res.status_code == 200, res.text
    assert res.json() == {"message": f"Membre {membre_id} retiré"}
    
# membre standard supprime
def test_supprime_membres(member_client, groupe):
    res = member_client.delete(f"/groupes/{groupe.id}/membres/1")
    assert res.status_code == 403, res.text
    assert res.json() == {"erreur": "Action non autorisée. Seul le propriétaire ou un privilégié peut retirer des membres."}
    
# supprime membre non existant
def test_dlt_non_existant(client, groupe):
    res = client.delete(f"/groupes/{groupe.id}/membres/16")
    assert res.status_code == 404, res.text
    assert res.json() == {"erreur": "Membre introuvable."}
    
# privilegie supprime
def test_dlt_privilegie(member_client, groupe):
    with TestingSession() as db:
        owner_id = db.query(GroupUser).filter_by(group_id=groupe.id, role=UserRole.OWNER).first().user_id
        priv = db.query(GroupUser).filter_by(group_id=groupe.id, role=UserRole.STANDARD).first()
        priv.role = UserRole.PRIVILEGED
        db.commit()

    res = member_client.delete(f"/groupes/{groupe.id}/membres/{owner_id}")
    assert res.status_code == 403, res.text
    assert res.json() == {"erreur": "Un membre privilégié ne peut pas retirer le propriétaire du groupe."}