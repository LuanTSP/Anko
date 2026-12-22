"""Inicia o servidor web: python -m anko"""

from pathlib import Path

import uvicorn

from .config import Settings


def main() -> None:
    settings = Settings.from_env()
    settings.validate()
    dev = {}
    if settings.dev:
        # reinicia ao mudar código Python; templates e estáticos não precisam (o navegador
        # recarrega sozinho pelo /dev/versao)
        dev = {"reload": True, "reload_dirs": [str(Path(__file__).parent)]}
    uvicorn.run(
        "anko.app:create_app",
        factory=True,
        host=settings.host,
        port=settings.port,
        proxy_headers=False,
        log_level="info",
        # conexões SSE (/api/eventos) não terminam sozinhas: sem limite, reiniciar e parar
        # esperariam por elas indefinidamente
        timeout_graceful_shutdown=2,
        **dev,
    )


if __name__ == "__main__":
    main()
