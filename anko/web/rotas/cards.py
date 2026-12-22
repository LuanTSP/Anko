"""Cards (aba própria): revisão, todos os cartões e responder."""

from __future__ import annotations

from urllib.parse import quote

from fastapi import APIRouter, Form, Query, Request
from fastapi.responses import HTMLResponse, RedirectResponse

from ...cards.revisoes import RATING_LABELS
from ...cards.servico import (
    ESTADOS,
    build_queue,
    due_label,
    forecast,
    list_cards,
    resolver_filtros,
    somar_digitados,
)
from ...categorias.servico import ler_consulta
from ...notas.servico import separar_tags
from ...organizar.servico import listar_categorias
from .base import S, is_htmx, page, shell

router = APIRouter()


def _filters_qs(tags: list[str], nota: str | None, cats: list[str] | None = None, **extra) -> str:
    """Querystring que preserva os filtros ao trocar de visão."""
    pairs = [("tag", t) for t in tags] + [("cat", c) for c in cats or []] + ([("nota", nota)] if nota else [])
    pairs += [(k, v) for k, v in extra.items() if v]
    return "&".join(f"{k}={quote(str(v), safe='')}" for k, v in pairs)


def _card_ctx(request: Request, tags: list[str], note=None, cats: list[str] | None = None) -> dict:
    st = S(request)
    nota = note.path if note else None
    queue = build_queue(st.index, st.store, st.settings.new_cards_per_day, tags=tags, nota=nota, categorias=cats)
    card = queue.cards[0] if queue.cards else None
    ctx = {
        "queue": queue,
        "card": card,
        "tags_sel": tags,
        "cats_sel": cats or [],
        "nota_sel": note.slug if note else "",
        "labels": RATING_LABELS,
    }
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
def cards_review(
    request: Request, tag: list[str] = Query(default=[]), nota: str = "", cat: list[str] = Query(default=[])
):
    tags, cats, note = resolver_filtros(S(request).index, tag, nota, cat)
    ctx = {**_card_ctx(request, tags, note, cats), **_cards_panel(request, "revisar", tags, note, cats)}
    return shell(request, "_centro_cards_revisar.html", "_direita_cards.html", "cards", "Cards", **ctx)


@router.get("/cards/todos", response_class=HTMLResponse)
def cards_all(
    request: Request,
    tag: list[str] = Query(default=[]),
    nota: str = "",
    cat: list[str] = Query(default=[]),
    q: str = "",
    estado: str = "",
):
    """``q`` aceita ``#tag`` e ``@categoria`` (somam-se aos filtros do painel) e texto."""
    st = S(request)
    tags, cats, note = resolver_filtros(st.index, tag, nota, cat)
    c = ler_consulta(q)
    f_tags, f_cats = somar_digitados(st.index, tags, cats, c)
    path = note.path if note else None
    estado = estado if estado in ESTADOS else ""
    cards, contagem = list_cards(
        st.index, st.store, tags=f_tags, nota=path, q=c.texto, estado=estado, categorias=f_cats
    )
    resolve = st.resolver()
    itens = [
        {
            "c": card,
            "front": st.renderer.render(card.front, resolve),
            "back": st.renderer.render(card.back, resolve),
            "quando": due_label(card.due),
        }
        for card in cards
    ]
    ctx = dict(itens=itens, contagem=contagem, estados=ESTADOS, q=q, estado=estado)
    if is_htmx(request) and request.headers.get("HX-Target") == "cards-lista":
        return page(request, "_cards_lista.html", oob=True, **ctx)  # + seletor de estado com as contagens
    queue = build_queue(st.index, st.store, st.settings.new_cards_per_day, tags=tags, nota=path, categorias=cats)
    ctx = {**ctx, "queue": queue, **_cards_panel(request, "todos", tags, note, cats)}
    return shell(request, "_centro_cards_todos.html", "_direita_cards.html", "cards", "Cards", **ctx)


@router.post("/cards/responder", response_class=HTMLResponse)
@router.post("/revisar/responder", response_class=HTMLResponse, include_in_schema=False)
def cards_answer(
    request: Request,
    card_id: str = Form(...),
    rating: int = Form(...),
    tags: str = Form(""),
    nota: str = Form(""),
    ms: str = Form(""),
    cats: str = Form(""),
):
    st = S(request)
    known = {c["id"] for c in st.index.cards()}
    if card_id in known and rating in RATING_LABELS:
        duration = int(ms) if ms.isdigit() else None
        st.store.record(card_id, rating, duration_ms=duration)
    cat_list = [c for c in cats.split("\n") if c]
    tag_list, cat_list, note = resolver_filtros(st.index, separar_tags(tags), nota, cat_list)
    ctx = _card_ctx(request, tag_list, note, cat_list)
    previsao = forecast(st.index, st.store, tags=tag_list, nota=note.path if note else None, categorias=cat_list)
    # a carta seguinte + o resumo e a previsão do painel direito (fora de banda)
    return page(request, "_cards_resposta.html", oob=True, **ctx, previsao=previsao)


@router.get("/revisar", include_in_schema=False)
def review_redirect(request: Request):
    q = request.url.query
    return RedirectResponse("/cards" + (f"?{q}" if q else ""), 303)
