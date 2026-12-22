"""Rotas HTML do cliente antigo, uma por funcionalidade (saem na fase 4 da refatoração)."""

from fastapi import APIRouter

from . import auth, cards, explorador, grafo, inicio, notas, organizar, tags

router = APIRouter()
for _m in (auth, inicio, explorador, notas, organizar, grafo, tags, cards):
    router.include_router(_m.router)
