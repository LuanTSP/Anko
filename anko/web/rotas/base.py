"""Base das rotas HTML do cliente antigo (htmx + Jinja), que sai na fase 4 da refatoração.

O cliente é uma página única (estilo VS Code): barra de atividades, explorador, centro e painel
direito. As telas devolvem a página inteira numa visita normal e só o centro + o painel direito
(troca fora de banda) quando o htmx pede com ``HX-Target: centro``.
"""

from __future__ import annotations

import hashlib
from datetime import datetime
from pathlib import Path, PurePosixPath
from urllib.parse import quote, urlsplit

from fastapi import Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates
from markupsafe import Markup, escape

from ...core.render import note_url
from ...explorador.servico import arvore

WEB_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = WEB_DIR / "static"

templates = Jinja2Templates(directory=str(WEB_DIR / "templates"))
templates.env.filters["note_url"] = note_url
templates.env.filters["q"] = lambda s: quote(str(s), safe="")
templates.env.filters["dt"] = lambda ts: datetime.fromtimestamp(ts).astimezone().strftime("%d/%m/%Y %H:%M")
templates.env.filters["slug"] = lambda path: PurePosixPath(path).stem

_asset_hashes: dict[tuple[str, int, int], str] = {}


def asset(path: str) -> str:
    """URL de um arquivo estático com a versão do conteúdo (?v=hash).

    Muda a cada deploy que altera o arquivo, então o navegador nunca mistura
    HTML novo com CSS/JS antigos do cache.
    """
    f = STATIC_DIR / path
    try:
        st = f.stat()
    except OSError:
        return f"/static/{path}"
    key = (path, st.st_mtime_ns, st.st_size)
    if key not in _asset_hashes:
        _asset_hashes[key] = hashlib.sha256(f.read_bytes()).hexdigest()[:12]
    return f"/static/{path}?v={_asset_hashes[key]}"


def icone(nome: str, classe: str = "") -> Markup:
    """Ícone simbólico do sprite de ``_icones.html`` (incluído uma vez em cada página)."""
    cls = f"icone {classe}".strip()
    return Markup(f'<svg class="{escape(cls)}" aria-hidden="true"><use href="#i-{escape(nome)}"/></svg>')


templates.env.globals["asset"] = asset
templates.env.globals["icone"] = icone


def S(request: Request):
    """Estado do app (``AppState`` em ``anko/app.py``)."""
    return request.app.state.anko


def page(request: Request, name: str, status: int = 200, **ctx) -> HTMLResponse:
    st = S(request)
    ctx.setdefault("auth_enabled", st.settings.auth)
    ctx.setdefault("device", st.settings.device)
    ctx.setdefault("dev", st.settings.dev)
    return templates.TemplateResponse(request, name, ctx, status_code=status)


def is_htmx(request: Request) -> bool:
    return request.headers.get("HX-Request") == "true"


def is_center_request(request: Request) -> bool:
    """Navegação dentro da página única: só o centro (e o painel direito) mudam."""
    return (
        is_htmx(request)
        and request.headers.get("HX-Target") == "centro"
        and request.headers.get("HX-History-Restore-Request") != "true"
    )


def safe_next(nxt: str | None) -> str:
    if not nxt:
        return "/"
    parts = urlsplit(nxt)
    if parts.scheme or parts.netloc or not nxt.startswith("/") or nxt.startswith("//"):
        return "/"
    return nxt


def arvore_ctx(st) -> dict:
    tree, versao = arvore(st.index, st.vault)
    return {"arvore": tree, "versao": versao}


def shell(request: Request, centro: str, direita: str, modo: str, titulo_aba: str, status: int = 200, **ctx):
    """Página inteira numa visita normal; centro + direita numa navegação htmx."""
    st = S(request)
    ctx.update(centro=centro, direita=direita, modo=modo, titulo_pagina=titulo_aba)
    if is_center_request(request):
        resp = page(request, "_parcial.html", **ctx)  # htmx só troca respostas 2xx
        # cabeçalhos HTTP são ASCII: o caminho vai percent-encoded (Cálculo -> C%C3%A1lculo)
        url = quote(request.url.path, safe="/") + (f"?{request.url.query}" if request.url.query else "")
        resp.headers["HX-Push-Url"] = url
        return resp
    ctx.update(arvore_ctx(st))
    return page(request, "shell.html", status, **ctx)
