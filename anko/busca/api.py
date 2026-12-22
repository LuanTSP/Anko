"""API de busca: ``#tag @categoria texto`` (aproximado), igual em todas as caixas de busca."""

from __future__ import annotations

from fastapi import APIRouter

from ..categorias.servico import ler_consulta
from ..esquemas import nota_ref
from ..estado import Estado
from .esquemas import Consulta, Resultado, ResultadoBusca
from .servico import search_notes

router = APIRouter(prefix="/api/busca", tags=["busca"])


@router.get("", response_model=ResultadoBusca)
def buscar(st: Estado, q: str = ""):
    c = ler_consulta(q)
    res = [] if c.vazia else search_notes(st.index, c.texto, c.tags, categorias=c.categorias)
    return ResultadoBusca(
        consulta=Consulta(texto=c.texto, tags=c.tags, categorias=c.categorias),
        resultados=[Resultado(nota=nota_ref(r.note), trecho=r.snippet, por_titulo=r.by_title) for r in res],
    )
