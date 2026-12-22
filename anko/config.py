"""Configuração lida de variáveis de ambiente (prefixo ANKO_)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

LOOPBACK_HOSTS = {"127.0.0.1", "::1", "localhost"}
# build do cliente React (npm run build em web/); usado quando ANKO_CLIENTE não é dado
CLIENTE_PADRAO = Path(__file__).resolve().parent.parent / "web" / "dist"


def _bool(value: str | None, default: bool) -> bool:
    if value is None or value == "":
        return default
    return value.strip().lower() in {"1", "true", "yes", "sim", "on"}


@dataclass
class Settings:
    vault: Path = Path("/vault")
    data: Path = Path("/data")
    device: str = "servidor"
    host: str = "0.0.0.0"
    port: int = 8080
    auth: bool = True
    password_hash: str = ""
    secret_key: str = ""
    cookie_secure: bool = False
    new_cards_per_day: int = 20
    rescan_seconds: int = 300
    watch: bool = True
    dev: bool = False  # recarga automática (servidor e navegador); só local
    cliente: Path | None = None  # web/dist do cliente React; None = só o cliente antigo (htmx)

    @classmethod
    def from_env(cls, env: dict[str, str] | None = None) -> Settings:
        e = os.environ if env is None else env
        g = lambda k, d="": e.get(f"ANKO_{k}", d)  # noqa: E731
        return cls(
            vault=Path(g("VAULT", "/vault")),
            data=Path(g("DATA", "/data")),
            device=g("DEVICE", "servidor") or "servidor",
            host=g("HOST", "0.0.0.0") or "0.0.0.0",
            port=int(g("PORT", "8080") or 8080),
            auth=_bool(g("AUTH"), True),
            password_hash=g("PASSWORD_HASH"),
            secret_key=g("SECRET_KEY"),
            cookie_secure=_bool(g("COOKIE_SECURE"), False),
            new_cards_per_day=int(g("NEW_CARDS_PER_DAY", "20") or 20),
            rescan_seconds=int(g("RESCAN_SECONDS", "300") or 300),
            watch=_bool(g("WATCH"), True),
            dev=_bool(g("DEV"), False),
            cliente=Path(g("CLIENTE")) if g("CLIENTE") else (CLIENTE_PADRAO if CLIENTE_PADRAO.is_dir() else None),
        )

    def validate(self) -> None:
        """Falha cedo em configurações inseguras ou incoerentes."""
        if not self.device.replace("-", "").replace("_", "").isalnum():
            raise ValueError("ANKO_DEVICE deve conter apenas letras, números, '-' ou '_'.")
        if self.dev and self.host not in LOOPBACK_HOSTS:
            raise ValueError("ANKO_DEV=true só é permitido com ANKO_HOST=127.0.0.1.")
        if not self.auth and self.host not in LOOPBACK_HOSTS:
            raise ValueError(
                "ANKO_AUTH=false só é permitido com ANKO_HOST=127.0.0.1 "
                "(instância local). Ative o login ou restrinja o bind."
            )
