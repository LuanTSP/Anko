"""Rotas do cliente web."""

from __future__ import annotations

import re
from datetime import datetime
from pathlib import Path, PurePosixPath
from urllib.parse import quote, urlsplit

from fastapi import APIRouter, Form, Query, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from fastapi.templating import Jinja2Templates

from ..auth import COOKIE, SESSION_MAX_AGE
from ..cards import RATING_LABELS, build_queue
from ..core.parser import first_heading, is_attachment, mask_code, normalize_tag, parse_note
from ..core.vault import VaultError
from ..graph import compute_stats, graph_json
from ..render import note_url
from ..search import search_notes
from ..tags import TagError, affected, delete_tag, rename_tag

router = APIRouter()
templates = Jinja2Templates(directory=str(Path(__file__).parent / "templates"))
templates.env.filters["note_url"] = note_url
templates.env.filters["q"] = lambda s: quote(str(s), safe="")
templates.env.filters["dt"] = lambda ts: datetime.fromtimestamp(ts).astimezone().strftime("%d/%m/%Y %H:%M")
templates.env.filters["slug"] = lambda path: PurePosixPath(path).stem


def S(request: Request):
    return request.app.state.anko


def page(request: Request, name: str, status: int = 200, **ctx) -> HTMLResponse:
    st = S(request)
    ctx.setdefault("auth_enabled", st.settings.auth)
    ctx.setdefault("device", st.settings.device)
    return templates.TemplateResponse(request, name, ctx, status_code=status)


def is_htmx(request: Request) -> bool:
    return request.headers.get("HX-Request") == "true"


def split_tags(raw: str) -> list[str]:
    return [normalize_tag(t) for t in re.split(r"[,\s]+", raw or "") if normalize_tag(t)]


def safe_next(nxt: str | None) -> str:
    if not nxt:
        return "/"
    parts = urlsplit(nxt)
    if parts.scheme or parts.netloc or not nxt.startswith("/") or nxt.startswith("//"):
        return "/"
    return nxt


# --------------------------------------------------------------------------- #
# Saúde e login
# --------------------------------------------------------------------------- #
@router.get("/health")
def health(request: Request):
    return {"ok": True, "notas": S(request).index.note_count()}


@router.get("/login", response_class=HTMLResponse)
def login_form(request: Request, next: str = "/"):
    if not S(request).settings.auth:
        return RedirectResponse("/", 303)
    return page(request, "login.html", next=safe_next(next), erro=None)


@router.post("/login")
def login(request: Request, senha: str = Form(...), next: str = Form("/")):
    st = S(request)
    if not st.settings.auth:
        return RedirectResponse("/", 303)
    ip = request.client.host if request.client else "?"
    if st.auth.blocked(ip):
        return page(request, "login.html", 429, next=safe_next(next),
                    erro="Muitas tentativas. Aguarde 15 minutos.")
    if not st.auth.check_password(ip, senha):
        return page(request, "login.html", 401, next=safe_next(next), erro="Senha incorreta.")
    resp = RedirectResponse(safe_next(next), 303)
    resp.set_cookie(COOKIE, st.auth.make_token(), max_age=SESSION_MAX_AGE, httponly=True,
                    samesite="lax", secure=st.settings.cookie_secure)
    return resp


@router.post("/sair")
def logout():
    resp = RedirectResponse("/login", 303)
    resp.delete_cookie(COOKIE)
    return resp


# --------------------------------------------------------------------------- #
# Painel
# --------------------------------------------------------------------------- #
@router.get("/", response_class=HTMLResponse)
def dashboard(request: Request, msg: str | None = None):
    st = S(request)
    graph = st.graph()
    stats = compute_stats(graph)
    queue = build_queue(st.index, st.store, st.settings.new_cards_per_day)
    notes = st.index.all_notes(order="recent")
    return page(
        request, "painel.html",
        stats=stats, graph=graph, queue=queue,
        recentes=notes[:8],
        com_erro=[n for n in notes if n.error],
        conflitos=st.vault.conflict_files(),
        tags=sorted(st.index.tag_counts(), key=lambda t: -t[1])[:15],
        msg=msg,
    )


@router.post("/reindexar")
def reindex(request: Request):
    n = S(request).index.full_sync()
    return RedirectResponse(f"/?msg={quote(f'Reindexado: {n} alteração(ões).')}", 303)


# --------------------------------------------------------------------------- #
# Notas
# --------------------------------------------------------------------------- #
@router.get("/notas", response_class=HTMLResponse)
def notes_list(request: Request, q: str = "", tag: list[str] = Query(default=[]), ordem: str = "title"):
    st = S(request)
    tags = [normalize_tag(t) for t in tag if normalize_tag(t)]
    results = search_notes(st.index, q, tags, order=ordem)
    ctx = dict(resultados=results, q=q, tags_sel=tags, ordem=ordem,
               todas_tags=st.index.tag_counts(), total=st.index.note_count())
    if is_htmx(request) and request.headers.get("HX-Target") == "resultados":
        return page(request, "_notas_lista.html", **ctx)
    return page(request, "notas.html", **ctx)


