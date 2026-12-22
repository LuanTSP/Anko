"""API de categorias (pastas dentro de notas/)."""

from __future__ import annotations

from fastapi import APIRouter

from ..estado import Estado
from ..organizar.servico import listar_categorias

router = APIRouter(prefix="/api/categorias", tags=["categorias"])


@router.get("", response_model=list[str])
def listar(st: Estado):
    """Todas as categorias, inclusive vazias, em ordem ("A", "A/B", ...)."""
    return listar_categorias(st.vault)
