"""Contrato da API de organização (explorador: pastas, mover, renomear, lixeira)."""

from __future__ import annotations

from pydantic import BaseModel, Field


class NovaPasta(BaseModel):
    pai: str = ""  # categoria onde criar ("" = raiz de notas/)
    nome: str = Field(min_length=1)


class RenomearPasta(BaseModel):
    categoria: str
    nome: str = Field(min_length=1)


class RenomearNota(BaseModel):
    path: str
    nome: str = Field(min_length=1)


class Mover(BaseModel):
    origem: str  # caminho da nota ou pasta ("notas/X.md", "notas/A")
    destino: str = ""  # categoria de destino ("" = raiz)


class Apagar(BaseModel):
    origem: str


class PastaResultado(BaseModel):
    categoria: str


class NotaRenomeada(BaseModel):
    slug_antigo: str
    slug: str
    path: str
    reescritas: int  # outras notas cujos [[links]] foram reescritos


class Movido(BaseModel):
    path: str


class Apagado(BaseModel):
    slugs: list[str]  # notas que foram para a lixeira (o cliente fecha as abas delas)
