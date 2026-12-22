"""Flashcards: a fila de revisão do dia.

Lista e previsão ficam em ``lista.py``; filtros da interface em ``filtros.py``; histórico de
revisões e agendamento FSRS em ``revisoes.py`` (``ReviewStore``).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from fsrs import State

from ..core.index import Index
from .filtros import allowed_paths
from .revisoes import CardState, ReviewStore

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
