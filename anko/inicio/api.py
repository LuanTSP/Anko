"""API do início (painel) e reindexação."""

from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel

from ..cards.esquemas import ResumoFila
from ..esquemas import TagContagem, nota_ref, nota_resumo
from ..estado import Estado
from .esquemas import Estatisticas, Inicio, LinkQuebrado
from .servico import resumo

router = APIRouter(prefix="/api", tags=["inicio"])


class Reindexado(BaseModel):
    alteracoes: int


@router.get("/inicio", response_model=Inicio)
def inicio(st: Estado):
    r = resumo(st.index, st.vault, st.store, st.graph(), st.settings.new_cards_per_day)
    s = r["stats"]

    def ref(path: str):
        n = st.index.get_by_path(path)
        return nota_ref(n) if n else None

    return Inicio(
        estatisticas=Estatisticas(
            notas=s.notes,
            links=s.links,
            ilhas=s.islands,
            maior_ilha=s.largest_island,
            isoladas=[x for p in s.orphans if (x := ref(p))],
            quebrados=[LinkQuebrado(origem=o, alvo=alvo) for p, alvo in s.broken if (o := ref(p))],
        ),
        fila=ResumoFila.da_fila(r["queue"]),
        recentes=[nota_resumo(n) for n in r["recentes"]],
        com_erro=[nota_ref(n) for n in r["com_erro"]],
        conflitos=r["conflitos"],
        tags=[TagContagem(tag=t, n=n) for t, n in r["tags"]],
    )


@router.post("/reindexar", response_model=Reindexado)
def reindexar(st: Estado):
    return Reindexado(alteracoes=st.index.full_sync())
