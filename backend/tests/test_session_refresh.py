"""Login must work across sites with cookies blocked: the refresh token comes
back in the body, and it alone (as a Bearer header) renews the session."""
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import get_db
from app.models.user import Base
from app.routes.auth import decode_token, router


@pytest.fixture()
def client():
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
    return TestClient(app)


PW = "Correct-Horse-9-Battery!"


def test_register_and_login_return_refresh_token_that_renews_without_cookies(client):
    r = client.post("/auth/register", json={"email": "a@t.local", "username": "alice", "password": PW})
    assert r.status_code == 200, r.text
    assert decode_token(r.json()["refresh_token"], "refresh")

    r = client.post("/auth/login", json={"email": "a@t.local", "password": PW, "remember": True})
    assert r.status_code == 200, r.text
    rt = r.json()["refresh_token"]
    assert decode_token(rt, "refresh")["rem"] is True

    client.cookies.clear()  # simulate a browser blocking the cross-site cookie
    r = client.post("/auth/refresh", headers={"Authorization": f"Bearer {rt}"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert decode_token(body["access_token"], "access")
    assert decode_token(body["refresh_token"], "refresh")["rem"] is True  # 30-day session kept


def test_refresh_without_any_token_is_401(client):
    client.cookies.clear()
    assert client.post("/auth/refresh").status_code == 401
