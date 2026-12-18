"""Single source of truth for JWT signing configuration.

Production (ENVIRONMENT=production) refuses to start without a JWT_SECRET of at
least 32 characters. Outside production a missing secret is replaced by a random
per-process value, so tokens are never signed with a publicly known string.
"""
import logging
import os
import secrets

logger = logging.getLogger(__name__)

ALGORITHM = "HS256"
MIN_SECRET_LENGTH = 32


def _load_secret() -> str:
    secret = os.getenv("JWT_SECRET", "")
    is_production = os.getenv("ENVIRONMENT", "").lower() == "production"
    if len(secret) >= MIN_SECRET_LENGTH:
        return secret
    if is_production:
        raise RuntimeError(
            f"JWT_SECRET must be set to at least {MIN_SECRET_LENGTH} characters in production."
        )
    if secret:
        # A configured secret must be honoured even if short: replacing it with a
        # random per-process value would sign everyone out on every restart.
        logger.warning("JWT_SECRET is shorter than %d chars; use a longer one.", MIN_SECRET_LENGTH)
        return secret
    logger.warning(
        "JWT_SECRET missing or shorter than %d chars; using a random per-process secret. "
        "Tokens will not survive a restart.",
        MIN_SECRET_LENGTH,
    )
    return secrets.token_urlsafe(48)


SECRET_KEY = _load_secret()
