"""Visão por notas: nós são as notas e arestas são os [[links]] (sem direção); grupo = ilha."""

from __future__ import annotations

from typing import TYPE_CHECKING

from ...categorias.servico import Consulta
from ..esquemas import Aresta, Grafo, No
from ..servico import graph_json

if TYPE_CHECKING:
    from ...estado import AppState


def visao_notas(st: AppState, consulta: Consulta, isoladas: bool = True) -> Grafo:
    d = graph_json(st.graph(), hide_orphans=not isoladas, tags=consulta.tags, categorias=consulta.categorias)
    return Grafo(
        visao="notas",
        nos=[
            No(
                id=n["id"],
                tipo="nota",
                rotulo=n["title"],
                grupo=n["group"],
                slug=n["slug"],
                categoria=n["categoria"],
                tags=n["tags"],
            )
            for n in d["nodes"]
        ],
        arestas=[Aresta(origem=e["source"], destino=e["target"]) for e in d["links"]],
    )
