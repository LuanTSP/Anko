"""Início: o resumo da teia de notas, da revisão e do vault."""

from __future__ import annotations

from ..cards.esquemas import ResumoFila
from ..cards.revisoes import ReviewStore
from ..cards.servico import build_queue
from ..core.index import Index
from ..core.vault import Vault
from ..esquemas import TagContagem, nota_ref, nota_resumo
from ..grafo.servico import Graph, compute_stats
from .esquemas import Estatisticas, Inicio, LinkQuebrado


def resumo(index: Index, vault: Vault, store: ReviewStore, graph: Graph, novos_por_dia: int) -> Inicio:
    notes = index.all_notes(order="recent")
    by_path = {n.path: n for n in notes}
    s = compute_stats(graph)
    return Inicio(
        estatisticas=Estatisticas(
            notas=s.notes,
            links=s.links,
            ilhas=s.islands,
            maior_ilha=s.largest_island,
            isoladas=[nota_ref(by_path[p]) for p in s.orphans if p in by_path],
            quebrados=[LinkQuebrado(origem=nota_ref(by_path[p]), alvo=alvo) for p, alvo in s.broken if p in by_path],
        ),
        fila=ResumoFila.da_fila(build_queue(index, store, novos_por_dia)),
        recentes=[nota_resumo(n) for n in notes[:8]],
        com_erro=[nota_ref(n) for n in notes if n.error],
        conflitos=vault.conflict_files(),
        tags=[TagContagem(tag=t, n=n) for t, n in sorted(index.tag_counts(), key=lambda t: -t[1])[:15]],
    )
