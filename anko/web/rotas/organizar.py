"""Organização pelo explorador (menu de contexto e arrastar): respostas JSON ``{ok, erro}``."""

from __future__ import annotations

from pathlib import PurePosixPath

from fastapi import APIRouter, Form, Request
from fastapi.responses import JSONResponse

from ...core.render import note_url
from ...organizar.servico import OrgError, criar_categoria, mover, para_lixeira, renomear_categoria, renomear_nota
from .base import S

router = APIRouter()


def _ok(st, mudadas: set[str], **extra):
    if mudadas:
        st.index.update_paths(mudadas)
    return JSONResponse({"ok": True, **extra}, headers={"HX-Trigger": "arvore-mudou"})


def _erro(msg: str):
    return JSONResponse({"ok": False, "erro": msg}, 400)


def _urls_de(paths) -> list[str]:
    return sorted({note_url(PurePosixPath(p).stem) for p in paths if p.lower().endswith(".md")})


@router.post("/org/pasta")
def org_new_folder(request: Request, pai: str = Form(""), nome: str = Form(...)):
    st = S(request)
    try:
        cat = criar_categoria(st.vault, pai, nome)
    except OrgError as exc:
        return _erro(str(exc))
    return _ok(st, set(), categoria=cat)


@router.post("/org/renomear-pasta")
def org_rename_folder(request: Request, categoria: str = Form(...), nome: str = Form(...)):
    st = S(request)
    try:
        cat, mudadas = renomear_categoria(st.vault, categoria, nome)
    except OrgError as exc:
        return _erro(str(exc))
    return _ok(st, mudadas, categoria=cat)


@router.post("/org/renomear-nota")
def org_rename_note(request: Request, path: str = Form(...), nome: str = Form(...)):
    st = S(request)
    nota = st.index.get_by_path(path)
    try:
        novo_rel, mudadas = renomear_nota(st.index, path, nome)
    except OrgError as exc:
        return _erro(str(exc))
    novo_slug = PurePosixPath(novo_rel).stem
    return _ok(
        st,
        mudadas,
        de=note_url(nota.slug) if nota else "",
        para=note_url(novo_slug),
        titulo=novo_slug,
        path=novo_rel,
        reescritas=len(mudadas - {path, novo_rel}),
    )


@router.post("/org/mover")
def org_move(request: Request, origem: str = Form(...), destino: str = Form("")):
    st = S(request)
    try:
        novo, mudadas = mover(st.vault, origem, destino)
    except OrgError as exc:
        return _erro(str(exc))
    return _ok(st, mudadas, path=novo)


@router.post("/org/apagar")
def org_trash(request: Request, origem: str = Form(...)):
    st = S(request)
    try:
        mudadas = para_lixeira(st.vault, origem)
    except OrgError as exc:
        return _erro(str(exc))
    return _ok(st, mudadas, fechar=_urls_de(mudadas))
