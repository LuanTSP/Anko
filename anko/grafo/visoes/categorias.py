"""Visão por categorias: nós são as categorias (pastas de notas/) e as notas (cinza no cliente).

Arestas: ``subcategoria`` (filha → mãe) e ``contem`` (nota → sua categoria mais próxima, a pasta
onde está). Notas na raiz de notas/ não têm categoria e ficam soltas. ``grupo`` = a categoria de
primeiro nível (0 = a com mais notas), para colorir cada ramo; notas herdam o grupo do ramo.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from ...categorias.servico import Consulta, categoria_de
from ...organizar.servico import listar_categorias
from ..esquemas import Aresta, Grafo, No
from ..servico import filtrar

if TYPE_CHECKING:
    from ...estado import AppState

PREFIXO = "cat:"  # ids de categoria não colidem com caminhos de nota (notas/...)


def _ancestrais(cat: str) -> list[str]:
    partes = cat.split("/")
    return ["/".join(partes[: i + 1]) for i in range(len(partes))]


def visao_categorias(st: AppState, consulta: Consulta, isoladas: bool = True) -> Grafo:
    g = st.graph()
    paths, _ = filtrar(g, tags=consulta.tags, categorias=consulta.categorias)
    cat_da_nota = {p: categoria_de(p) or "" for p in paths}
    if not isoladas:  # sem as notas soltas (fora de qualquer categoria)
        paths = [p for p in paths if cat_da_nota[p]]

    # sem filtro, todas as categorias (inclusive vazias); com filtro, só as que levam às notas que sobraram
    cats = set() if consulta.tags or consulta.categorias else set(listar_categorias(st.vault))
    for p in paths:
        if cat_da_nota[p]:
            cats.update(_ancestrais(cat_da_nota[p]))

    # grupo = ramo de primeiro nível, do que tem mais notas para o que tem menos
    por_ramo: dict[str, int] = {c.split("/")[0]: 0 for c in cats}
    for p in paths:
        if cat_da_nota[p]:
            por_ramo[cat_da_nota[p].split("/")[0]] += 1
    ordem = sorted(por_ramo, key=lambda r: (-por_ramo[r], r.lower()))
    grupo = {r: i for i, r in enumerate(ordem)}
    grupo_de = lambda cat: grupo[cat.split("/")[0]] if cat else len(ordem)  # noqa: E731

    nos = [
        No(id=PREFIXO + c, tipo="categoria", rotulo=c.rsplit("/", 1)[-1], grupo=grupo_de(c), categoria=c)
        for c in sorted(cats, key=str.lower)
    ]
    nos += [
        No(
            id=p,
            tipo="nota",
            rotulo=g.nodes[p]["title"],
            grupo=grupo_de(cat_da_nota[p]),
            slug=p.rsplit("/", 1)[-1][:-3],
            categoria=cat_da_nota[p],
            tags=g.nodes[p]["tags"],
        )
        for p in paths
    ]
    arestas = [
        Aresta(origem=PREFIXO + c, destino=PREFIXO + c.rsplit("/", 1)[0], tipo="subcategoria")
        for c in sorted(cats, key=str.lower)
        if "/" in c
    ]
    arestas += [Aresta(origem=p, destino=PREFIXO + cat_da_nota[p], tipo="contem") for p in paths if cat_da_nota[p]]
    return Grafo(visao="categorias", nos=nos, arestas=arestas)
