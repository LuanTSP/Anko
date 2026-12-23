"""Visão por notas: nós são as notas e arestas são os [[links]], com direção (quem cita → citada); grupo = ilha."""

from __future__ import annotations

from typing import TYPE_CHECKING

from ...categorias.servico import Consulta, categoria_de
from ..esquemas import Aresta, Grafo, No
from ..servico import filtrar

if TYPE_CHECKING:
    from ...estado import AppState


def visao_notas(st: AppState, consulta: Consulta, isoladas: bool = True) -> Grafo:
    g = st.graph()
    paths, edges = filtrar(g, tags=consulta.tags, categorias=consulta.categorias, isoladas=isoladas)
    return Grafo(
        visao="notas",
        nos=[
            No(
                id=p,
                tipo="nota",
                rotulo=g.nodes[p]["title"],
                grupo=g.component.get(p, 0),
                slug=p.rsplit("/", 1)[-1][:-3],
                categoria=categoria_de(p) or "",
                tags=g.nodes[p]["tags"],
            )
            for p in paths
        ],
        arestas=[Aresta(origem=a, destino=b) for a, b in edges],
    )
