"""Busca de notas: título aproximado (``casa_texto``) + texto completo (FTS5) + filtro por tags/categorias."""

from __future__ import annotations

from dataclasses import dataclass

from rapidfuzz import fuzz, utils

from ..categorias.servico import casa_texto, em_todas, tem_tag
from ..core.index import Index, NoteRow


@dataclass
class Result:
    note: NoteRow
    snippet: str = ""
    by_title: bool = False


def _has_tags(note: NoteRow, tags: list[str]) -> bool:
    return all(tem_tag(note.tags, want) for want in tags)


def search_notes(
    index: Index,
    query: str = "",
    tags: list[str] | None = None,
    order: str = "title",
    limit: int = 200,
    categorias: list[str] | None = None,
) -> list[Result]:
    """Tags e categorias filtram (todas precisam casar; tag aproximada, categoria com as filhas); o texto ordena."""
    tags = [t for t in (tags or []) if t]
    categorias = [c for c in (categorias or []) if c]
    notes = {n.path: n for n in index.all_notes(order=order)}
    pool = {
        p: n
        for p, n in notes.items()
        if (not tags or _has_tags(n, tags)) and (not categorias or em_todas(p, categorias))
    }
    query = query.strip()
    if not query:
        return [Result(n) for n in list(pool.values())[:limit]]

    results: list[Result] = []
    seen: set[str] = set()
    # título: cada palavra casa (aproximado) com o nome; os mais parecidos primeiro
    por_titulo = [p for p, n in pool.items() if casa_texto(query, f"{n.title} {n.slug}")]
    por_titulo.sort(key=lambda p: -fuzz.WRatio(query, pool[p].title, processor=utils.default_process))
    for path in por_titulo:
        results.append(Result(pool[path], by_title=True))
        seen.add(path)
    for path, snippet in index.fts(query, limit=limit):
        if path in pool and path not in seen:
            results.append(Result(pool[path], snippet=snippet))
            seen.add(path)
        elif path in seen:
            for r in results:
                if r.note.path == path and not r.snippet:
                    r.snippet = snippet
    return results[:limit]
