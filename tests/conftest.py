from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from touski.core.dependencies import get_current_user
from touski.db.database import Base, get_session_dependency
from touski.main import app
from touski.models import Group, GroupUser, Recipe, User
from touski.models.groups_users import UserRole


@pytest.fixture
def env():
    """BD en mémoire: `me` et `other`, chacun propriétaire de son groupe, sans abonnement."""
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(engine)

    with Session() as db:
        me, other = User(name="Me", email="a@a", hashed_password="x"), User(name="O", email="b@b", hashed_password="x")
        mine, theirs = Group(name="Mine"), Group(name="Theirs")
        db.add_all([me, other, mine, theirs])
        db.flush()
        db.add_all([
            GroupUser(group_id=mine.id, user_id=me.id, role=UserRole.OWNER),
            GroupUser(group_id=theirs.id, user_id=other.id, role=UserRole.OWNER),
        ])
        db.commit()
        ids = dict(me=me.id, other=other.id, mine=mine.id, theirs=theirs.id)

    def recipe(name="R"):
        with Session() as db:
            r = Recipe(name=name, is_ai=False, source="s")
            db.add(r)
            db.commit()
            return r.id

    app.dependency_overrides[get_session_dependency] = lambda: Session()
    app.dependency_overrides[get_current_user] = lambda: Session().get(User, ids["me"])
    yield SimpleNamespace(client=TestClient(app), Session=Session, recipe=recipe, **ids)
    app.dependency_overrides.clear()
