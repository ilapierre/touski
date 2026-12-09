from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from touski.core.dependencies import get_current_user
from touski.db.database import Base, get_session_dependency as get_db
from touski.main import app
from touski.models.groups_users import Group, GroupUser, User, UserRole
from touski.models.subscriptions import Subscription, SubscriptionStatus

engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSession = sessionmaker(bind=engine, expire_on_commit=False)


def override_user(user):
    def _get_user():
        return user

    app.dependency_overrides[get_current_user] = _get_user


@pytest.fixture
def client():
    Base.metadata.create_all(bind=engine)
    db = TestingSession()

    user = User(name="Owner", email="owner@test.com", hashed_password="pw")
    db.add(user)
    db.commit()

    def _get_db():
        return db

    app.dependency_overrides[get_db] = _get_db
    override_user(user)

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


# GET : état abonnement
def test_etat_connecte(client, groupe):
    with TestingSession() as db:
        sub = Subscription(
            group_id=groupe.id,
            status=SubscriptionStatus.ACTIVE,
            ends_at=datetime.now() + timedelta(days=30),
        )
        db.add(sub)
        db.commit()

        assert client.get("/abonnements/moi").json()["premium"] is True

        sub.ends_at = datetime.now() - timedelta(days=1)
        sub.status = SubscriptionStatus.EXPIRED
        db.commit()

        assert client.get("/abonnements/moi").json() == {"premium": False}
        
# abonnement gratuit
def test_gratuit(client):
    res = client.get("/abonnements/moi")
    assert res.status_code == 200, res.text
    assert res.json() == {"premium": False}

# abonnement expirer
def test_expirer(client, groupe):
    with TestingSession() as db:
        db.add(
            Subscription(
                group_id=groupe.id,
                status=SubscriptionStatus.ACTIVE,
                ends_at=datetime.now() - timedelta(days=1),
            )
        )
        db.commit()

    res = client.get("/abonnements/moi")
    assert res.status_code == 200, res.text
    assert res.json() == {"premium": False}
    
# abonnement actif
def test_actif(client, groupe):
    ends_at = datetime.now() + timedelta(days=365)

    with TestingSession() as db:
        db.add(
            Subscription(
                group_id=groupe.id,
                status=SubscriptionStatus.ACTIVE,
                ends_at=ends_at,
            )
        )
        db.commit()

    res = client.get("/abonnements/moi")
    assert res.status_code == 200, res.text
    assert res.json()["premium"] is True
    
# POST : achat abonnement
def test_abonnement(client, groupe):
    res = client.post("/abonnements/")
    assert res.status_code == 201, res.text

    data = res.json()
    assert data["message"] == "Abonnement activé avec succès"
    assert "ends_at" in data

    with TestingSession() as db:
        sub = db.query(Subscription).filter_by(group_id=groupe.id).first()
        assert sub is not None
        assert sub.status == SubscriptionStatus.ACTIVE
        
# utilisateur appartient à aucun groupe
def test_nogr(client):
    res = client.post("/abonnements/")
    assert res.status_code == 400, res.text
    assert res.json() == {"detail" : "L'utilisateur n'appartient à aucun groupe."}
    
# DELETE : abonnement annulé succès
def test_annuler_message_succes(client, groupe):
    with TestingSession() as db:
        db.add(
            Subscription(
                group_id=groupe.id,
                status=SubscriptionStatus.ACTIVE,
                ends_at=datetime.now() + timedelta(days=30),
            )
        )
        db.commit()

    res = client.delete("/abonnements/moi")
    assert res.status_code == 200, res.text
    assert res.json() == {"message": "Abonnement annulé avec succès."}
    
# utilisateur appartient à aucun groupe
def test_dlt_nogr(client):
    res = client.delete("/abonnements/moi")
    assert res.status_code == 200, res.text
    assert res.json() == {"message": "Aucun groupe trouvé pour l'utilisateur."}
    
# abonnement annulé
def test_dlt_annuler(client, groupe):
    res = client.delete("/abonnements/moi")
    assert res.status_code == 200, res.text
    assert res.json() == {"message": "Abonnement annulé"}