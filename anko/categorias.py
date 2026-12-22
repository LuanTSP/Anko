"""Categorias e a sintaxe de busca do app.

Uma **categoria** é simplesmente o caminho da pasta da nota dentro de ``notas/``:
``notas/Matemática/Cálculo/Limites.md`` está na categoria ``Matemática/Cálculo``, que é
filha de ``Matemática``. Uma nota pertence à própria categoria e a todas as anteriores.
Nada é gravado no arquivo: mover a nota de pasta muda a categoria.

Busca (explorador, grafo e cards): ``#tag`` filtra por tag (inclui subtags), ``@categoria``
filtra por categoria (inclui subcategorias) e o resto é texto. Ex.: ``#math MAMAMIA @calculo``.
``@calculo`` casa com qualquer pasta chamada "Cálculo" (sem diferenciar acento, maiúscula
ou espaço/hífen); ``@matematica/calculo`` exige as pastas nessa sequência.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field

from .core.parser import normalize_tag
from .core.vault import NOTES_DIR


def categoria_de(path: str) -> str | None:
    """Categoria de uma nota pelo caminho: ``"A/B"``, ``""`` (raiz de notas/) ou None (fora de notas/)."""
    partes = path.split("/")
    if len(partes) < 2 or partes[0] != NOTES_DIR:
        return None
    return "/".join(partes[1:-1])


def normalizar(nome: str) -> str:
    """Forma de comparação: sem acento, minúsculas, espaços/_ viram hífen."""
    s = unicodedata.normalize("NFKD", nome.strip().lstrip("@"))
    s = "".join(c for c in s if not unicodedata.combining(c)).casefold()
    return re.sub(r"[\s_]+", "-", s).strip("-/")


def na_categoria(path: str, filtro: str) -> bool:
    """A nota está na categoria do filtro ou em alguma subcategoria dela?"""
    cat = categoria_de(path)
    if not cat:
        return False
    alvo = [p for p in normalizar(filtro).split("/") if p]
    if not alvo:
        return False
    segs = [normalizar(p) for p in cat.split("/")]
    n = len(alvo)
    return any(segs[i:i + n] == alvo for i in range(len(segs) - n + 1))


@dataclass
class Consulta:
    texto: str = ""
    tags: list[str] = field(default_factory=list)
    categorias: list[str] = field(default_factory=list)

    @property
    def vazia(self) -> bool:
        return not (self.texto or self.tags or self.categorias)


def ler_consulta(q: str) -> Consulta:
    """Separa ``#tags``, ``@categorias`` e o texto livre de uma busca."""
    c = Consulta()
    texto: list[str] = []
    for w in q.split():
        if w.startswith("#") and len(w) > 1:
            t = normalize_tag(w)
            if t and t not in c.tags:
                c.tags.append(t)
        elif w.startswith("@") and len(w) > 1:
            cat = w[1:].strip("/")
            if cat and cat not in c.categorias:
                c.categorias.append(cat)
        else:
            texto.append(w)
    c.texto = " ".join(texto)
    return c


def em_todas(path: str, categorias: list[str]) -> bool:
    return all(na_categoria(path, f) for f in categorias)


def em_alguma(path: str, categorias: list[str]) -> bool:
    return any(na_categoria(path, f) for f in categorias)
