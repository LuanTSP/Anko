"""Visões do grafo, registradas por nome. Uma visão nova = um arquivo aqui + uma linha em VISOES.

Cada visão recebe o estado do app e a consulta já lida (``#tag @categoria``) e devolve um
``Grafo``. O texto livre da busca não filtra: o cliente usa para destacar nós.
"""

from __future__ import annotations

from collections.abc import Callable

from ...categorias.servico import Consulta
from ...estado import AppState
from ..esquemas import Grafo
from .categorias import visao_categorias
from .notas import visao_notas
from .tags import visao_tags

Visao = Callable[[AppState, Consulta, bool], Grafo]

VISOES: dict[str, Visao] = {
    "notas": visao_notas,
    "categorias": visao_categorias,
    "tags": visao_tags,
}
