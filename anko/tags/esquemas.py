"""Contrato da API de tags em massa."""

from __future__ import annotations

from pydantic import BaseModel, Field


class RenomearTag(BaseModel):
    tag: str
    novo: str = Field(min_length=1)


class ApagarTag(BaseModel):
    tag: str


class Alteradas(BaseModel):
    alteradas: int  # notas gravadas
