"""Login de usuário único: senha (hash argon2) + cookie de sessão assinado."""

from __future__ import annotations

import secrets
import threading
import time
from pathlib import Path

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from itsdangerous import BadSignature, URLSafeTimedSerializer

from ..config import Settings

COOKIE = "anko_session"
SESSION_MAX_AGE = 30 * 24 * 3600
MAX_FAILURES = 5
FAILURE_WINDOW = 15 * 60
PUBLIC_PREFIXES = ("/login", "/static/", "/health", "/api/auth/")

_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def password_file(settings: Settings) -> Path:
    return settings.data / "password.hash"


def load_password_hash(settings: Settings) -> str:
    if settings.password_hash:
        return settings.password_hash.strip()
    f = password_file(settings)
    return f.read_text(encoding="utf-8").strip() if f.exists() else ""


def load_secret(settings: Settings) -> str:
    if settings.secret_key:
        return settings.secret_key
    f = settings.data / "secret.key"
    if f.exists():
        return f.read_text(encoding="utf-8").strip()
    f.parent.mkdir(parents=True, exist_ok=True)
    key = secrets.token_urlsafe(48)
    f.write_text(key, encoding="utf-8")
    f.chmod(0o600)
    return key


class Auth:
    def __init__(self, settings: Settings):
        self.enabled = settings.auth
        self.cookie_secure = settings.cookie_secure
        self.password_hash = load_password_hash(settings) if self.enabled else ""
        if self.enabled and not self.password_hash:
            raise RuntimeError(
                "Nenhuma senha configurada. Gere uma com:\n"
                "  docker compose run --rm anko python -m anko.hashpw\n"
                "ou defina ANKO_PASSWORD_HASH."
            )
        self.serializer = URLSafeTimedSerializer(load_secret(settings), salt="anko-session")
        self._failures: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def is_public(self, path: str) -> bool:
        return path == "/health" or path.startswith(PUBLIC_PREFIXES)

    def blocked(self, ip: str) -> bool:
        now = time.monotonic()
        with self._lock:
            recent = [t for t in self._failures.get(ip, []) if now - t < FAILURE_WINDOW]
            self._failures[ip] = recent
            return len(recent) >= MAX_FAILURES

    def check_password(self, ip: str, password: str) -> bool:
        try:
            ok = _hasher.verify(self.password_hash, password)
        except (VerificationError, InvalidHashError):
            ok = False
        with self._lock:
            if ok:
                self._failures.pop(ip, None)
            else:
                self._failures.setdefault(ip, []).append(time.monotonic())
        return ok

    def make_token(self) -> str:
        return self.serializer.dumps({"u": 1})

    def valid_token(self, token: str | None) -> bool:
        if not token:
            return False
        try:
            self.serializer.loads(token, max_age=SESSION_MAX_AGE)
            return True
        except BadSignature:
            return False
