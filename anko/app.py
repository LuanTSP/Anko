"""Montagem do app FastAPI."""

from __future__ import annotations

import logging
import mimetypes
import time
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import quote

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, RedirectResponse, Response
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
WEB_DIR = Path(__file__).parent / "web"
LOCAL_CLIENTS = {"127.0.0.1", "::1", "testclient"}

# Telas do cliente React (a URL decide a tela no navegador). Com o cookie COOKIE_LEGADO, as mesmas
# URLs servem o cliente antigo (htmx) até a fase 4 da refatoração: /legado liga, /legado/sair desliga.
TELAS = ("/", "/nova", "/grafo", "/cards", "/cards/todos", "/tags", "/revisar", "/login")
COOKIE_LEGADO = "anko_cliente"


def _tela(path: str) -> bool:
    return path in TELAS or path.startswith("/nota/")


CSP = (
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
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

    def pagina_do_cliente(request: Request) -> bool:
        return (
            cliente is not None
            and request.method == "GET"
            and _tela(request.url.path)
            and request.cookies.get(COOKIE_LEGADO) != "legado"
        )

    @app.middleware("http")
    async def guard(request: Request, call_next):
        path = request.url.path
        if pagina_do_cliente(request) or path.startswith(("/assets/", "/legado")):
            # o HTML e os arquivos do cliente não têm dados: sem login, o app mostra a tela de entrar
            if not settings.auth and (request.client.host if request.client else "") not in LOCAL_CLIENTS:
                return PlainTextResponse("Instância local: acesso permitido só a partir desta máquina.", 403)
            if pagina_do_cliente(request):
                response = FileResponse(cliente / "index.html", headers={"Cache-Control": "no-cache"})
            else:
                response = await call_next(request)
            response.headers.setdefault("Content-Security-Policy", CSP)
            response.headers.setdefault("X-Content-Type-Options", "nosniff")
            if path.startswith("/assets/"):
                response.headers["Cache-Control"] = "public, max-age=31536000, immutable"  # nomes com hash
            return response
        if not settings.auth:
            client = request.client.host if request.client else ""
            if client not in LOCAL_CLIENTS:
                return PlainTextResponse("Instância local: acesso permitido só a partir desta máquina.", 403)
        elif not (state.auth.is_public(path) or state.auth.valid_token(request.cookies.get(COOKIE))):
            if path.startswith("/api/"):
                return JSONResponse({"detail": "Não autenticado."}, 401)
            if request.headers.get("HX-Request"):
                return Response(status_code=401, headers={"HX-Redirect": "/login"})
            if request.method != "GET":
                return PlainTextResponse("Não autenticado.", 401)
            nxt = path + (f"?{request.url.query}" if request.url.query else "")
            return RedirectResponse(f"/login?next={quote(nxt)}", status_code=303)
        response = await call_next(request)
        response.headers.setdefault("Content-Security-Policy", CSP)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "same-origin")
        if path.startswith("/static/"):
            # Com ?v=hash o conteúdo nunca muda naquela URL; sem versão, sempre revalida (ETag).
            versioned = "v=" in request.url.query
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable" if versioned else "no-cache"
        return response

    app.mount("/static", StaticFiles(directory=WEB_DIR / "static"), name="static")
    if cliente:
        app.mount("/assets", StaticFiles(directory=cliente / "assets"), name="assets")

    @app.get("/legado", include_in_schema=False)
    def ligar_legado():
        """Usa o cliente antigo (htmx) neste navegador; sai na fase 4."""
        r = RedirectResponse("/", 303)
        r.set_cookie(COOKIE_LEGADO, "legado", max_age=30 * 24 * 3600, samesite="lax")
        return r

    @app.get("/legado/sair", include_in_schema=False)
    def desligar_legado():
        r = RedirectResponse("/", 303)
        r.delete_cookie(COOKIE_LEGADO)
        return r

    if settings.dev:
        boot = f"{time.time_ns():x}"  # muda a cada reinício (código Python alterado)

        @app.get("/dev/versao", include_in_schema=False)
        def dev_version():
            """Versão dos arquivos do cliente web; o js/dev.js recarrega a página quando muda."""
            mtimes = [p.stat().st_mtime_ns for p in WEB_DIR.rglob("*") if p.is_file()]
            return PlainTextResponse(f"{boot}-{max(mtimes, default=0):x}", headers={"Cache-Control": "no-store"})

    for r in api_routers():
        app.include_router(r)
    from .web.rotas import router as legado  # cliente antigo (htmx), fora do OpenAPI; sai na fase 4

    app.include_router(legado, include_in_schema=False)
    return app


def api_routers():
    """Routers da API JSON (``/api/*``), um por fatia."""
    from . import eventos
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
    return [m.router for m in mods]
