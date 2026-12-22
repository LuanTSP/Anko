"""Contrato da API de notas."""

from __future__ import annotations

from pydantic import BaseModel, Field

from ..esquemas import NotaRef, NotaResumo


class Topico(BaseModel):
    nivel: int
    texto: str
    id: str  # âncora do cabeçalho no HTML


class LinkSaida(BaseModel):
    alvo: str  # como está escrito em [[...]]
    nota: NotaRef | None  # None = link quebrado


class NotaDetalhe(NotaResumo):
    criada: str | None
    html: str  # corpo renderizado (KaTeX é aplicado no cliente)
    tem_titulo: bool  # o corpo já começa com "# título" (senão o cliente mostra o título)
    topicos: list[Topico]
    links: list[LinkSaida]  # rodapé: para onde a nota liga
    backlinks: list[NotaRef]  # rodapé: quem liga para ela
    versao: str  # hash do texto lido


class NovaNota(BaseModel):
    titulo: str = Field(min_length=1, max_length=150)
    tags: list[str] = []
    categoria: str = ""  # pasta dentro de notas/ ("" = raiz)


class NotaCriada(BaseModel):
    slug: str
    path: str