@router.get("/nota/{slug:path}", response_class=HTMLResponse)
def note_view(request: Request, slug: str, criada: int = 0):
    st = S(request)
    note = st.index.resolve(slug)
    if note is None:
        return page(request, "nao_encontrada.html", 404, slug=slug)
    text = st.vault.read_text(note.path)
    parsed = parse_note(text, note.slug)
    states = st.store.states()
    cards = [
        {"row": c, "state": states.get(c["id"]),
         "front": st.renderer.render(c["front"], st.resolver()),
         "back": st.renderer.render(c["back"], st.resolver())}
        for c in st.index.cards_for(note.path)
    ]
    file_no_ext = note.path[:-3]
    obsidian = f"obsidian://open?vault={quote(st.settings.obsidian_vault, safe='')}&file={quote(file_no_ext, safe='')}"
    return page(
        request, "nota.html",
        nota=note, parsed=parsed,
        corpo=st.renderer.render(parsed.body, st.resolver()),
        tem_titulo=first_heading(mask_code(parsed.body)) is not None,
        pais=st.index.incoming(note.path),
        filhos=st.index.outgoing(note.path),
        cartoes=cards,
        obsidian_url=obsidian,
        criada=bool(criada),
    )


@router.get("/nova", response_class=HTMLResponse)
def new_note_form(request: Request, titulo: str = "", pai: str = ""):
    st = S(request)
    return page(request, "nova.html", titulo=titulo, pai=pai, tags="", erro=None,
                notas=st.index.all_notes(), todas_tags=st.index.tag_counts())


@router.post("/nova")
def new_note(request: Request, titulo: str = Form(...), tags: str = Form(""), pai: str = Form("")):
    st = S(request)
    parent_rel = None
    try:
        if pai.strip():
            parent = st.index.resolve(pai.strip())
            if parent is None:
                raise VaultError(f"Nota pai {pai!r} não encontrada.")
            parent_rel = parent.path
        rel = st.vault.create_note(titulo, split_tags(tags), parent_rel)
    except VaultError as exc:
        return page(request, "nova.html", 400, titulo=titulo, pai=pai, tags=tags, erro=str(exc),
                    notas=st.index.all_notes(), todas_tags=st.index.tag_counts())
    st.index.update_paths({rel} | ({parent_rel} if parent_rel else set()))
    return RedirectResponse(note_url(PurePosixPath(rel).stem) + "?criada=1", 303)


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


# --------------------------------------------------------------------------- #
# Grafo
# --------------------------------------------------------------------------- #
@router.get("/grafo", response_class=HTMLResponse)
def graph_page(request: Request, tag: str = ""):
    st = S(request)
    return page(request, "grafo.html", tag=normalize_tag(tag), todas_tags=st.index.tag_counts())


@router.get("/api/grafo")
def graph_api(request: Request, tag: str = "", orfas: int = 1):
    st = S(request)
    return JSONResponse(graph_json(st.graph(), normalize_tag(tag) or None, hide_orphans=not orfas))


# --------------------------------------------------------------------------- #
# Tags
# --------------------------------------------------------------------------- #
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
    return RedirectResponse(f"/tags?msg={quote(f'#{tag} → #{normalize_tag(novo)}: {len(changed)} nota(s) alterada(s).')}", 303)


@router.post("/tags/apagar")
def tag_delete(request: Request, tag: str = Form(...)):
    try:
        changed = delete_tag(S(request).index, tag)
    except TagError as exc:
        return RedirectResponse(f"/tags?erro={quote(str(exc))}", 303)
    return RedirectResponse(f"/tags?msg={quote(f'#{tag} apagada de {len(changed)} nota(s).')}", 303)


# --------------------------------------------------------------------------- #
# Revisão
# --------------------------------------------------------------------------- #
def _card_ctx(request: Request, tags: list[str]) -> dict:
    st = S(request)
    queue = build_queue(st.index, st.store, st.settings.new_cards_per_day, tags=tags)
    card = queue.cards[0] if queue.cards else None
    ctx = {"queue": queue, "card": card, "tags_sel": tags, "labels": RATING_LABELS}
    if card:
        resolve = st.resolver()
        ctx["front"] = st.renderer.render(card.front, resolve)
        ctx["back"] = st.renderer.render(card.back, resolve)
        ctx["intervals"] = st.store.preview_intervals(card.id)
    return ctx


@router.get("/revisar", response_class=HTMLResponse)
def review_page(request: Request, tag: list[str] = Query(default=[])):
    tags = [normalize_tag(t) for t in tag if normalize_tag(t)]
    return page(request, "revisar.html", todas_tags=S(request).index.tag_counts(), **_card_ctx(request, tags))


@router.post("/revisar/responder", response_class=HTMLResponse)
def review_answer(request: Request, card_id: str = Form(...), rating: int = Form(...),
                  tags: str = Form(""), ms: str = Form("")):
    st = S(request)
    known = {c["id"] for c in st.index.cards()}
    if card_id in known and rating in RATING_LABELS:
        duration = int(ms) if ms.isdigit() else None
        st.store.record(card_id, rating, duration_ms=duration)
    return page(request, "_carta.html", **_card_ctx(request, split_tags(tags)))
