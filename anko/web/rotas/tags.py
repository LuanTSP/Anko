"""Tags em massa: listar, prévia, renomear e apagar."""

from __future__ import annotations

from urllib.parse import quote

from fastapi import APIRouter, Form, Request
from fastapi.responses import HTMLResponse, RedirectResponse

from ...core.parser import normalize_tag
from ...tags.servico import TagError, affected, delete_tag, rename_tag
from .base import S, page

router = APIRouter()


@router.get("/tags", response_class=HTMLResponse)
def tags_page(request: Request, msg: str | None = None, erro: str | None = None):
    return page(request, "tags.html", tags=S(request).index.tag_counts(), msg=msg, erro=erro)


@router.get("/tags/previa", response_class=HTMLResponse)
def tag_preview(request: Request, tag: str, acao: str = "renomear"):
    st = S(request)
    paths = affected(st.index, tag, include_children=(acao == "renomear"))
    notes = [st.index.get_by_path(p) for p in paths]
    return page(request, "_tag_previa.html", notas=[n for n in notes if n], acao=acao, tag=tag)


@router.post("/tags/renomear")
def tag_rename(request: Request, tag: str = Form(...), novo: str = Form(...)):
    try:
        changed = rename_tag(S(request).index, tag, novo)
    except TagError as exc:
        return RedirectResponse(f"/tags?erro={quote(str(exc))}", 303)
    msg = f"#{tag} → #{normalize_tag(novo)}: {len(changed)} nota(s) alterada(s)."
    return RedirectResponse(f"/tags?msg={quote(msg)}", 303)


@router.post("/tags/apagar")
def tag_delete(request: Request, tag: str = Form(...)):
    try:
        changed = delete_tag(S(request).index, tag)
    except TagError as exc:
        return RedirectResponse(f"/tags?erro={quote(str(exc))}", 303)
    return RedirectResponse(f"/tags?msg={quote(f'#{tag} apagada de {len(changed)} nota(s).')}", 303)
