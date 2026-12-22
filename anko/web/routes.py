"""Rotas do cliente web.

O cliente principal é uma página única (estilo VS Code): barra de atividades,
explorador, centro e painel direito. ``/``, ``/nota/{slug}``, ``/grafo`` e
``/nova`` devolvem a página inteira numa visita normal e só o centro + o painel
direito (troca fora de banda) quando o htmx pede com ``HX-Target: centro``.
Revisão, tags e a busca antiga continuam com o layout de página separada.
"""

from __future__ import annotations

import hashlib
import json
import re
import zlib
from datetime import datetime
from pathlib import Path, PurePosixPath
from urllib.parse import quote, urlsplit

from fastapi import APIRouter, Form, Query, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.templating import Jinja2Templates
from markupsafe import Markup, escape

from ..auth import COOKIE, SESSION_MAX_AGE
from ..categorias import categoria_de, categorias_aprox, ler_consulta, tags_aprox
from ..cards import ESTADOS, RATING_LABELS, build_queue, due_label, forecast, list_cards
from ..core.index import NoteRow
from ..core.parser import first_heading, is_attachment, mask_code, normalize_tag, parse_note
from ..core.vault import Vault, VaultError
from ..graph import compute_stats, graph_json
from ..organizar import (OrgError, listar_categorias, criar_categoria, mover, para_lixeira, renomear_categoria,
                         renomear_nota)
from ..render import note_url
from ..search import search_notes
from ..tags import TagError, affected, delete_tag, rename_tag

router = APIRouter()
templates = Jinja2Templates(directory=str(Path(__file__).parent / "templates"))
templates.env.filters["note_url"] = note_url
templates.env.filters["q"] = lambda s: quote(str(s), safe="")
templates.env.filters["dt"] = lambda ts: datetime.fromtimestamp(ts).astimezone().strftime("%d/%m/%Y %H:%M")
templates.env.filters["slug"] = lambda path: PurePosixPath(path).stem

STATIC_DIR = Path(__file__).parent / "static"
_asset_hashes: dict[tuple[str, int, int], str] = {}


def asset(path: str) -> str:
    """URL de um arquivo estático com a versão do conteúdo (?v=hash).

    Muda a cada deploy que altera o arquivo, então o navegador nunca mistura
    HTML novo com CSS/JS antigos do cache.
    """
    f = STATIC_DIR / path
    try:
        st = f.stat()
    except OSError:
        return f"/static/{path}"
    key = (path, st.st_mtime_ns, st.st_size)
    if key not in _asset_hashes:
        _asset_hashes[key] = hashlib.sha256(f.read_bytes()).hexdigest()[:12]
    return f"/static/{path}?v={_asset_hashes[key]}"


templates.env.globals["asset"] = asset


def icone(nome: str, classe: str = "") -> Markup:
    """Ícone simbólico do sprite de ``_icones.html`` (incluído uma vez em cada página)."""
    cls = f"icone {classe}".strip()
    return Markup(f'<svg class="{escape(cls)}" aria-hidden="true"><use href="#i-{escape(nome)}"/></svg>')


templates.env.globals["icone"] = icone


def S(request: Request):
    return request.app.state.anko


def page(request: Request, name: str, status: int = 200, **ctx) -> HTMLResponse:
    st = S(request)
    ctx.setdefault("auth_enabled", st.settings.auth)
    ctx.setdefault("device", st.settings.device)
    ctx.setdefault("dev", st.settings.dev)
    return templates.TemplateResponse(request, name, ctx, status_code=status)


def is_htmx(request: Request) -> bool:
    return request.headers.get("HX-Request") == "true"


