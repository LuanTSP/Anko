"""API do explorador: a árvore de categorias e notas."""

from __future__ import annotations

from fastapi import APIRouter

from ..esquemas import nota_ref
from ..estado import Estado
from .esquemas import Arvore, ItemNota, ItemPasta
from .servico import arvore

router = APIRouter(prefix="/api/explorador", tags=["explorador"])


def _converter(itens: list[dict]) -> list[ItemPasta | ItemNota]:
    return [
        ItemPasta(nome=i["nome"], path=i["path"], filhos=_converter(i["filhos"]))
        if i["tipo"] == "pasta"
        else ItemNota(nota=nota_ref(i["nota"]))
        for i in itens
    ]


@router.get("", response_model=Arvore)
def ler_arvore(st: Estado):
    itens, versao = arvore(st.index, st.vault)
    return Arvore(versao=versao, itens=_converter(itens))
