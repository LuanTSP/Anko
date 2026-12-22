"""Contrato da API do explorador (árvore recursiva de pastas e notas)."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, Field

from ..esquemas import NotaRef


class ItemNota(BaseModel):
    tipo: Literal["nota"] = "nota"
    nota: NotaRef


class ItemPasta(BaseModel):
    tipo: Literal["pasta"] = "pasta"
    nome: str
    path: str  # categoria ("Matemática/Cálculo")
    filhos: list[ItemArvore]


ItemArvore = Annotated[ItemPasta | ItemNota, Field(discriminator="tipo")]
ItemPasta.model_rebuild()


class Arvore(BaseModel):
    versao: str  # muda quando o índice muda ou surge/some uma pasta
    itens: list[ItemArvore]
