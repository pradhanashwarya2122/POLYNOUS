"""Regression tests for AUDIT S-01: conversations must be owner-scoped."""
import uuid

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import get_db
from app.models.user import Base, User
from app.routes.auth import create_access_token
from app.routes.conversations import router


@pytest.fixture()
def ctx():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)

    def _db():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[get_db] = _db

    db = Session()
    users = []
    for name in ("alice", "bob"):
        u = User(email=f"{name}@test.local", username=name, hashed_password="x", public_id=str(uuid.uuid4()))
        db.add(u)
        db.commit()
        db.refresh(u)
        users.append(u)
    hdr = {u.username: {"Authorization": "Bearer " + create_access_token(u.id, u.public_id, u.email)} for u in users}
    db.close()
    return TestClient(app), hdr


def test_unauthenticated_requests_are_rejected(ctx):
    client, _ = ctx
    assert client.get("/conversations/").status_code == 401
    assert client.post("/conversations/", json={}).status_code == 401
    assert client.get("/conversations/1").status_code == 401
    assert client.delete("/conversations/1").status_code == 401


def test_users_only_see_and_delete_their_own(ctx):
    client, hdr = ctx
    created = client.post("/conversations/", json={"title": "alice private"}, headers=hdr["alice"])
    assert created.status_code == 200
    cid = created.json()["id"]

    assert [c["id"] for c in client.get("/conversations/", headers=hdr["alice"]).json()] == [cid]
    assert client.get("/conversations/", headers=hdr["bob"]).json() == []
    assert client.get(f"/conversations/{cid}", headers=hdr["bob"]).status_code == 404
    assert client.delete(f"/conversations/{cid}", headers=hdr["bob"]).status_code == 404
    # still there for the owner
    assert client.get(f"/conversations/{cid}", headers=hdr["alice"]).status_code == 200
    assert client.delete(f"/conversations/{cid}", headers=hdr["alice"]).status_code == 200
