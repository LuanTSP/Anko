"""Edição do frontmatter YAML preservando comentários, ordem e estilo (ruamel round-trip).

Usado pelas tags em massa (``tags/servico.py``) e pelo editor (``notas/edicao.py``).
"""

from __future__ import annotations

import io
import re
from collections.abc import Callable

from ruamel.yaml import YAML

from .parser import normalize_tag, split_frontmatter

ItemFn = Callable[[str], "str | None"]  # tag do frontmatter -> novo valor (None = remover)
TAG_KEYS = ("tags", "tag")


def rt_yaml(fm_text: str) -> YAML:
    y = YAML()  # round-trip: preserva comentários, ordem e estilo
    y.preserve_quotes = True
    y.width = 4096
    if re.search(r"^[ \t]+- ", fm_text, re.M):  # listas indentadas ("  - item")
        y.indent(mapping=2, sequence=4, offset=2)
    return y


def _dump(y: YAML, data) -> str:
    buf = io.StringIO()
    y.dump(data, buf)
    return buf.getvalue()


def _map_tags(data: dict, item_fn: ItemFn) -> bool:
    """Aplica ``item_fn`` a cada tag de ``tags``/``tag`` no lugar. Devolve se mudou algo."""
    changed = False
    for key in TAG_KEYS:
        if key not in data or data[key] is None:
            continue
        val = data[key]
        seen: set[str] = set()
        if isinstance(val, list):
            # altera no lugar para manter comentários e estilo de cada item
            drop: list[int] = []
            for i, item in enumerate(list(val)):
                if item is None:
                    continue
                new = item_fn(str(item))
                norm = normalize_tag(new) if new else None
                if norm is None or norm in seen:
                    drop.append(i)
                    continue
                seen.add(norm)
                if new != str(item):
                    val[i] = new
                    changed = True
            for i in reversed(drop):
                del val[i]
                changed = True
        elif isinstance(val, str):
            items = [x for x in re.split(r"[,\s]+", val) if x]
            out = []
            for item in items:
                new = item_fn(item)
                norm = normalize_tag(new) if new else None
                if norm and norm not in seen:
                    seen.add(norm)
                    out.append(new)
            if out != items:
                data[key] = (", " if "," in val else " ").join(out)
                changed = True
    return changed


def rewrite_tags(fm_text: str, item_fn: ItemFn) -> str | None:
    """Frontmatter com as tags transformadas por ``item_fn``; None se nada mudou (ou YAML não é mapa)."""
    y = rt_yaml(fm_text)
    data = y.load(fm_text)
    if not isinstance(data, dict) or not _map_tags(data, item_fn):
        return None
    return _dump(y, data)


def _tags_atuais(data: dict) -> list[str]:
    out: list[str] = []
    for key in TAG_KEYS:
        val = data.get(key)
        items = val if isinstance(val, list) else re.split(r"[,\s]+", val) if isinstance(val, str) else []
        out += [t for x in items if x is not None and (t := normalize_tag(str(x))) and t not in out]
    return out


def definir(fm_text: str, tags: list[str] | None = None, escalares: dict[str, object] | None = None) -> str:
    """Frontmatter com a lista de tags trocada por ``tags`` (se dada) e chaves escalares definidas.

    Tags que continuam mantêm o item original (comentário e estilo); as novas vão para o fim da
    primeira chave de tags existente, ou para uma chave ``tags`` nova. Escalares só mudam chaves que
    já existem (ex.: ``atualizado``), para não acrescentar campos que a nota não usa.
    """
    y = rt_yaml(fm_text)
    data = y.load(fm_text) if fm_text.strip() else None
    if data is None:
        data = {}
    if not isinstance(data, dict):
        raise ValueError("O frontmatter não é um mapa YAML.")
    if tags is not None:
        alvo = list(dict.fromkeys(t for t in (normalize_tag(x) for x in tags) if t))
        if _tags_atuais(data) != alvo:
            quer = set(alvo)
            seps = {k: ", " if "," in v else " " for k, v in data.items() if k in TAG_KEYS and isinstance(v, str)}
            _map_tags(data, lambda t: t if normalize_tag(t) in quer else None)
            faltam = [t for t in alvo if t not in _tags_atuais(data)]
            chave = next((k for k in TAG_KEYS if k in data and data[k] is not None), None)
            if chave is None:
                data["tags"] = alvo
            elif isinstance(data[chave], list):
                data[chave].extend(faltam)
            elif faltam:
                atual = str(data[chave])
                sep = seps.get(chave, ", ")
                data[chave] = sep.join([x for x in [atual.strip()] if x] + faltam)
    for k, v in (escalares or {}).items():
        if k in data:
            data[k] = v
    return _dump(y, data)


def separar(texto: str) -> tuple[str | None, str, str, str]:
    """(yaml | None, corpo, linha de abertura, linha de fechamento) para remontar o arquivo igual."""
    fm_text, body, offset = split_frontmatter(texto)
    if fm_text is None:
        return None, texto, "---\n", "---\n"
    lines = texto.splitlines(keepends=True)
    return fm_text, body, lines[0], lines[offset - 1]


def juntar(fm_text: str | None, corpo: str, abre: str = "---\n", fecha: str = "---\n") -> str:
    if fm_text is None:
        return corpo
    if not fecha.endswith("\n"):
        fecha += "\n"
    return abre + fm_text + fecha + corpo
