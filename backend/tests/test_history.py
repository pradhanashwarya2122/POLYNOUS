"""Saved research history is per-user and survives beyond the 24h cache TTL."""
import uuid
from datetime import datetime, timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import get_db
from app.models import ResearchCache
from app.models.user import Base, User
from app.routes.auth import create_access_token, create_refresh_token, decode_token
from app.routes.history import router
from app.services import research_cache as rc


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
    users = {}
    for name in ("alice", "bob"):
        u = User(email=f"{name}@t.local", username=name, hashed_password="x", public_id=str(uuid.uuid4()))
        db.add(u); db.commit(); db.refresh(u)
        users[name] = u
    hdr = {n: {"Authorization": "Bearer " + create_access_token(u.id, u.public_id, u.email)} for n, u in users.items()}
    return TestClient(app), hdr, users, db


def test_store_returns_id_and_history_lists_old_runs(ctx):
    client, hdr, users, db = ctx
    rid = rc.store(db, users["alice"].public_id, "q1", "anthropic", final_answer="a",
                   report=None, citations=[], confidence=70, telemetry=None)
    assert isinstance(rid, int)
    # older than the 24h cache TTL: still in history
    db.query(ResearchCache).filter_by(id=rid).update({"created_at": datetime.utcnow() - timedelta(days=10)})
    db.commit()
    items = client.get("/history/research", headers=hdr["alice"]).json()["items"]
    assert [i["id"] for i in items] == [rid]
    assert rc.get_cached(db, users["alice"].public_id, "q1", "anthropic") is None  # cache expired
    assert rc.get_for_user(db, users["alice"].public_id, rid) is not None


def test_history_is_private(ctx):
    client, hdr, users, db = ctx
    rid = rc.store(db, users["alice"].public_id, "secret", "anthropic", final_answer="a",
                   report=None, citations=[], confidence=1, telemetry=None)
    assert client.get("/history/research", headers=hdr["bob"]).json()["items"] == []
    assert rc.get_for_user(db, users["bob"].public_id, rid) is None
    assert client.delete(f"/history/research/{rid}", headers=hdr["bob"]).status_code == 404
    assert client.delete(f"/history/research/{rid}", headers=hdr["alice"]).status_code == 200
    assert client.get("/history/research").status_code == 401


def test_remember_me_survives_refresh_rotation():
    t = create_refresh_token(1, "pid", "e@x", days=30)
    assert decode_token(t, "refresh")["rem"] is True
    assert decode_token(create_refresh_token(1, "pid", "e@x"), "refresh")["rem"] is False
