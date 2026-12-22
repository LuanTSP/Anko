"""Utilitário de instalação: define a senha do cliente web.

    docker compose run --rm anko python -m anko.hashpw

Grava o hash argon2 em <ANKO_DATA>/password.hash (ou só imprime com --print).
"""

from __future__ import annotations

import getpass
import sys

from .auth.servico import hash_password, password_file
from .config import Settings


def main() -> int:
    only_print = "--print" in sys.argv
    pw = getpass.getpass("Nova senha: ")
    if len(pw) < 8:
        print("A senha precisa ter pelo menos 8 caracteres.", file=sys.stderr)
        return 1
    if getpass.getpass("Repita a senha: ") != pw:
        print("As senhas não conferem.", file=sys.stderr)
        return 1
    hashed = hash_password(pw)
    if only_print:
        print(f"ANKO_PASSWORD_HASH='{hashed}'")
        return 0
    settings = Settings.from_env()
    f = password_file(settings)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(hashed + "\n", encoding="utf-8")
    f.chmod(0o600)
    print(f"Senha salva em {f}. Reinicie o serviço: docker compose restart anko")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
