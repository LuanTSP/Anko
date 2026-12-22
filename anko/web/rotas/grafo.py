"""Grafo: a tela e o JSON que o grafo.js consome."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse, JSONResponse

from ...categorias.servico import ler_consulta
from ...core.parser import normalize_tag
from ...grafo.servico import graph_json
from .base import S, shell

router = APIRouter()


@router.get("/grafo", response_class=HTMLResponse)
def graph_page(request: Request, tag: str = "", q: str = ""):
    if not q and normalize_tag(tag):
        q = "#" + normalize_tag(tag)  # links antigos (?tag=x)
    return shell(request, "_centro_grafo.html", "_direita_grafo.html", "grafo", "Grafo", q=q)


@router.get("/p/grafo-dados")
def graph_api(request: Request, tag: str = "", orfas: int = 1, q: str = ""):
    """``q`` usa a sintaxe da busca: ``#tag`` e ``@categoria`` filtram (o texto só destaca, no JS)."""
    c = ler_consulta(q)
    dados = graph_json(
        S(request).graph(), normalize_tag(tag) or None, hide_orphans=not orfas, tags=c.tags, categorias=c.categorias
    )
    return JSONResponse(dados)
