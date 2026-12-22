"""Flashcards: fila de revisão do dia, lista de cartões, previsão e filtros da interface.

O histórico de revisões e o agendamento FSRS ficam em ``revisoes.py`` (``ReviewStore``).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from fsrs import State

from ..categorias.servico import categoria_de, categorias_aprox, em_alguma, tags_aprox
from ..core.index import Index
from ..core.parser import normalize_tag
from .revisoes import CardState, ReviewStore, format_interval

LEARN_AHEAD = timedelta(minutes=20)


@dataclass
class QueueCard:
    id: str
    path: str
    title: str
    front: str
    back: str
    state: CardState | None
    kind: str  # "revisão" | "novo" | "aprendendo"


@dataclass
class Queue:
    cards: list[QueueCard]
    due: int
    new: int
    learning_ahead: int
    reviewed_today: int
    new_today: int
    total_cards: int
    new_limit_left: int


def allowed_paths(
    index: Index, tags: list[str] | None = None, nota: str | None = None, categorias: list[str] | None = None
) -> set[str] | None:
    """Notas cujos cards entram no filtro; None = todas.

    Tags: qualquer uma das marcadas (inclui subtags). Categorias: qualquer uma das marcadas
    (inclui subcategorias). Tags e categorias juntas: a nota precisa passar nos dois.
    """
    allowed: set[str] | None = None
    if tags:
        allowed = set()
        for t in tags:
            allowed.update(index.paths_with_tag(t, include_children=True))
    if categorias:
        base = allowed if allowed is not None else {n.path for n in index.all_notes()}
        allowed = {p for p in base if em_alguma(p, categorias)}
    if nota:
        allowed = {nota} if allowed is None else allowed & {nota}
    return allowed


def build_queue(
    index: Index,
    store: ReviewStore,
    new_per_day: int,
    tags: list[str] | None = None,
    now: datetime | None = None,
    nota: str | None = None,
    categorias: list[str] | None = None,
) -> Queue:
    now = now or datetime.now(UTC)
    today = now.astimezone().date()
    states = store.states()
    allowed = allowed_paths(index, tags, nota, categorias)

    seen: set[str] = set()
    due, new, ahead = [], [], []
    total = 0
    for row in index.cards():
        if row["id"] in seen:
            continue
        seen.add(row["id"])
        if allowed is not None and row["path"] not in allowed:
            continue
        total += 1
        st = states.get(row["id"])
        qc = QueueCard(row["id"], row["path"], row["title"], row["front"], row["back"], st, "novo")
        if st is None:
            new.append(qc)
        elif st.fsrs.due <= now:
            qc.kind = "revisão" if st.fsrs.state == State.Review else "aprendendo"
            due.append(qc)
        elif st.fsrs.state != State.Review and st.fsrs.due <= now + LEARN_AHEAD:
            qc.kind = "aprendendo"
            ahead.append(qc)

    new_today = sum(1 for s in states.values() if s.first_review and s.first_review.astimezone().date() == today)
    reviewed_today = sum(1 for e in store.events() if e.ts.astimezone().date() == today)
    new_left = max(0, new_per_day - new_today)
    due.sort(key=lambda c: c.state.fsrs.due)
    ahead.sort(key=lambda c: c.state.fsrs.due)
    queue_cards = due + new[:new_left]
    if not queue_cards:
        queue_cards = ahead
    return Queue(
        cards=queue_cards,
        due=len(due),
        new=min(len(new), new_left),
        learning_ahead=len(ahead),
        reviewed_today=reviewed_today,
        new_today=new_today,
        total_cards=total,
        new_limit_left=new_left,
    )


# --------------------------------------------------------------------------- #
# Visão geral (aba Cards)
# --------------------------------------------------------------------------- #
ESTADOS = {
    "pendentes": "Pendentes",
    "novos": "Novos",
    "aprendendo": "Aprendendo",
    "revisao": "Em revisão",
}


@dataclass
class CardInfo:
    id: str
    path: str
    title: str
    front: str
    back: str
    line: int
    state: CardState | None
    estado: str  # "novo" | "aprendendo" | "revisão"
    pendente: bool  # vencido agora
    due: datetime | None

    @property
    def reps(self) -> int:
        return self.state.reps if self.state else 0

    @property
    def lapses(self) -> int:
        return self.state.lapses if self.state else 0


def due_label(due: datetime | None, now: datetime | None = None) -> str:
    """Quando o cartão volta: "agora", "atrasado 3 d", "em 2 h"; novos não têm data."""
    if due is None:
        return "—"
    now = now or datetime.now(UTC)
    delta = due - now
    if abs(delta.total_seconds()) < 60:
        return "agora"
    if delta.total_seconds() < 0:
        return "atrasado " + format_interval(-delta)
    return "em " + format_interval(delta)


def list_cards(
    index: Index,
    store: ReviewStore,
    tags: list[str] | None = None,
    nota: str | None = None,
    categorias: list[str] | None = None,
    q: str = "",
    estado: str = "",
    now: datetime | None = None,
) -> tuple[list[CardInfo], dict[str, int]]:
    """Todos os cartões (filtrados), na ordem das notas, e a contagem por estado.

    A contagem considera tags/nota/busca, mas não o filtro de estado, para que os
    números do seletor mostrem quantos há em cada um.
    """
    now = now or datetime.now(UTC)
    states = store.states()
    allowed = allowed_paths(index, tags, nota, categorias)
    termos = [t for t in q.casefold().split() if t]
    seen: set[str] = set()
    todos: list[CardInfo] = []
    for row in index.cards():
        if row["id"] in seen:
            continue
        seen.add(row["id"])
        if allowed is not None and row["path"] not in allowed:
            continue
        if termos:
            texto = f"{row['front']}\n{row['back']}\n{row['title']}".casefold()
            if not all(t in texto for t in termos):
                continue
        st = states.get(row["id"])
        if st is None:
            info = CardInfo(
                row["id"], row["path"], row["title"], row["front"], row["back"], row["line"], None, "novo", False, None
            )
        else:
            nome = "revisão" if st.fsrs.state == State.Review else "aprendendo"
            info = CardInfo(
                row["id"],
                row["path"],
                row["title"],
                row["front"],
                row["back"],
                row["line"],
                st,
                nome,
                st.fsrs.due <= now,
                st.fsrs.due,
            )
        todos.append(info)

    contagem = {
        "todos": len(todos),
        "pendentes": sum(1 for c in todos if c.pendente),
        "novos": sum(1 for c in todos if c.estado == "novo"),
        "aprendendo": sum(1 for c in todos if c.estado == "aprendendo"),
        "revisao": sum(1 for c in todos if c.estado == "revisão"),
    }
    filtro = {
        "pendentes": lambda c: c.pendente,
        "novos": lambda c: c.estado == "novo",
        "aprendendo": lambda c: c.estado == "aprendendo",
        "revisao": lambda c: c.estado == "revisão",
    }.get(estado)
    lista = [c for c in todos if filtro(c)] if filtro else todos
    if estado == "pendentes":
        lista.sort(key=lambda c: c.due)  # os mais atrasados primeiro
    return lista, contagem


def forecast(
    index: Index,
    store: ReviewStore,
    days: int = 7,
    tags: list[str] | None = None,
    nota: str | None = None,
    categorias: list[str] | None = None,
    now: datetime | None = None,
) -> list[tuple[str, int]]:
    """Cartões que vencem em cada um dos próximos dias (atrasados contam em "hoje")."""
    now = now or datetime.now(UTC)
    today = now.astimezone().date()
    states = store.states()
    allowed = allowed_paths(index, tags, nota, categorias)
    counts = [0] * days
    seen: set[str] = set()
    for row in index.cards():
        if row["id"] in seen or (allowed is not None and row["path"] not in allowed):
            continue
        seen.add(row["id"])
        st = states.get(row["id"])
        if st is None:
            continue
        offset = max(0, (st.fsrs.due.astimezone().date() - today).days)
        if offset < days:
            counts[offset] += 1
    nomes = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"]
    out = []
    for i, n in enumerate(counts):
        if i == 0:
            rotulo = "hoje"
        elif i == 1:
            rotulo = "amanhã"
        else:
            d = today + timedelta(days=i)
            rotulo = f"{nomes[d.weekday()]} {d.day:02d}/{d.month:02d}"
        out.append((rotulo, n))
    return out


# --------------------------------------------------------------------------- #
# Filtros vindos da interface
# --------------------------------------------------------------------------- #
def resolver_filtros(index: Index, tag: list[str], nota: str, cat: list[str] | None = None):
    """Tags normalizadas, categorias e a nota do filtro (aceita slug ou caminho)."""
    tags = [normalize_tag(t) for t in tag if normalize_tag(t)]
    cats = [c.strip("/") for c in (cat or []) if c.strip("/")]
    note = (index.get_by_path(nota) or index.resolve(nota)) if nota else None
    return tags, cats, note


def somar_digitados(index: Index, tags: list[str], cats: list[str], consulta) -> tuple[list[str], list[str]]:
    """Soma aos filtros do painel o ``#tag``/``@categoria`` digitado, trocado pelos nomes parecidos que existem.

    Um termo sem nada parecido fica como está (e não casa com nada), para não virar "tudo".
    """
    f_tags, f_cats = list(tags), list(cats)
    todas_tags = [t for t, _ in index.tag_counts()]
    todas_cats = sorted({x for n in index.all_notes() if (x := categoria_de(n.path))})
    for t in consulta.tags:
        f_tags += [x for x in (tags_aprox(t, todas_tags) or [t]) if x not in f_tags]
    for c in consulta.categorias:
        f_cats += [x for x in (categorias_aprox(c, todas_cats) or [c]) if x not in f_cats]
    return f_tags, f_cats
