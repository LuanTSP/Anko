"""Contrato da API de busca."""

from __future__ import annotations

from pydantic import BaseModel

from ..esquemas import NotaRef


class Consulta(BaseModel):
    texto: str
    tags: list[str]
    categorias: list[str]


class Resultado(BaseModel):
    nota: NotaRef
    trecho: str  # trecho do texto com <mark> (HTML do FTS5), vazio se achou só pelo título
    por_titulo: bool


class ResultadoBusca(BaseModel):
    consulta: Consulta
    resultados: list[Resultado]
