"""Explorador: árvore ou resultados da busca (``#tag @categoria texto``)."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse, Response

from ...busca.servico import search_notes
from ...categorias.servico import ler_consulta
from ...explorador.servico import versao_arvore
from .base import S, arvore_ctx, page

router = APIRouter()


@router.get("/p/explorador", response_class=HTMLResponse)
def explorer(request: Request, q: str = "", v: str = "", poll: int = 0):
    st = S(request)
    if poll and v == versao_arvore(st.index, st.vault):
        return Response(status_code=204)  # nada mudou no vault
    c = ler_consulta(q)
    if not c.vazia:
        res = search_notes(st.index, c.texto, c.tags, categorias=c.categorias)
        versao = versao_arvore(st.index, st.vault)
        return page(request, "_explorador_resultados.html", resultados=res, q=q, versao=versao)
    return page(request, "_explorador_arvore.html", q=q, **arvore_ctx(st))
