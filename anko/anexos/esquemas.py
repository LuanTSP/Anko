"""Contrato da API de anexos."""

from __future__ import annotations

from pydantic import BaseModel


class AnexoSalvo(BaseModel):
    nome: str  # como escrever no link: ![[nome]]
