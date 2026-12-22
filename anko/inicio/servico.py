"""Início: o resumo da teia de notas, da revisão e do vault."""

from __future__ import annotations

from ..cards.revisoes import ReviewStore
from ..cards.servico import build_queue
from ..core.index import Index
from ..core.vault import Vault
from ..grafo.servico import Graph, compute_stats


def resumo(index: Index, vault: Vault, store: ReviewStore, graph: Graph, novos_por_dia: int) -> dict:
    notes = index.all_notes(order="recent")
    return {
        "stats": compute_stats(graph),
        "graph": graph,
        "queue": build_queue(index, store, novos_por_dia),
        "recentes": notes[:8],
        "com_erro": [n for n in notes if n.error],
        "conflitos": vault.conflict_files(),
        "tags": sorted(index.tag_counts(), key=lambda t: -t[1])[:15],
    }
