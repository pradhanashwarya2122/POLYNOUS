import importlib

import pytest


@pytest.fixture(autouse=True)
def _restore_config():
    yield
    import app.jwt_config as cfg
    importlib.reload(cfg)  # back to the conftest environment


def _reload(monkeypatch, secret, env):
    monkeypatch.setenv("JWT_SECRET", secret) if secret is not None else monkeypatch.delenv("JWT_SECRET", raising=False)
    monkeypatch.setenv("ENVIRONMENT", env)
    import app.jwt_config as cfg
    return importlib.reload(cfg)


def test_production_refuses_missing_secret(monkeypatch):
    with pytest.raises(RuntimeError):
        _reload(monkeypatch, None, "production")


def test_production_refuses_short_secret(monkeypatch):
    with pytest.raises(RuntimeError):
        _reload(monkeypatch, "short", "production")


def test_dev_missing_secret_is_random_not_a_known_default(monkeypatch):
    a = _reload(monkeypatch, None, "development").SECRET_KEY
    b = _reload(monkeypatch, None, "development").SECRET_KEY
    assert a != b
    for known in ("change-this-in-production", "change-this-in-production-64-chars-min", "polynous-secret-key"):
        assert a != known


def test_strong_secret_is_used(monkeypatch):
    s = "y" * 40
    assert _reload(monkeypatch, s, "production").SECRET_KEY == s


def test_auth_and_middleware_share_one_secret():
    from app.middleware import auth_middleware
    from app.routes import auth, oauth
    assert auth_middleware.SECRET_KEY == auth.SECRET_KEY == oauth.SECRET_KEY
