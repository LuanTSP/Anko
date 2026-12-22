"""Notas: lista antiga (/notas), leitura, nova nota e anexos."""

from __future__ import annotations

import json
from pathlib import PurePosixPath

from fastapi import APIRouter, Form, Query, Request
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse, Response

from ...busca.servico import search_notes
from ...core.parser import is_attachment, normalize_tag
from ...core.render import note_url
from ...core.vault import VaultError
from ...notas.servico import abrir_nota, criar_nota, separar_tags
from ...organizar.servico import listar_categorias
from .base import S, is_htmx, page, shell

router = APIRouter()


@router.get("/notas", response_class=HTMLResponse)
def notes_list(request: Request, q: str = "", tag: list[str] = Query(default=[]), ordem: str = "title"):
    st = S(request)
    tags = [normalize_tag(t) for t in tag if normalize_tag(t)]
    ctx = dict(
        resultados=search_notes(st.index, q, tags, order=ordem),
        q=q,
        tags_sel=tags,
        ordem=ordem,
        todas_tags=st.index.tag_counts(),
        total=st.index.note_count(),
    )
    if is_htmx(request) and request.headers.get("HX-Target") == "resultados":
        return page(request, "_notas_lista.html", **ctx)
    return page(request, "notas.html", **ctx)


@router.get("/nota/{slug:path}", response_class=HTMLResponse)
def note_view(request: Request, slug: str, criada: int = 0):
    st = S(request)
    aberta = abrir_nota(st.index, st.vault, st.renderer, st.resolver(), slug)
    if aberta is None:
        return shell(
            request, "_centro_nao_encontrada.html", "_direita_vazia.html", "nota", "Não encontrada", 404, slug=slug
        )
    return shell(
        request,
        "_centro_nota.html",
        "_direita_topicos.html",
        "nota",
        aberta.nota.title,
        nota=aberta.nota,
        parsed=aberta.parsed,
        corpo=aberta.corpo,
        topicos=aberta.topicos,
        nivel_min=aberta.nivel_min,
        tem_titulo=aberta.tem_titulo,
        criada=bool(criada),
    )


def _nova_ctx(st, titulo="", tags="", erro=None, categoria="") -> dict:
    return dict(
        titulo=titulo,
        tags=tags,
        erro=erro,
        categoria=categoria,
        categorias=listar_categorias(st.vault),
        todas_tags=st.index.tag_counts(),
    )


@router.get("/nova", response_class=HTMLResponse)
def new_note_form(request: Request, titulo: str = "", categoria: str = ""):
    ctx = _nova_ctx(S(request), titulo, categoria=categoria)
    return shell(request, "_centro_nova.html", "_direita_vazia.html", "nova", "Nova nota", **ctx)


@router.post("/nova")
def new_note(request: Request, titulo: str = Form(...), tags: str = Form(""), categoria: str = Form("")):
    st = S(request)
    try:
        rel = criar_nota(st.index, st.vault, titulo, separar_tags(tags), categoria)
    except VaultError as exc:
        ctx = _nova_ctx(st, titulo, tags, str(exc), categoria)
        if is_htmx(request):
            return page(request, "_centro_nova.html", **ctx)
        return shell(request, "_centro_nova.html", "_direita_vazia.html", "nova", "Nova nota", 400, **ctx)
    url = note_url(PurePosixPath(rel).stem) + "?criada=1"
    if is_htmx(request):
        headers = {"HX-Location": json.dumps({"path": url, "target": "#centro"}), "HX-Trigger": "arvore-mudou"}
        return Response(status_code=200, headers=headers)
    return RedirectResponse(url, 303)


@router.get("/arquivo/{name:path}")
def attachment(request: Request, name: str):
    st = S(request)
    if not is_attachment(name):
        return HTMLResponse("Tipo de arquivo não permitido.", 404)
    try:
        path = st.vault.find_attachment(name)
    except VaultError:
        path = None
    if path is None:
        return HTMLResponse("Anexo não encontrado.", 404)
    return FileResponse(path)
