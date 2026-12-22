"""Exporta o contrato da API (OpenAPI) para web/openapi.json, de onde o cliente gera os tipos TS.

    .venv/bin/python scripts/openapi.py           # grava
    .venv/bin/python scripts/openapi.py --check   # falha se o arquivo estiver desatualizado

Mudou um esquema ou rota em anko/*/esquemas.py ou api.py? Rode sem --check e versione o arquivo.
"""

from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DESTINO = RAIZ / "web" / "openapi.json"


def gerar() -> str:
    sys.path.insert(0, str(RAIZ))
    from anko.app import create_app
    from anko.config import Settings

    with tempfile.TemporaryDirectory() as tmp:
        t = Path(tmp)
        st = Settings(vault=t / "vault", data=t / "data", host="127.0.0.1", auth=False, watch=False)
        esquema = create_app(st).openapi()
    return json.dumps(esquema, ensure_ascii=False, indent=2, sort_keys=True) + "\n"


def main() -> int:
    texto = gerar()
    if "--check" in sys.argv[1:]:
        if not DESTINO.exists() or DESTINO.read_text(encoding="utf-8") != texto:
            print(
                f"{DESTINO.relative_to(RAIZ)} desatualizado: rode .venv/bin/python scripts/openapi.py", file=sys.stderr
            )
            return 1
        return 0
    DESTINO.parent.mkdir(exist_ok=True)
    DESTINO.write_text(texto, encoding="utf-8")
    print(f"gravado {DESTINO.relative_to(RAIZ)} ({len(json.loads(texto)['paths'])} rotas)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
