"""Montagem do app FastAPI."""

from __future__ import annotations

import logging
import mimetypes
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import quote

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from .auth.servico import COOKIE, Auth
from .cards.revisoes import ReviewStore
from .config import Settings
from .core.index import Index
from .core.render import Renderer
from .core.vault import Vault
from .core.watcher import VaultWatcher
from .estado import AppState

# a imagem slim não tem /etc/mime.types: sem isto a fonte sai como octet-stream
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("image/svg+xml", ".svg")

log = logging.getLogger("anko")
LOCAL_CLIENTS = {"127.0.0.1", "::1", "testclient"}

# Telas do cliente React: todas recebem o mesmo index.html, e a URL decide a tela no navegador.
TELAS = ("/", "/nova", "/grafo", "/cards", "/cards/todos", "/tags", "/revisar", "/login")
SEM_BUILD = "Cliente web não compilado: rode 'cd web && npm ci && npm run build' (ou use o scripts/dev.sh)."


def _tela(path: str) -> bool:
    return path in TELAS or path.startswith("/nota/")


# img-src https: deixa as notas usarem imagens online (![](https://...)); o site da imagem vê o IP de quem
# abre a nota, mas não a página (o renderizador põe referrerpolicy=no-referrer nelas).
CSP = (
    "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; "
    "script-src 'self'; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; "
    "base-uri 'self'; form-action 'self'"
)


def _check_writable(path: Path) -> None:
    try:
        path.mkdir(parents=True, exist_ok=True)
        probe = path / ".write-test.anko-tmp"
        probe.write_text("ok")
        probe.unlink()
    except OSError as exc:
        raise RuntimeError(
            f"Sem permissão de escrita em {path} ({exc.strerror}). Ajuste PUID/PGID no .env "
            f"ou o dono da pasta no host (ex.: sudo chown -R $(id -u):$(id -g) vault data)."
        ) from exc


def create_app(settings: Settings | None = None) -> FastAPI:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    settings = settings or Settings.from_env()
    settings.validate()
    for d in (settings.data, settings.vault):
        _check_writable(d)

    vault = Vault(settings.vault)
    vault.ensure_layout()
    index = Index(settings.data / "cache.db", vault)
    changes = index.full_sync()
    log.info("Vault %s indexado: %d notas (%d alterações)", vault.root, index.note_count(), changes)

    state = AppState(
        settings=settings,
        vault=vault,
        index=index,
        store=ReviewStore(vault, settings.device),
        renderer=Renderer(),
        auth=Auth(settings),
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if settings.watch:
            state.watcher = VaultWatcher(index, rescan_seconds=settings.rescan_seconds)
            state.watcher.start()
        try:
            yield
        finally:
            if state.watcher:
                state.watcher.stop()
            index.close()

    app = FastAPI(title="Anko", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url="/api/openapi.json")
    app.state.anko = state

    cliente = settings.cliente if settings.cliente and (settings.cliente / "index.html").is_file() else None
    if cliente is None:
        log.warning(SEM_BUILD)

    def local(request: Request) -> bool:
        return (request.client.host if request.client else "") in LOCAL_CLIENTS

    @app.middleware("http")
    async def guard(request: Request, call_next):
        path = request.url.path
        if not settings.auth and not local(request):
            return PlainTextResponse("Instância local: acesso permitido só a partir desta máquina.", 403)
        if request.method == "GET" and _tela(path):
            # o HTML do cliente não tem dados: sem login, o próprio app mostra a tela de entrar
            if cliente is None:
                response = PlainTextResponse(SEM_BUILD, 503)
            else:
                response = FileResponse(cliente / "index.html", headers={"Cache-Control": "no-cache"})
        elif path.startswith("/assets/") or state.auth.is_public(path) or not settings.auth:
            response = await call_next(request)
        elif state.auth.valid_token(request.cookies.get(COOKIE)):
            response = await call_next(request)
        elif path.startswith("/api/"):
            return JSONResponse({"detail": "Não autenticado."}, 401)
        elif request.method != "GET":
            return PlainTextResponse("Não autenticado.", 401)
        else:  # ex.: um anexo aberto direto pelo link
            nxt = path + (f"?{request.url.query}" if request.url.query else "")
            return RedirectResponse(f"/login?next={quote(nxt)}", status_code=303)
        response.headers.setdefault("Content-Security-Policy", CSP)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "same-origin")
        if path.startswith("/assets/"):
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"  # nomes com hash
        return response

    if cliente:
        app.mount("/assets", StaticFiles(directory=cliente / "assets"), name="assets")

    @app.get("/health", include_in_schema=False)
    def health():
        """Público: o Docker e o deploy conferem por aqui."""
        return {"ok": True, "notas": index.note_count()}

    for r in api_routers():
        app.include_router(r)
    from .anexos.api import router as arquivos

    app.include_router(arquivos)
    return app


def api_routers():
    """Routers da API JSON (``/api/*``), um por fatia."""
    from . import eventos
    from .anexos import api as anexos
    from .auth import api as auth
    from .busca import api as busca
    from .cards import api as cards
    from .categorias import api as categorias
    from .explorador import api as explorador
    from .grafo import api as grafo
    from .inicio import api as inicio
    from .notas import api as notas
    from .organizar import api as organizar
    from .tags import api as tags

    mods = (auth, inicio, notas, explorador, busca, categorias, organizar, tags, grafo, cards, eventos)
    return [m.router for m in mods] + [anexos.api]
