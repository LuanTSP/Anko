"""API de tags: listar, prévia das notas afetadas, renomear (com subtags) e apagar."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, HTTPException

from ..esquemas import ERROS, NotaRef, TagContagem, nota_ref
from ..estado import Estado
from .esquemas import Alteradas, ApagarTag, RenomearTag
from .servico import TagError, affected, delete_tag, rename_tag

router = APIRouter(prefix="/api/tags", tags=["tags"])


@router.get("", response_model=list[TagContagem])
def listar(st: Estado):
    return [TagContagem(tag=t, n=n) for t, n in st.index.tag_counts()]


@router.get("/afetadas", response_model=list[NotaRef])
def afetadas(tag: str, st: Estado, acao: Literal["renomear", "apagar"] = "renomear"):
    """Notas que a ação mudaria (as duas mexem só na tag exata; ``acao`` fica por compatibilidade)."""
    notas = [st.index.get_by_path(p) for p in affected(st.index, tag)]
    return [nota_ref(n) for n in notas if n]


@router.post("/renomear", response_model=Alteradas, responses=ERROS)
def renomear(dados: RenomearTag, st: Estado):
    try:
        return Alteradas(alteradas=len(rename_tag(st.index, dados.tag, dados.novo)))
    except TagError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/apagar", response_model=Alteradas, responses=ERROS)
def apagar(dados: ApagarTag, st: Estado):
    try:
        return Alteradas(alteradas=len(delete_tag(st.index, dados.tag)))
    except TagError as exc:
        raise HTTPException(400, str(exc)) from exc
