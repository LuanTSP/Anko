"""Lista de cartões (com estado e vencimento) e previsão dos próximos dias."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from fsrs import State

from ..core.index import Index
from .filtros import allowed_paths
from .revisoes import CardState, ReviewStore, format_interval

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
