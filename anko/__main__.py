"""Inicia o servidor web: python -m anko"""

import uvicorn

from .config import Settings


def main() -> None:
    settings = Settings.from_env()
    settings.validate()
    uvicorn.run("anko.main:create_app", factory=True, host=settings.host, port=settings.port,
                proxy_headers=False, log_level="info")


if __name__ == "__main__":
    main()
