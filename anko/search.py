"""Busca de notas: título aproximado (fuzzy) + texto completo (FTS5) + filtro por tags."""

from __future__ import annotations

from dataclasses import dataclass

from rapidfuzz import fuzz, process, utils

from .categorias import em_todas
from .core.index import Index, NoteRow


@dataclass
class Result:
    note: NoteRow
    snippet: str = ""
    by_title: bool = False


def _has_tags(note: NoteRow, tags: list[str]) -> bool:
    return all(any(t == want or t.startswith(want + "/") for t in note.tags) for want in tags)


def search_notes(index: Index, query: str = "", tags: list[str] | None = None,
                 order: str = "title", limit: int = 200, categorias: list[str] | None = None) -> list[Result]:
    """Tags e categorias filtram (todas precisam casar, incluindo filhas); o texto ordena."""
    tags = [t for t in (tags or []) if t]
    categorias = [c for c in (categorias or []) if c]
    notes = {n.path: n for n in index.all_notes(order=order)}
    pool = {p: n for p, n in notes.items()
            if (not tags or _has_tags(n, tags)) and (not categorias or em_todas(p, categorias))}
    query = query.strip()
    if not query:
        return [Result(n) for n in list(pool.values())[:limit]]

    results: list[Result] = []
    seen: set[str] = set()
    choices = {p: f"{n.title} {n.slug}" for p, n in pool.items()}
    for _, score, path in process.extract(query, choices, scorer=fuzz.WRatio,
                                          processor=utils.default_process, limit=20, score_cutoff=75):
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
