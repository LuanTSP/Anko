"""Editor: ler e gravar o texto de uma nota.

O editor trabalha só com o **corpo**; o frontmatter fica no servidor, que troca as tags e o
``atualizado`` preservando comentários (``core/frontmatter.py``). ``versao`` é o hash do arquivo
inteiro: se mudou desde a leitura (ex.: Syncthing trouxe outra versão), a gravação é recusada.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from ..core import frontmatter
from ..core.index import Index
from ..core.parser import frontmatter_tags, load_yaml, normalize_tag
from ..core.vault import Vault
from .servico import versao_texto


@dataclass
class Fonte:
    path: str
    corpo: str
    tags_yaml: list[str]  # tags do frontmatter (as #tags do corpo ficam no próprio texto)
    versao: str


class Conflito(Exception):
    """O arquivo mudou no disco desde a versão que o editor leu."""

    def __init__(self, atual: Fonte):
        super().__init__("A nota mudou em outro lugar desde que foi aberta.")
        self.atual = atual


class EdicaoError(Exception):
    pass


def _fonte(path: str, texto: str) -> Fonte:
    fm, corpo, _, _ = frontmatter.separar(texto)
    tags = frontmatter_tags(load_yaml(fm)) if fm else []
    return Fonte(path=path, corpo=corpo, tags_yaml=tags, versao=versao_texto(texto))


def ler_fonte(index: Index, vault: Vault, slug: str) -> Fonte | None:
    nota = index.resolve(slug)
    if nota is None:
        return None
    return _fonte(nota.path, vault.read_text(nota.path))


def salvar_fonte(
    index: Index,
    vault: Vault,
    slug: str,
    corpo: str,
    versao: str,
    tags: list[str] | None = None,
    agora: datetime | None = None,
) -> Fonte | None:
    """Grava o corpo (e as tags, se dadas). None = nota não existe; ``Conflito`` = mudou no disco."""
    nota = index.resolve(slug)
    if nota is None:
        return None
    texto = vault.read_text(nota.path)
    atual = _fonte(nota.path, texto)
    if versao != atual.versao:
        raise Conflito(atual)
    corpo = corpo.replace("\r\n", "\n")
    fm, _, abre, fecha = frontmatter.separar(texto)
    novas = None if tags is None else [t for t in (normalize_tag(x) for x in tags) if t]
    if novas is not None and novas == atual.tags_yaml:
        novas = None  # nada mudou nas tags: não mexe no YAML por causa delas
    if fm is None and novas:
        fm = ""  # nota sem frontmatter só ganha um quando passa a ter tags
    if fm is not None and (novas is not None or corpo != atual.corpo):
        dia = (agora or datetime.now().astimezone()).date()  # date: o YAML grava sem aspas
        try:
            fm = frontmatter.definir(fm, tags=novas, escalares={"atualizado": dia, "updated": dia})
        except Exception as exc:  # YAML inválido ou que não é mapa
            raise EdicaoError(f"Não foi possível alterar o cabeçalho da nota: {exc}") from exc
    novo = frontmatter.juntar(fm, corpo, abre, fecha)
    if novo != texto:
        vault.atomic_write(nota.path, novo)
        index.update_paths({nota.path})
    return _fonte(nota.path, novo)
