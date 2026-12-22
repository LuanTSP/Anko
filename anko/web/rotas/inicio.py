"""Início (painel) e reindexar."""

from __future__ import annotations

from urllib.parse import quote

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse, RedirectResponse

from ...inicio.servico import resumo
from .base import S, shell

router = APIRouter()


@router.get("/", response_class=HTMLResponse)
def dashboard(request: Request, msg: str | None = None):
    st = S(request)
    dados = resumo(st.index, st.vault, st.store, st.graph(), st.settings.new_cards_per_day)
    return shell(request, "_centro_inicio.html", "_direita_vazia.html", "inicio", "Início", **dados, msg=msg)


@router.post("/reindexar")
def reindex(request: Request):
    n = S(request).index.full_sync()
    return RedirectResponse(f"/?msg={quote(f'Reindexado: {n} alteração(ões).')}", 303)
