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

from ..core.vault import Vault

RATINGS = {1: Rating.Again, 2: Rating.Hard, 3: Rating.Good, 4: Rating.Easy}
RATING_LABELS = {1: "De novo", 2: "Difícil", 3: "Bom", 4: "Fácil"}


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
