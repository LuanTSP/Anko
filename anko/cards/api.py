"""API de cards. Filtros comuns: ``tag`` e ``cat`` (repetíveis, qualquer um casa), ``nota`` (slug ou caminho)."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response

from ..categorias.servico import ler_consulta
from ..esquemas import ERROS
from ..estado import AppState, Estado
from .esquemas import CardItem, Carta, DiaPrevisao, Fila, ListaCards, Resposta, ResumoFila
from .filtros import resolver_filtros, somar_digitados
from .lista import ESTADOS, due_label, forecast, list_cards
from .servico import build_queue

router = APIRouter(prefix="/api/cards", tags=["cards"])

Lista = Annotated[list[str], Query()]


def _filtros(st: AppState, tag: list[str], cat: list[str], nota: str):
    tags, cats, note = resolver_filtros(st.index, tag, nota, cat)
    return tags, cats, (note.path if note else None)


@router.get("/fila", response_model=Fila)
def fila(st: Estado, tag: Lista = [], cat: Lista = [], nota: str = ""):  # noqa: B006
    tags, cats, path = _filtros(st, tag, cat, nota)
    q = build_queue(st.index, st.store, st.settings.new_cards_per_day, tags=tags, nota=path, categorias=cats)
    resumo = ResumoFila.da_fila(q)
    carta = None
    if q.cards:
        c, resolve = q.cards[0], st.resolver()
        carta = Carta(
            id=c.id,
            path=c.path,
            titulo=c.title,
            tipo=c.kind,
            frente_html=st.renderer.render(c.front, resolve),
            verso_html=st.renderer.render(c.back, resolve),
            intervalos=st.store.preview_intervals(c.id),
        )
    return Fila(resumo=resumo, carta=carta)


@router.get("", response_model=ListaCards, responses=ERROS)
def listar(st: Estado, tag: Lista = [], cat: Lista = [], nota: str = "", q: str = "", estado: str = ""):  # noqa: B006
    """``q`` aceita ``#tag`` e ``@categoria`` (somam-se aos filtros) e texto; ``estado``: pendentes, novos,
    aprendendo, revisao."""
    if estado and estado not in ESTADOS:
        raise HTTPException(400, f"Estado desconhecido: {estado!r}.")
    tags, cats, path = _filtros(st, tag, cat, nota)
    c = ler_consulta(q)
    f_tags, f_cats = somar_digitados(st.index, tags, cats, c)
    cards, contagem = list_cards(
        st.index, st.store, tags=f_tags, nota=path, q=c.texto, estado=estado, categorias=f_cats
    )
    resolve = st.resolver()
    itens = [
        CardItem(
            id=x.id,
            path=x.path,
            titulo=x.title,
            frente=x.front,
            verso=x.back,
            frente_html=st.renderer.render(x.front, resolve),
            verso_html=st.renderer.render(x.back, resolve),
            linha=x.line,
            estado=x.estado,
            pendente=x.pendente,
            vence=x.due,
            quando=due_label(x.due),
            repeticoes=x.reps,
            lapsos=x.lapses,
        )
        for x in cards
    ]
    return ListaCards(cards=itens, contagem=contagem)


@router.get("/previsao", response_model=list[DiaPrevisao])
def previsao(st: Estado, tag: Lista = [], cat: Lista = [], nota: str = ""):  # noqa: B006
    tags, cats, path = _filtros(st, tag, cat, nota)
    return [DiaPrevisao(rotulo=r, n=n) for r, n in forecast(st.index, st.store, tags=tags, nota=path, categorias=cats)]


@router.post("/responder", status_code=204, responses=ERROS)
def responder(dados: Resposta, st: Estado):
    if dados.card_id not in {c["id"] for c in st.index.cards()}:
        raise HTTPException(404, "Cartão não encontrado.")
    st.store.record(dados.card_id, dados.nota, duration_ms=dados.ms)
    return Response(status_code=204)
