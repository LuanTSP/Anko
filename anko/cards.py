"""Flashcards: histórico de revisões por dispositivo + agendamento FSRS.

Cada instância grava só em ``.anko/reviews/<dispositivo>.jsonl`` (uma linha por
revisão). O estado de cada cartão é reconstruído reproduzindo todas as revisões
de todos os dispositivos em ordem de horário. Como nenhum arquivo é escrito por
duas máquinas, o Syncthing não gera conflitos.
"""

from __future__ import annotations

import json
import os
import threading
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

from fsrs import Card as FsrsCard
from fsrs import Rating, Scheduler, State

from .categorias import em_alguma
from .core.index import Index
from .core.vault import Vault

RATINGS = {1: Rating.Again, 2: Rating.Hard, 3: Rating.Good, 4: Rating.Easy}
RATING_LABELS = {1: "De novo", 2: "Difícil", 3: "Bom", 4: "Fácil"}
LEARN_AHEAD = timedelta(minutes=20)


@dataclass
class ReviewEvent:
    card: str
    rating: int
    ts: datetime
    device: str
    duration_ms: int | None = None


@dataclass
class CardState:
    fsrs: FsrsCard
    reps: int = 0
    lapses: int = 0
    first_review: datetime | None = None
    last_review: datetime | None = None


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


def _parse_ts(value: str) -> datetime:
    dt = datetime.fromisoformat(value)
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def format_interval(delta: timedelta) -> str:
    s = max(0, int(delta.total_seconds()))
    if s < 3600:
        return f"{max(1, round(s / 60))} min"
    if s < 86400:
        return f"{round(s / 3600)} h"
    days = s / 86400
    if days < 30:
        return f"{round(days)} d"
    if days < 365:
        return f"{days / 30:.1f} m".replace(".0 ", " ")
    return f"{days / 365:.1f} a".replace(".0 ", " ")


class ReviewStore:
    def __init__(self, vault: Vault, device: str):
        self.dir = vault.reviews_dir()
        self.device = device
        self.scheduler = Scheduler(enable_fuzzing=False)  # determinístico: o estado é reconstruído
        self._lock = threading.Lock()
        self._key: tuple | None = None
        self._events: list[ReviewEvent] = []
        self._states: dict[str, CardState] = {}

    @property
    def own_file(self) -> Path:
        return self.dir / f"{self.device}.jsonl"

    # ------------------------------------------------------------------ leitura
    def _files_key(self) -> tuple:
        if not self.dir.exists():
            return ()
        out = []
        for p in sorted(self.dir.glob("*.jsonl")):
            if ".sync-conflict-" in p.name:
                continue
            try:
                st = p.stat()
            except FileNotFoundError:
                continue
            out.append((p.name, st.st_mtime_ns, st.st_size))
        return tuple(out)

    def _load(self) -> None:
        key = self._files_key()
        if key == self._key:
            return
        events: list[ReviewEvent] = []
        for name, _, _ in key:
            try:
                lines = (self.dir / name).read_text(encoding="utf-8").splitlines()
            except FileNotFoundError:
                continue
            for line in lines:
                try:
                    d = json.loads(line)
                    rating = int(d["rating"])
                    if rating not in RATINGS:
                        continue
                    events.append(
                        ReviewEvent(
                            str(d["card"]), rating, _parse_ts(d["ts"]), str(d.get("device", name[:-6])), d.get("ms")
                        )
                    )
                except (ValueError, KeyError, TypeError):
                    continue  # linha parcial (sincronização em andamento) ou inválida
        events.sort(key=lambda e: (e.ts, e.device))
        states: dict[str, CardState] = {}
        for ev in events:
            st = states.get(ev.card)
            if st is None:
                st = states[ev.card] = CardState(FsrsCard(card_id=1), first_review=ev.ts)
            prev_state = st.fsrs.state
            st.fsrs, _ = self.scheduler.review_card(st.fsrs, RATINGS[ev.rating], review_datetime=ev.ts)
            st.reps += 1
            if ev.rating == 1 and prev_state == State.Review:
                st.lapses += 1
            st.last_review = ev.ts
        self._events, self._states, self._key = events, states, key

    def states(self) -> dict[str, CardState]:
        with self._lock:
            self._load()
            return self._states

    def events(self) -> list[ReviewEvent]:
        with self._lock:
            self._load()
            return self._events

    # ------------------------------------------------------------------ escrita
    def record(self, card_id: str, rating: int, ts: datetime | None = None, duration_ms: int | None = None) -> None:
        if rating not in RATINGS:
            raise ValueError("Nota de revisão inválida.")
        ts = (ts or datetime.now(UTC)).astimezone(UTC)
        entry = {"card": card_id, "rating": rating, "ts": ts.isoformat(timespec="seconds"), "device": self.device}
        if duration_ms is not None:
            entry["ms"] = int(duration_ms)
        line = json.dumps(entry, ensure_ascii=False) + "\n"
        with self._lock:
            self.dir.mkdir(parents=True, exist_ok=True)
            with open(self.own_file, "a", encoding="utf-8") as fh:
                fh.write(line)
                fh.flush()
                os.fsync(fh.fileno())
            self._key = None  # força recarga

    def preview_intervals(self, card_id: str, now: datetime | None = None) -> dict[int, str]:
        now = now or datetime.now(UTC)
        st = self.states().get(card_id)
        base = st.fsrs if st else FsrsCard(card_id=1)
        out = {}
        for r, rating in RATINGS.items():
            nxt, _ = self.scheduler.review_card(base, rating, review_datetime=now)
            out[r] = format_interval(nxt.due - now)
        return out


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
