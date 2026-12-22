"""Estado do app compartilhado pelas rotas (``request.app.state.anko``)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Annotated

from fastapi import Depends, Request

from .auth.servico import Auth
from .cards.revisoes import ReviewStore
from .config import Settings
from .core.index import Index
from .core.render import Renderer
from .core.vault import Vault
from .core.watcher import VaultWatcher
from .grafo.servico import Graph, build_graph


@dataclass
class AppState:
    settings: Settings
    vault: Vault
    index: Index
    store: ReviewStore
    renderer: Renderer
    auth: Auth
    watcher: VaultWatcher | None = None
    _graph: tuple[int, Graph] | None = field(default=None, repr=False)

    def graph(self) -> Graph:
        if self._graph is None or self._graph[0] != self.index.version:
            self._graph = (self.index.version, build_graph(self.index))
        return self._graph[1]

    def resolver(self):
        smap = self.index.slug_map()

        def resolve(name: str) -> str | None:
            path = smap.get(name.rsplit("/", 1)[-1].lower())
            return path.rsplit("/", 1)[-1][:-3] if path else None

        return resolve


def _estado(request: Request) -> AppState:
    return request.app.state.anko


Estado = Annotated[AppState, Depends(_estado)]
"""Dependência das rotas da API: ``def rota(st: Estado): ...``."""
