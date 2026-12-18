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
    items = client.get("/saved/research", headers=hdr["alice"]).json()["items"]
    assert [i["id"] for i in items] == [rid]
    assert rc.get_cached(db, users["alice"].public_id, "q1", "anthropic") is None  # cache expired
    assert rc.get_for_user(db, users["alice"].public_id, rid) is not None


def test_history_is_private(ctx):
    client, hdr, users, db = ctx
    rid = rc.store(db, users["alice"].public_id, "secret", "anthropic", final_answer="a",
                   report=None, citations=[], confidence=1, telemetry=None)
    assert client.get("/saved/research", headers=hdr["bob"]).json()["items"] == []
    assert rc.get_for_user(db, users["bob"].public_id, rid) is None
    assert client.delete(f"/saved/research/{rid}", headers=hdr["bob"]).status_code == 404
    assert client.delete(f"/saved/research/{rid}", headers=hdr["alice"]).status_code == 200
    assert client.get("/saved/research").status_code == 401


def test_remember_me_survives_refresh_rotation():
    t = create_refresh_token(1, "pid", "e@x", days=30)
    assert decode_token(t, "refresh")["rem"] is True
    assert decode_token(create_refresh_token(1, "pid", "e@x"), "refresh")["rem"] is False


def test_debates_save_list_open_delete_private(ctx):
    client, hdr, users, db = ctx
    result = {"verdict": {"winner": "FOR", "for_score": 7.6, "against_score": 6.3}, "citations": []}
    r = client.post("/saved/debates", json={"topic": "Mars or Earth?", "mode": "agentic", "result": result},
                    headers=hdr["alice"])
    assert r.status_code == 200
    did = r.json()["id"]
    items = client.get("/saved/debates", headers=hdr["alice"]).json()["items"]
    assert items[0]["id"] == did and items[0]["winner"] == "FOR" and items[0]["for_score"] == 7.6
    assert client.get(f"/saved/debates/{did}", headers=hdr["alice"]).json()["result"] == result
    # another user can't see, open or delete it
    assert client.get("/saved/debates", headers=hdr["bob"]).json()["items"] == []
    assert client.get(f"/saved/debates/{did}", headers=hdr["bob"]).status_code == 404
    assert client.delete(f"/saved/debates/{did}", headers=hdr["bob"]).status_code == 404
    assert client.post("/saved/debates", json={"topic": "x", "result": {}}).status_code == 401
    assert client.delete(f"/saved/debates/{did}", headers=hdr["alice"]).status_code == 200
    assert client.get(f"/saved/debates/{did}", headers=hdr["alice"]).status_code == 404


def test_saved_routes_are_not_shadowed_in_the_real_app():
    """Regression: /history/debates already existed in system.py and silently
    shadowed the new endpoints. Every (method, path) must be served once."""
    from collections import Counter
    from app.main import app
    seen = Counter((m, r.path) for r in app.routes for m in getattr(r, "methods", None) or [])
    dupes = {k: n for k, n in seen.items() if n > 1 and k[1].startswith("/saved")}
    assert not dupes, dupes
    assert ("GET", "/saved/debates") in seen and ("POST", "/saved/debates") in seen


def test_reopen_saved_research_needs_no_api_key(ctx):
    """Regression: the API-key gate ran before the saved-report path, so a user
    without a key configured could not reopen their own saved research."""
    import json as _json
    from app.main import app
    _, hdr, users, db = ctx
    rid = rc.store(db, users["alice"].public_id, "Saved q", "anthropic", final_answer="saved answer",
                   report={"k": 1}, citations=[], confidence=82, telemetry=None)

    def _db():
        yield db
    app.dependency_overrides[get_db] = _db
    try:
        client = TestClient(app)
        r = client.post("/ask-visual", json={"query": "Saved q", "history_id": rid}, headers=hdr["alice"])
        frames = [_json.loads(l[5:]) for l in r.text.splitlines() if l.startswith("data:")]
        assert not any("error" in f for f in frames), frames
        assert frames[-1]["final_answer"] == "saved answer" and frames[-1]["history_id"] == rid
        # someone else's id is refused
        r2 = client.post("/ask-visual", json={"query": "x", "history_id": rid}, headers=hdr["bob"])
        assert r2.status_code == 404
    finally:
        app.dependency_overrides.pop(get_db, None)