def is_center_request(request: Request) -> bool:
    """Navegação dentro da página única: só o centro (e o painel direito) mudam."""
    return (
        is_htmx(request)
        and request.headers.get("HX-Target") == "centro"
        and request.headers.get("HX-History-Restore-Request") != "true"
    )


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
# Página única
# --------------------------------------------------------------------------- #
def build_tree(notes: list[NoteRow], categorias: list[str] | None = None) -> list[dict]:
    """Árvore do explorador: as categorias (pastas de ``notas/``, inclusive vazias) e as notas.

    A pasta ``notas/`` em si não aparece; notas fora dela também não.
    """
    root: dict = {"dirs": {}, "notes": [], "path": ""}

    def pasta(cat: str) -> dict:
        node, acc = root, []
        for part in cat.split("/"):
            acc.append(part)
            node = node["dirs"].setdefault(part, {"dirs": {}, "notes": [], "path": "/".join(acc)})
        return node

    for cat in categorias or []:
        pasta(cat)
    for n in notes:
        cat = categoria_de(n.path)
        if cat is None:
            continue
        (pasta(cat) if cat else root)["notes"].append(n)

    def convert(node: dict) -> list[dict]:
        out = [
            {"tipo": "pasta", "nome": name, "path": child["path"], "filhos": convert(child)}
            for name, child in sorted(node["dirs"].items(), key=lambda kv: kv[0].lower())
        ]
        out += [{"tipo": "nota", "nota": n} for n in sorted(node["notes"], key=lambda n: n.slug.lower())]
        return out

    return convert(root)


def versao_arvore(st) -> str:
    """Muda quando o índice muda ou quando surge/some uma pasta (pastas vazias não mexem no índice)."""
    cats = listar_categorias(st.vault)
    return f"{st.index.version}-{zlib.crc32(chr(10).join(cats).encode()):x}"


def arvore_ctx(st) -> dict:
    cats = listar_categorias(st.vault)
    return {"arvore": build_tree(st.index.all_notes(), cats), "versao": versao_arvore(st),
            "obsidian_vault": st.settings.obsidian_vault}


def shell(request: Request, centro: str, direita: str, modo: str, titulo_aba: str, status: int = 200, **ctx):
    """Página inteira numa visita normal; centro + direita numa navegação htmx."""
    st = S(request)
    ctx.update(centro=centro, direita=direita, modo=modo, titulo_pagina=titulo_aba)
    if is_center_request(request):
        resp = page(request, "_parcial.html", **ctx)  # htmx só troca respostas 2xx
        # cabeçalhos HTTP são ASCII: o caminho vai percent-encoded (Cálculo -> C%C3%A1lculo)
        url = quote(request.url.path, safe="/") + (f"?{request.url.query}" if request.url.query else "")
        resp.headers["HX-Push-Url"] = url
        return resp
    ctx.update(arvore_ctx(st))
    return page(request, "shell.html", status, **ctx)


