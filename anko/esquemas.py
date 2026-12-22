"""Esquemas compartilhados pelas APIs das fatias (o contrato com o cliente)."""

from __future__ import annotations

from pydantic import BaseModel

from .categorias.servico import categoria_de
from .core.index import NoteRow


class Erro(BaseModel):
    """Corpo de toda resposta de erro (400, 401, 404, 409, 429)."""

    detail: str


class NotaRef(BaseModel):
    """Referência a uma nota: o suficiente para listar e abrir."""

    slug: str
    titulo: str
    path: str
    categoria: str | None  # None = fora de notas/; "" = na raiz de notas/


class NotaResumo(NotaRef):
    tags: list[str]
    modificada: float  # epoch (s)
    erro: str | None = None  # frontmatter inválido


class TagContagem(BaseModel):
    tag: str
    n: int


def nota_ref(n: NoteRow) -> NotaRef:
    return NotaRef(slug=n.slug, titulo=n.title, path=n.path, categoria=categoria_de(n.path))


def nota_resumo(n: NoteRow) -> NotaResumo:
    return NotaResumo(**nota_ref(n).model_dump(), tags=n.tags, modificada=n.mtime, erro=n.error)


ERROS = {c: {"model": Erro} for c in (400, 404)}
"""``responses=`` padrão das rotas que podem falhar por entrada ruim ou recurso inexistente."""
