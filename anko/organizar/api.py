"""API de organização pelo explorador. Toda mudança reindexa os arquivos tocados."""

from __future__ import annotations

from pathlib import PurePosixPath

from fastapi import APIRouter, HTTPException

from ..esquemas import ERROS
from ..estado import AppState, Estado
from .esquemas import (
    Apagado,
    Apagar,
    Mover,
    Movido,
    NotaRenomeada,
    NovaPasta,
    PastaResultado,
    RenomearNota,
    RenomearPasta,
)
from .servico import OrgError, criar_categoria, mover, para_lixeira, renomear_categoria, renomear_nota

router = APIRouter(prefix="/api/organizar", tags=["organizar"], responses=ERROS)


def _aplicar(st: AppState, mudadas: set[str]) -> None:
    if mudadas:
        st.index.update_paths(mudadas)


def _erro(exc: OrgError) -> HTTPException:
    return HTTPException(400, str(exc))


@router.post("/pasta", response_model=PastaResultado)
def nova_pasta(dados: NovaPasta, st: Estado):
    try:
        return PastaResultado(categoria=criar_categoria(st.vault, dados.pai, dados.nome))
    except OrgError as exc:
        raise _erro(exc) from exc


@router.post("/renomear-pasta", response_model=PastaResultado)
def renomear_pasta(dados: RenomearPasta, st: Estado):
    try:
        cat, mudadas = renomear_categoria(st.vault, dados.categoria, dados.nome)
    except OrgError as exc:
        raise _erro(exc) from exc
    _aplicar(st, mudadas)
    return PastaResultado(categoria=cat)


@router.post("/renomear-nota", response_model=NotaRenomeada)
def renomear(dados: RenomearNota, st: Estado):
    try:
        novo, mudadas = renomear_nota(st.index, dados.path, dados.nome)
    except OrgError as exc:
        raise _erro(exc) from exc
    _aplicar(st, mudadas)
    return NotaRenomeada(
        slug_antigo=PurePosixPath(dados.path).stem,
        slug=PurePosixPath(novo).stem,
        path=novo,
        reescritas=len(mudadas - {dados.path, novo}),
    )


@router.post("/mover", response_model=Movido)
def mover_item(dados: Mover, st: Estado):
    try:
        novo, mudadas = mover(st.vault, dados.origem, dados.destino)
    except OrgError as exc:
        raise _erro(exc) from exc
    _aplicar(st, mudadas)
    return Movido(path=novo)


@router.post("/apagar", response_model=Apagado)
def apagar(dados: Apagar, st: Estado):
    try:
        mudadas = para_lixeira(st.vault, dados.origem)
    except OrgError as exc:
        raise _erro(exc) from exc
    _aplicar(st, mudadas)
    return Apagado(slugs=sorted({PurePosixPath(p).stem for p in mudadas if p.lower().endswith(".md")}))
