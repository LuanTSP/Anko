import json
from datetime import datetime, timedelta, timezone

from anko.cards import ReviewStore, build_queue, format_interval
from anko.core.parser import card_id

T0 = datetime(2026, 12, 1, 12, 0, tzinfo=timezone.utc)
DERIVADA = card_id("O que é uma derivada?")
FT = card_id("O que a FT decompõe?")


def test_new_cards_queue_and_limit(index, vault):
    store = ReviewStore(vault, "servidor")
    q = build_queue(index, store, new_per_day=2, now=T0)
    assert q.total_cards == 3 and q.new == 2 and q.due == 0
    assert all(c.kind == "novo" for c in q.cards)


def test_tag_filter(index, vault):
    store = ReviewStore(vault, "servidor")
    q = build_queue(index, store, 20, tags=["sinais"], now=T0)
    assert [c.id for c in q.cards] == [FT]
    q = build_queue(index, store, 20, tags=["mat"], now=T0)  # inclui mat/calculo
    assert q.total_cards == 3


def test_review_schedules_and_logs_per_device(index, vault):
    store = ReviewStore(vault, "servidor")
    store.record(DERIVADA, 3, ts=T0)
    line = json.loads((vault.root / ".anko/reviews/servidor.jsonl").read_text().splitlines()[0])
    assert line["card"] == DERIVADA and line["rating"] == 3 and line["device"] == "servidor"
    st = store.states()[DERIVADA]
    assert st.reps == 1 and st.fsrs.due > T0
    # logo depois não está vencido: só aparece como "aprendendo" (adiantado) se a fila estiver vazia
    soon = build_queue(index, store, 0, now=T0 + timedelta(seconds=30))
    assert soon.due == 0 and soon.learning_ahead == 1 and soon.cards[0].kind == "aprendendo"
    assert DERIVADA not in [c.id for c in build_queue(index, store, 20, now=T0 + timedelta(seconds=30)).cards]
    later = build_queue(index, store, 0, now=st.fsrs.due + timedelta(seconds=1))
    assert later.cards[0].id == DERIVADA


def test_merge_logs_from_two_devices_in_time_order(index, vault):
    pc = ReviewStore(vault, "pc")
    srv = ReviewStore(vault, "servidor")
    srv.record(DERIVADA, 3, ts=T0)
    pc.record(DERIVADA, 3, ts=T0 + timedelta(minutes=15))
    srv.record(DERIVADA, 4, ts=T0 + timedelta(days=2))

    sequential = ReviewStore(vault, "x")
    sequential.dir = vault.root / "seq"
    sequential.dir.mkdir()
    for i, (r, dt) in enumerate([(3, T0), (3, T0 + timedelta(minutes=15)), (4, T0 + timedelta(days=2))]):
        sequential.record(DERIVADA, r, ts=dt)

    a = ReviewStore(vault, "outro").states()[DERIVADA]
    b = sequential.states()[DERIVADA]
    assert a.reps == 3
    assert a.fsrs.due == b.fsrs.due and a.fsrs.stability == b.fsrs.stability
    assert (vault.root / ".anko/reviews/pc.jsonl").exists()
    assert (vault.root / ".anko/reviews/servidor.jsonl").exists()


def test_corrupt_lines_are_ignored(index, vault):
    f = vault.root / ".anko/reviews/pc.jsonl"
    f.write_text('{"card": "x", "rating": 3, "ts": "2026-12-01T12:00:00+00:00"}\n{"card": "y", "rat', encoding="utf-8")
    store = ReviewStore(vault, "servidor")
    assert list(store.states()) == ["x"]


def test_new_today_counts_against_limit(index, vault):
    store = ReviewStore(vault, "servidor")
    now = datetime.now(timezone.utc)
    store.record(DERIVADA, 3, ts=now)
    q = build_queue(index, store, new_per_day=1, now=now)
    assert q.new_today == 1 and q.new == 0


def test_preview_intervals_and_format(vault):
    store = ReviewStore(vault, "servidor")
    iv = store.preview_intervals("novo", now=T0)
    assert set(iv) == {1, 2, 3, 4}
    assert format_interval(timedelta(minutes=10)) == "10 min"
    assert format_interval(timedelta(days=3)) == "3 d"
    assert format_interval(timedelta(days=60)) == "2 m"
