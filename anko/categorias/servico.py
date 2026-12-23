"""Categorias e a sintaxe de busca do app.

Uma **categoria** é simplesmente o caminho da pasta da nota dentro de ``notas/``:
``notas/Matemática/Cálculo/Limites.md`` está na categoria ``Matemática/Cálculo``, que é
filha de ``Matemática``. Uma nota pertence à própria categoria e a todas as anteriores.
Nada é gravado no arquivo: mover a nota de pasta muda a categoria.

Busca (explorador, grafo e cards): ``#tag`` filtra por tag (inclui subtags), ``@categoria``
filtra por categoria (inclui subcategorias) e o resto é texto. Ex.: ``#math MAMAMIA @calculo``.
``@calculo`` casa com qualquer pasta chamada "Cálculo" (sem diferenciar acento, maiúscula
ou espaço/hífen); ``@matematica/calculo`` exige as pastas nessa sequência.

A comparação é aproximada, por segmento do caminho (ver ``parecido``): ``@caclulo``, ``@calculi``
e ``@calc`` acham "Cálculo"; ``#calculo`` acha a tag ``mat/calculo``. As listas marcadas no
painel dos cards usam a forma exata (``na_categoria(..., aprox=False)``); o que foi digitado
é traduzido para os nomes existentes com ``tags_aprox`` e ``categorias_aprox``.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from functools import lru_cache

from rapidfuzz import fuzz

from ..core.parser import normalize_tag
from ..core.vault import NOTES_DIR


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


LIMIAR = 80  # rapidfuzz.fuzz.ratio (0–100); "calculi" x "calculo" = 85,7


@lru_cache(maxsize=8192)
def parecido(digitado: str, nome: str) -> bool:
    """O segmento digitado casa com o nome? (ambos já normalizados)

    Igual; começo do nome (3+ letras, para a busca responder enquanto se digita); ou
    parecido o bastante (4+ letras) com o nome inteiro ou com o começo dele.
    """
    if digitado == nome:
        return True
    if len(digitado) < 3:
        return False
    if nome.startswith(digitado):
        return True
    if len(digitado) < 4:
        return False
    return fuzz.ratio(digitado, nome) >= LIMIAR or (
        len(nome) > len(digitado) and fuzz.ratio(digitado, nome[: len(digitado)]) >= LIMIAR
    )


def _segmentos(caminho: str) -> list[str]:
    return [p for p in normalizar(caminho).split("/") if p]


def casa_sequencia(caminho: str, filtro: str, aprox: bool = True) -> bool:
    """Os segmentos do filtro aparecem em sequência no caminho (em qualquer altura)?"""
    alvo, segs = _segmentos(filtro), _segmentos(caminho)
    if not alvo:
        return False
    n = len(alvo)
    if not aprox:
        return any(segs[i : i + n] == alvo for i in range(len(segs) - n + 1))
    return any(
        all(parecido(a, s) for a, s in zip(alvo, segs[i : i + n], strict=True)) for i in range(len(segs) - n + 1)
    )


def na_categoria(path: str, filtro: str, aprox: bool = True) -> bool:
    """A nota está na categoria do filtro ou em alguma subcategoria dela?"""
    cat = categoria_de(path)
    return bool(cat) and casa_sequencia(cat, filtro, aprox)


def tem_tag(tags: list[str], filtro: str) -> bool:
    """Alguma tag da nota casa (aproximado) com o filtro? ``mat`` e ``calculo`` acham ``mat/calculo``."""
    return any(casa_sequencia(t, filtro) for t in tags)


def _palavras(texto: str) -> list[str]:
    return [p for p in re.split(r"[^0-9a-z]+", normalizar(texto)) if p]


def casa_texto(digitado: str, texto: str) -> bool:
    """Cada palavra digitada casa (aproximado, como ``parecido``) com alguma palavra do texto?

    Também vale um trecho igual no meio do texto (``urie`` acha "Fourier"). É a regra do texto
    livre em todas as caixas de busca (explorador, cards, grafo no cliente).
    """
    alvo = _palavras(digitado)
    if not alvo:
        return False
    corpo = "-".join(_palavras(texto))
    palavras = set(corpo.split("-"))
    return all(a in corpo or any(parecido(a, p) for p in palavras) for a in alvo)


def tags_aprox(filtro: str, existentes: list[str]) -> list[str]:
    """Tags existentes que casam com o que foi digitado (para filtros que somam tags exatas)."""
    return [t for t in existentes if casa_sequencia(t, filtro)]


def categorias_aprox(filtro: str, existentes: list[str]) -> list[str]:
    """Categorias existentes (caminhos) em que o que foi digitado casa, já com as filhas."""
    return [c for c in existentes if casa_sequencia(c, filtro)]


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
    """Para as categorias marcadas no painel dos cards: comparação exata."""
    return any(na_categoria(path, f, aprox=False) for f in categorias)
