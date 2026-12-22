"""API do grafo: ``GET /api/grafo?visao=notas&q=#tag @categoria``."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..categorias.servico import ler_consulta
from ..esquemas import ERROS
from ..estado import Estado
from .esquemas import Grafo
from .visoes import VISOES

router = APIRouter(prefix="/api/grafo", tags=["grafo"])


@router.get("", response_model=Grafo, responses=ERROS)
def grafo(st: Estado, visao: str = "notas", q: str = "", isoladas: bool = True):
    """``visao``: uma das chaves de ``grafo.visoes.VISOES``. ``isoladas=false`` esconde notas sem links."""
    fn = VISOES.get(visao)
    if fn is None:
        raise HTTPException(400, f"Visão desconhecida: {visao!r}. Use: {', '.join(VISOES)}.")
    return fn(st, ler_consulta(q), isoladas)
