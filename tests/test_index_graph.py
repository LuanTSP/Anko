import os
import time

from anko.busca.servico import search_notes
from anko.grafo.servico import build_graph, compute_stats, filtrar


def test_index_counts(index):
    assert index.note_count() == 7
    tags = dict(index.tag_counts())
    assert tags["mat"] == 3
    assert tags["mat/calculo"] == 1
    assert "naotag" not in tags
    assert len({c["id"] for c in index.cards()}) == 3


def test_resolve_links_and_backlinks(index):
    calc = index.resolve("cálculo")
    assert calc and calc.path == "notas/Cálculo.md"
    out = dict((t, n.path if n else None) for t, n in index.outgoing(calc.path))
    assert out == {"Transformada de Fourier": "notas/Transformada de Fourier.md", "Limites": None}
    assert [n.title for n in index.incoming(calc.path)] == ["Matemática"]


def test_graph_stats(index):
    g = build_graph(index)
    s = compute_stats(g)
    assert s.notes == 7
    assert s.links == 4  # sem direção: Matemática <-> Álgebra Linear conta uma vez
    assert s.islands == 3
    assert s.largest_island == 4
    assert s.broken == [("notas/Cálculo.md", "Limites")]
    assert [g.nodes[p]["title"] for p in s.orphans] == ["Nota isolada"]
    assert not hasattr(s, "roots") and not hasattr(s, "leaves")  # sem hierarquia


def test_graph_filtrar(index):
    g = build_graph(index)
    paths, edges = filtrar(g, tags=["mat"])
    titulos = {g.nodes[p]["title"] for p in paths}
    assert titulos == {"Matemática", "Cálculo", "Transformada de Fourier", "Álgebra Linear"}
    assert all(a in paths and b in paths for a, b in edges)
    sem_isoladas, _ = filtrar(g, isoladas=False)
    assert "Nota isolada" not in {g.nodes[p]["title"] for p in sem_isoladas}


def test_incremental_update_and_removal(index, vault):
    p = vault.root / "notas" / "Farinha.md"
    p.write_text("# Farinha\nVolta para [[Receitas]] #cozinha\n", encoding="utf-8")
    os.utime(p, (time.time() + 5, time.time() + 5))
    assert index.full_sync() == 1
    assert ("cozinha", 1) in index.tag_counts()
    p.unlink()
    index.update_paths({"notas/Farinha.md"})
    assert index.resolve("Farinha") is None
    assert index.note_count() == 6


def test_conflict_files_are_not_notes(index, vault):
    (vault.root / "notas" / "Farinha.sync-conflict-20261221-101010-ABCDEFG.md").write_text("x", encoding="utf-8")
    index.full_sync()
    assert index.note_count() == 7
    assert vault.conflict_files() == ["notas/Farinha.sync-conflict-20261221-101010-ABCDEFG.md"]


def test_search_fuzzy_fts_and_tags(index):
    titles = [r.note.title for r in search_notes(index, "transformda")]
    assert titles[0] == "Transformada de Fourier"
    assert [r.note.title for r in search_notes(index, "algbra lin")][0] == "Álgebra Linear"  # várias palavras
    assert [r.note.title for r in search_notes(index, "calculo")][0] == "Cálculo"  # sem acento
    assert not [r for r in search_notes(index, "zzzzqq") if r.by_title]
    fts = search_notes(index, "frequências")
    assert any(r.note.title == "Transformada de Fourier" and "<mark>" in r.snippet for r in fts)
    tagged = [r.note.title for r in search_notes(index, "", ["mat"])]
    assert set(tagged) == {"Matemática", "Cálculo", "Transformada de Fourier", "Álgebra Linear"}
    assert search_notes(index, "", ["mat", "sinais"])[0].note.title == "Transformada de Fourier"


def test_fts_snippet_escapes_html(index, vault):
    (vault.root / "notas" / "Html.md").write_text("texto <script>alert(1)</script> palavraunica\n", encoding="utf-8")
    index.full_sync()
    r = search_notes(index, "palavraunica")
    assert r and "<script>" not in r[0].snippet
