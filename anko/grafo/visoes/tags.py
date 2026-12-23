"""Visão por tags: nós são as tags (sem hierarquia: ``mat/calculo`` é uma tag própria) e as notas.

Arestas ``marcada``: da nota para cada uma das suas tags (nunca entre tags). ``grupo`` = a ilha do
grafo tags–notas (0 = a maior), para colorir como na visão por notas. Notas sem tag ficam soltas
(``isoladas=false`` as esconde).
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from ...categorias.servico import Consulta, categoria_de
from ..esquemas import Aresta, Grafo, No
from ..servico import _components, filtrar

if TYPE_CHECKING:
    from ...estado import AppState

PREFIXO = "tag:"  # ids de tag não colidem com caminhos de nota (notas/...)


def visao_tags(st: AppState, consulta: Consulta, isoladas: bool = True) -> Grafo:
    g = st.graph()
    paths, _ = filtrar(g, tags=consulta.tags, categorias=consulta.categorias)
    if not isoladas:
        paths = [p for p in paths if g.nodes[p]["tags"]]
    tags = sorted({t for p in paths for t in g.nodes[p]["tags"]})
    pares = {(p, PREFIXO + t) for p in paths for t in g.nodes[p]["tags"]}
    ids = [PREFIXO + t for t in tags] + paths
    comp = _components(ids, {(min(a, b), max(a, b)) for a, b in pares})
    return Grafo(
        visao="tags",
        nos=[No(id=PREFIXO + t, tipo="tag", rotulo="#" + t, grupo=comp[PREFIXO + t]) for t in tags]
        + [
            No(
                id=p,
                tipo="nota",
                rotulo=g.nodes[p]["title"],
                grupo=comp[p],
                slug=p.rsplit("/", 1)[-1][:-3],
                categoria=categoria_de(p) or "",
                tags=g.nodes[p]["tags"],
            )
            for p in paths
        ],
        arestas=[Aresta(origem=p, destino=t, tipo="marcada") for p, t in sorted(pares)],
    )
