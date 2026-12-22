"""Contrato da API do início."""

from __future__ import annotations

from pydantic import BaseModel

from ..cards.esquemas import ResumoFila
from ..esquemas import NotaRef, NotaResumo, TagContagem


class LinkQuebrado(BaseModel):
    origem: NotaRef
    alvo: str


class Estatisticas(BaseModel):
    notas: int
    links: int
    ilhas: int
    maior_ilha: int
    isoladas: list[NotaRef]  # sem nenhum link
    quebrados: list[LinkQuebrado]


class Inicio(BaseModel):
    estatisticas: Estatisticas
    fila: ResumoFila
    recentes: list[NotaResumo]
    com_erro: list[NotaRef]  # frontmatter inválido
    conflitos: list[str]  # arquivos de conflito do Syncthing
    tags: list[TagContagem]  # as mais usadas
