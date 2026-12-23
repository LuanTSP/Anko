import json
from datetime import UTC, datetime, timedelta

from anko.cards.lista import due_label, forecast, list_cards
from anko.cards.revisoes import ReviewStore, format_interval
from anko.cards.servico import build_queue
from anko.core.parser import card_id

T0 = datetime(2026, 12, 1, 12, 0, tzinfo=UTC)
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
    q = build_queue(index, store, 20, tags=["mat"], now=T0)  # só a tag exata: mat/calculo (Cálculo) fica de fora
    assert [c.id for c in q.cards] == [FT]
    q = build_queue(index, store, 20, tags=["mat/calculo"], now=T0)
    assert q.total_cards == 2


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
    for r, dt in [(3, T0), (3, T0 + timedelta(minutes=15)), (4, T0 + timedelta(days=2))]:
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
    now = datetime.now(UTC)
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


def test_note_filter(index, vault):
    store = ReviewStore(vault, "servidor")
    q = build_queue(index, store, 20, nota="notas/Cálculo.md", now=T0)
    assert DERIVADA in [c.id for c in q.cards] and FT not in [c.id for c in q.cards] and q.total_cards == 2
    # tag e nota juntas: interseção
    assert build_queue(index, store, 20, tags=["sinais"], nota="notas/Cálculo.md", now=T0).total_cards == 0


def test_list_cards_states_search_and_counts(index, vault):
    store = ReviewStore(vault, "servidor")
    store.record(DERIVADA, 3, ts=T0)
    later = T0 + timedelta(days=30)  # a derivada já venceu
    todos, contagem = list_cards(index, store, now=later)
    assert contagem == {"todos": 3, "pendentes": 1, "novos": 2, "aprendendo": 1, "revisao": 0}
    assert [c.path for c in todos] == sorted(c.path for c in todos)  # ordem das notas
    pend, _ = list_cards(index, store, estado="pendentes", now=later)
    assert [c.id for c in pend] == [DERIVADA] and pend[0].reps == 1 and pend[0].pendente
    novos, cont = list_cards(index, store, q="frequências", estado="novos", now=later)
    assert [c.id for c in novos] == [FT] and cont["todos"] == 1  # contagem respeita a busca
    assert [c.id for c in list_cards(index, store, q="fourier", now=later)[0]] == [FT]  # busca no título da nota
    assert [c.id for c in list_cards(index, store, q="fourir", now=later)[0]] == [FT]  # aproximado


def test_due_label_and_forecast(index, vault):
    assert due_label(None) == "—"
    assert due_label(T0 + timedelta(hours=2), now=T0) == "em 2 h"
    assert due_label(T0 - timedelta(days=3), now=T0) == "atrasado 3 d"
    assert due_label(T0 + timedelta(seconds=20), now=T0) == "agora"
    store = ReviewStore(vault, "servidor")
    store.record(DERIVADA, 3, ts=T0)
    prev = forecast(index, store, days=7, now=T0)
    assert len(prev) == 7 and prev[0][0] == "hoje" and prev[1][0] == "amanhã"
    assert sum(n for _, n in prev) == 1  # só a derivada tem data; novos ficam de fora
