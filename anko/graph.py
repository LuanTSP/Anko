"""Grafo direcional das notas (pai -> filho) e estatísticas da teia."""

from __future__ import annotations

from dataclasses import dataclass, field

from .categorias import categoria_de, em_todas
from .core.index import Index


@dataclass
class GraphStats:
    notes: int = 0
    links: int = 0
    broken: list[tuple[str, str]] = field(default_factory=list)  # (nota_origem, alvo)
    islands: int = 0
    orphans: list[str] = field(default_factory=list)
    roots: list[str] = field(default_factory=list)
    leaves: list[str] = field(default_factory=list)
    largest_island: int = 0


@dataclass
class Graph:
    nodes: dict[str, dict]  # path -> {title, tags}
    edges: set[tuple[str, str]]
    broken: list[tuple[str, str]]
    component: dict[str, int]


def _components(nodes: list[str], edges: set[tuple[str, str]]) -> dict[str, int]:
    """Componentes fracamente conexos (union-find)."""
    parent = {n: n for n in nodes}

    def find(x: str) -> str:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a, b in edges:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
    comp: dict[str, int] = {}
    # numera componentes do maior para o menor
    groups: dict[str, list[str]] = {}
    for n in nodes:
        groups.setdefault(find(n), []).append(n)
    for i, (_, members) in enumerate(sorted(groups.items(), key=lambda kv: (-len(kv[1]), kv[0]))):
        for m in members:
            comp[m] = i
    return comp


def build_graph(index: Index) -> Graph:
    notes = index.all_notes()
    nodes = {n.path: {"title": n.title, "tags": n.tags} for n in notes}
    smap = index.slug_map()
    edges: set[tuple[str, str]] = set()
    broken: list[tuple[str, str]] = []
    for src, target_lc, target in index.all_edges():
        dst = smap.get(target_lc)
        if dst is None:
            broken.append((src, target))
        elif dst != src:
            edges.add((src, dst))
    return Graph(nodes, edges, broken, _components(list(nodes), edges))


def compute_stats(graph: Graph) -> GraphStats:
    indeg = {n: 0 for n in graph.nodes}
    outdeg = {n: 0 for n in graph.nodes}
    for a, b in graph.edges:
        outdeg[a] += 1
        indeg[b] += 1
    sizes: dict[int, int] = {}
    for c in graph.component.values():
        sizes[c] = sizes.get(c, 0) + 1
    by_title = lambda p: graph.nodes[p]["title"].lower()  # noqa: E731
    return GraphStats(
        notes=len(graph.nodes),
        links=len(graph.edges),
        broken=sorted(graph.broken),
        islands=len(sizes),
        orphans=sorted((n for n in graph.nodes if indeg[n] == 0 and outdeg[n] == 0), key=by_title),
        roots=sorted((n for n in graph.nodes if indeg[n] == 0 and outdeg[n] > 0), key=by_title),
        leaves=sorted((n for n in graph.nodes if outdeg[n] == 0 and indeg[n] > 0), key=by_title),
        largest_island=max(sizes.values(), default=0),
    )


def _tem_tag(n: dict, tag: str) -> bool:
    return any(t == tag or t.startswith(tag + "/") for t in n["tags"])


def graph_json(graph: Graph, tag: str | None = None, hide_orphans: bool = False,
               tags: list[str] | None = None, categorias: list[str] | None = None) -> dict:
    """Nós e arestas do grafo; ``tag``/``tags`` e ``categorias`` filtram (todas precisam casar)."""
    exigidas = [t for t in ([tag] if tag else []) + list(tags or []) if t]
    keep = {p for p, n in graph.nodes.items()
            if all(_tem_tag(n, t) for t in exigidas) and (not categorias or em_todas(p, categorias))}
    edges = [(a, b) for a, b in graph.edges if a in keep and b in keep]
    if hide_orphans:
        linked = {p for e in edges for p in e}
        keep &= linked
    return {
        "nodes": [
            {
                "id": p,
                "title": graph.nodes[p]["title"],
                "slug": p.rsplit("/", 1)[-1][:-3],
                "group": graph.component.get(p, 0),
                "tags": graph.nodes[p]["tags"],
                "categoria": categoria_de(p) or "",
            }
            for p in sorted(keep)
        ],
        "links": [{"source": a, "target": b} for a, b in sorted(edges)],
    }
