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
    cards: int  # flashcards escritos na nota (ficam fora do html)
    tags_yaml: list[str]  # tags do frontmatter (editáveis); as #tags do texto ficam no corpo
    versao: str  # hash do texto lido


class NovaNota(BaseModel):
    titulo: str = Field(min_length=1, max_length=150)
    tags: list[str] = []
    categoria: str = ""  # pasta dentro de notas/ ("" = raiz)


class NotaCriada(BaseModel):
    slug: str
    path: str


class FonteNota(BaseModel):
    """O que o editor edita: o corpo (sem o frontmatter) e as tags do frontmatter."""

    path: str
    corpo: str
    tags_yaml: list[str]
    versao: str  # hash do arquivo inteiro; devolva no PUT para detectar mudança no disco


class SalvarFonte(BaseModel):
    corpo: str
    versao: str
    tags: list[str] | None = None  # None = não mexe nas tags


class ConflitoFonte(BaseModel):
    detail: str
    atual: FonteNota  # o que está no disco agora