@router.get("/p/explorador", response_class=HTMLResponse)
def explorer(request: Request, q: str = "", v: str = "", poll: int = 0):
    st = S(request)
    if poll and v == versao_arvore(st):
        return Response(status_code=204)  # nada mudou no vault
    c = ler_consulta(q)
    if not c.vazia:
        res = search_notes(st.index, c.texto, c.tags, categorias=c.categorias)
        return page(request, "_explorador_resultados.html", resultados=res, q=q, versao=versao_arvore(st))
    return page(request, "_explorador_arvore.html", q=q, **arvore_ctx(st))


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
# Início (painel)
# --------------------------------------------------------------------------- #
@router.get("/", response_class=HTMLResponse)
def dashboard(request: Request, msg: str | None = None):
    st = S(request)
    graph = st.graph()
    notes = st.index.all_notes(order="recent")
    return shell(
        request, "_centro_inicio.html", "_direita_vazia.html", "inicio", "Início",
        stats=compute_stats(graph), graph=graph,
        queue=build_queue(st.index, st.store, st.settings.new_cards_per_day),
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
        return shell(request, "_centro_nao_encontrada.html", "_direita_vazia.html", "nota",
                     "Não encontrada", 404, slug=slug)
    text = st.vault.read_text(note.path)
    parsed = parse_note(text, note.slug)
    resolve = st.resolver()
    corpo, topicos = st.renderer.render_note(parsed.body, resolve)
    obsidian = (f"obsidian://open?vault={quote(st.settings.obsidian_vault, safe='')}"
                f"&file={quote(note.path[:-3], safe='')}")
    return shell(
        request, "_centro_nota.html", "_direita_topicos.html", "nota", note.title,
        nota=note, parsed=parsed, corpo=corpo, topicos=topicos,
        nivel_min=min((t[0] for t in topicos), default=1),
        tem_titulo=first_heading(mask_code(parsed.body)) is not None,
        pais=st.index.incoming(note.path),
        filhos=st.index.outgoing(note.path),
        n_cartoes=len(st.index.cards_for(note.path)),
        obsidian_url=obsidian,
        criada=bool(criada),
    )


def _new_note_ctx(st, titulo="", pai="", tags="", erro=None, categoria="") -> dict:
    return dict(titulo=titulo, pai=pai, tags=tags, erro=erro, categoria=categoria,
                categorias=listar_categorias(st.vault),
                notas=st.index.all_notes(), todas_tags=st.index.tag_counts())


@router.get("/nova", response_class=HTMLResponse)
def new_note_form(request: Request, titulo: str = "", pai: str = "", categoria: str = ""):
    st = S(request)
    if not categoria and pai:  # nota filha nasce na categoria da mãe
        mae = st.index.resolve(pai)
        categoria = (categoria_de(mae.path) or "") if mae else ""
    return shell(request, "_centro_nova.html", "_direita_vazia.html", "nova", "Nova nota",
                 **_new_note_ctx(st, titulo, pai, categoria=categoria))


@router.post("/nova")
def new_note(request: Request, titulo: str = Form(...), tags: str = Form(""), pai: str = Form(""),
             categoria: str = Form("")):
    st = S(request)
    parent_rel = None
    try:
        if pai.strip():
            parent = st.index.resolve(pai.strip())
            if parent is None:
                raise VaultError(f"Nota pai {pai!r} não encontrada.")
            parent_rel = parent.path
        if titulo.strip() and st.index.resolve(Vault.filename_for(titulo)) is not None:
            # os [[links]] são pelo nome: dois arquivos iguais em pastas diferentes seriam ambíguos
            raise VaultError(f"Já existe uma nota chamada {Vault.filename_for(titulo)!r}.")
        rel = st.vault.create_note(titulo, split_tags(tags), parent_rel, categoria=categoria)
    except VaultError as exc:
        ctx = _new_note_ctx(st, titulo, pai, tags, str(exc), categoria)
        if is_htmx(request):
            return page(request, "_centro_nova.html", **ctx)
        return shell(request, "_centro_nova.html", "_direita_vazia.html", "nova", "Nova nota", 400, **ctx)
    st.index.update_paths({rel} | ({parent_rel} if parent_rel else set()))
    url = note_url(PurePosixPath(rel).stem) + "?criada=1"
    if is_htmx(request):
        return Response(status_code=200, headers={
            "HX-Location": json.dumps({"path": url, "target": "#centro"}),
            "HX-Trigger": "arvore-mudou",
        })
    return RedirectResponse(url, 303)


# --------------------------------------------------------------------------- #
# Organização pelo explorador (menu de contexto e arrastar): respostas JSON
# --------------------------------------------------------------------------- #
def _org_ok(st, mudadas: set[str], **extra):
    if mudadas:
        st.index.update_paths(mudadas)
    return JSONResponse({"ok": True, **extra}, headers={"HX-Trigger": "arvore-mudou"})


def _org_erro(msg: str):
    return JSONResponse({"ok": False, "erro": msg}, 400)


def _urls_de(paths) -> list[str]:
    return sorted({note_url(PurePosixPath(p).stem) for p in paths if p.lower().endswith(".md")})


@router.post("/org/pasta")
def org_new_folder(request: Request, pai: str = Form(""), nome: str = Form(...)):
    st = S(request)
    try:
        cat = criar_categoria(st.vault, pai, nome)
    except OrgError as exc:
        return _org_erro(str(exc))
    return _org_ok(st, set(), categoria=cat)


@router.post("/org/renomear-pasta")
def org_rename_folder(request: Request, categoria: str = Form(...), nome: str = Form(...)):
    st = S(request)
    try:
        cat, mudadas = renomear_categoria(st.vault, categoria, nome)
    except OrgError as exc:
        return _org_erro(str(exc))
    return _org_ok(st, mudadas, categoria=cat)


@router.post("/org/renomear-nota")
def org_rename_note(request: Request, path: str = Form(...), nome: str = Form(...)):
    st = S(request)
    nota = st.index.get_by_path(path)
    try:
        novo_rel, mudadas = renomear_nota(st.index, path, nome)
    except OrgError as exc:
        return _org_erro(str(exc))
    novo_slug = PurePosixPath(novo_rel).stem
    return _org_ok(st, mudadas, de=note_url(nota.slug) if nota else "", para=note_url(novo_slug),
                   titulo=novo_slug, path=novo_rel, reescritas=len(mudadas - {path, novo_rel}))


@router.post("/org/mover")
def org_move(request: Request, origem: str = Form(...), destino: str = Form("")):
    st = S(request)
    try:
        novo, mudadas = mover(st.vault, origem, destino)
    except OrgError as exc:
        return _org_erro(str(exc))
    return _org_ok(st, mudadas, path=novo)


@router.post("/org/apagar")
def org_trash(request: Request, origem: str = Form(...)):
    st = S(request)
    try:
        mudadas = para_lixeira(st.vault, origem)
    except OrgError as exc:
        return _org_erro(str(exc))
    return _org_ok(st, mudadas, fechar=_urls_de(mudadas))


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
def graph_page(request: Request, tag: str = "", q: str = ""):
    if not q and normalize_tag(tag):
        q = "#" + normalize_tag(tag)  # links antigos (?tag=x)
    return shell(request, "_centro_grafo.html", "_direita_grafo.html", "grafo", "Grafo", q=q)


@router.get("/api/grafo")
def graph_api(request: Request, tag: str = "", orfas: int = 1, q: str = ""):
    """``q`` usa a sintaxe da busca: ``#tag`` e ``@categoria`` filtram (o texto só destaca, no JS)."""
    st = S(request)
    c = ler_consulta(q)
    return JSONResponse(graph_json(st.graph(), normalize_tag(tag) or None, hide_orphans=not orfas,
                                   tags=c.tags, categorias=c.categorias))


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
# Cards (aba própria: revisão + todos os cartões)
# --------------------------------------------------------------------------- #
def _card_filters(st, tag: list[str], nota: str, cat: list[str] | None = None):
    """Tags normalizadas, categorias e a nota do filtro (aceita slug ou caminho)."""
    tags = [normalize_tag(t) for t in tag if normalize_tag(t)]
    cats = [c.strip("/") for c in (cat or []) if c.strip("/")]
    note = (st.index.get_by_path(nota) or st.index.resolve(nota)) if nota else None
    return tags, cats, note


def _filters_qs(tags: list[str], nota: str | None, cats: list[str] | None = None, **extra) -> str:
    """Querystring que preserva os filtros ao trocar de visão."""
    pairs = [("tag", t) for t in tags] + [("cat", c) for c in cats or []] + ([("nota", nota)] if nota else [])
    pairs += [(k, v) for k, v in extra.items() if v]
    return "&".join(f"{k}={quote(str(v), safe='')}" for k, v in pairs)


def _card_ctx(request: Request, tags: list[str], note=None, cats: list[str] | None = None) -> dict:
    st = S(request)
    queue = build_queue(st.index, st.store, st.settings.new_cards_per_day, tags=tags,
                        nota=note.path if note else None, categorias=cats)
    card = queue.cards[0] if queue.cards else None
    ctx = {"queue": queue, "card": card, "tags_sel": tags, "cats_sel": cats or [],
           "nota_sel": note.slug if note else "", "labels": RATING_LABELS}
    if card:
        resolve = st.resolver()
        ctx["front"] = st.renderer.render(card.front, resolve)
        ctx["back"] = st.renderer.render(card.back, resolve)
        ctx["intervals"] = st.store.preview_intervals(card.id)
    return ctx


def _cards_panel(request: Request, visao: str, tags: list[str], note, cats: list[str] | None = None) -> dict:
    """Contexto do painel direito e da navegação da aba Cards (resumo, previsão, filtros)."""
    st = S(request)
    slug = note.slug if note else None
    return {
        "visao": visao,
        "todas_tags": st.index.tag_counts(),
        "todas_categorias": listar_categorias(st.vault),
        "tags_sel": tags,
        "cats_sel": cats or [],
        "nota_filtro": note,
        "previsao": forecast(st.index, st.store, tags=tags, nota=note.path if note else None, categorias=cats),
        "qs_filtros": _filters_qs(tags, slug, cats),
        "qs_sem_nota": _filters_qs(tags, None, cats),
        "qs_sem_tags": _filters_qs([], slug, cats),
        "qs_sem_cats": _filters_qs(tags, slug, []),
    }


@router.get("/cards", response_class=HTMLResponse)
def cards_review(request: Request, tag: list[str] = Query(default=[]), nota: str = "",
                 cat: list[str] = Query(default=[])):
    st = S(request)
    tags, cats, note = _card_filters(st, tag, nota, cat)
    ctx = _card_ctx(request, tags, note, cats)
    return shell(request, "_centro_cards_revisar.html", "_direita_cards.html", "cards", "Cards",
                 **{**ctx, **_cards_panel(request, "revisar", tags, note, cats)})


def _somar_digitados(st, tags: list[str], cats: list[str], c) -> tuple[list[str], list[str]]:
    """Soma aos filtros do painel o que foi digitado, trocado pelos nomes parecidos que existem.

    Um termo sem nada parecido fica como está (e não casa com nada), para não virar "tudo".
    """
    f_tags, f_cats = list(tags), list(cats)
    todas_tags = [t for t, _ in st.index.tag_counts()]
    todas_cats = sorted({x for n in st.index.all_notes() if (x := categoria_de(n.path))})
    for t in c.tags:
        f_tags += [x for x in (tags_aprox(t, todas_tags) or [t]) if x not in f_tags]
    for cat in c.categorias:
        f_cats += [x for x in (categorias_aprox(cat, todas_cats) or [cat]) if x not in f_cats]
    return f_tags, f_cats


@router.get("/cards/todos", response_class=HTMLResponse)
def cards_all(request: Request, tag: list[str] = Query(default=[]), nota: str = "",
              cat: list[str] = Query(default=[]), q: str = "", estado: str = ""):
    """``q`` aceita ``#tag`` e ``@categoria`` (somam-se aos filtros do painel) e texto."""
    st = S(request)
    tags, cats, note = _card_filters(st, tag, nota, cat)
    c = ler_consulta(q)
    f_tags, f_cats = _somar_digitados(st, tags, cats, c)
    path = note.path if note else None
    estado = estado if estado in ESTADOS else ""
    cards, contagem = list_cards(st.index, st.store, tags=f_tags, nota=path, q=c.texto, estado=estado,
                                 categorias=f_cats)
    resolve = st.resolver()
    itens = [{"c": c, "front": st.renderer.render(c.front, resolve), "back": st.renderer.render(c.back, resolve),
              "quando": due_label(c.due)} for c in cards]
    ctx = dict(itens=itens, contagem=contagem, estados=ESTADOS, q=q, estado=estado)
    if is_htmx(request) and request.headers.get("HX-Target") == "cards-lista":
        return page(request, "_cards_lista.html", oob=True, **ctx)  # + seletor de estado com as contagens
    queue = build_queue(st.index, st.store, st.settings.new_cards_per_day, tags=tags, nota=path, categorias=cats)
    return shell(request, "_centro_cards_todos.html", "_direita_cards.html", "cards", "Cards",
                 **{**ctx, "queue": queue, **_cards_panel(request, "todos", tags, note, cats)})


@router.post("/cards/responder", response_class=HTMLResponse)
@router.post("/revisar/responder", response_class=HTMLResponse, include_in_schema=False)
def cards_answer(request: Request, card_id: str = Form(...), rating: int = Form(...),
                 tags: str = Form(""), nota: str = Form(""), ms: str = Form(""), cats: str = Form("")):
    st = S(request)
    known = {c["id"] for c in st.index.cards()}
    if card_id in known and rating in RATING_LABELS:
        duration = int(ms) if ms.isdigit() else None
        st.store.record(card_id, rating, duration_ms=duration)
    tag_list, cat_list, note = _card_filters(st, split_tags(tags), nota, [c for c in cats.split("\n") if c])
    ctx = _card_ctx(request, tag_list, note, cat_list)
    # a carta seguinte + o resumo e a previsão do painel direito (fora de banda)
    return page(request, "_cards_resposta.html", oob=True, **ctx,
                previsao=forecast(st.index, st.store, tags=tag_list, nota=note.path if note else None,
                                  categorias=cat_list))


@router.get("/revisar", include_in_schema=False)
def review_redirect(request: Request):
    q = request.url.query
    return RedirectResponse("/cards" + (f"?{q}" if q else ""), 303)
