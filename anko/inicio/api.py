"""API do início (painel) e reindexação."""

from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel

from ..estado import Estado
from .esquemas import Inicio
from .servico import resumo

router = APIRouter(prefix="/api", tags=["inicio"])


class Reindexado(BaseModel):
    alteracoes: int


@router.get("/inicio", response_model=Inicio)
def inicio(st: Estado):
    return resumo(st.index, st.vault, st.store, st.graph(), st.settings.new_cards_per_day)


@router.post("/reindexar", response_model=Reindexado)
def reindexar(st: Estado):
    return Reindexado(alteracoes=st.index.full_sync())
