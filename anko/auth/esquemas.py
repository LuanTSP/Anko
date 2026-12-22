"""Contrato da API de sessão e login."""

from __future__ import annotations

from pydantic import BaseModel


class Sessao(BaseModel):
    login: bool  # False = instância local sem login
    dispositivo: str
    dev: bool  # modo de desenvolvimento


class Entrar(BaseModel):
    senha: str
