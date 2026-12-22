"""Operações em massa com tags: renomear e apagar em todas as notas.

- Renomear ``a`` para ``b`` também renomeia as filhas (``a/x`` -> ``b/x``).
- Apagar remove só a tag exata.
Altera o frontmatter (``tags``/``tag``) e as ``#tags`` inline, preservando o resto.
"""

from __future__ import annotations

import io
import re
from collections.abc import Callable

from ruamel.yaml import YAML

from ..core.index import Index
from ..core.parser import is_valid_tag, iter_inline_tags, mask_code, normalize_tag, split_frontmatter


class TagError(Exception):
    pass


ItemFn = Callable[[str], "str | None"]  # tag do frontmatter -> novo valor (None = remover)


def _rt_yaml(fm_text: str) -> YAML:
    y = YAML()  # round-trip: preserva comentários, ordem e estilo
    y.preserve_quotes = True
    y.width = 4096
    if re.search(r"^[ \t]+- ", fm_text, re.M):  # listas indentadas ("  - item")
        y.indent(mapping=2, sequence=4, offset=2)
    return y


def _rewrite_frontmatter(fm_text: str, item_fn: ItemFn) -> str | None:
    y = _rt_yaml(fm_text)
    data = y.load(fm_text)
    if not isinstance(data, dict):
        return None
    changed = False
    for key in ("tags", "tag"):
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
    if not changed:
        return None
    buf = io.StringIO()
    y.dump(data, buf)
    return buf.getvalue()


def _rewrite_inline(body: str, match: Callable[[str], bool], replace: Callable[[str], str | None]) -> str:
    masked = mask_code(body)
    hits = [(s, e, t) for s, e, t in iter_inline_tags(masked) if match(normalize_tag(t))]
    for start, end, tag in reversed(hits):
        new = replace(tag)
        if new is None:  # apagar
            if start > 0 and body[start - 1] in " \t" and (end >= len(body) or body[end] in " \t\r\n"):
                start -= 1
            body = body[:start] + body[end:]
        else:
            body = body[:start] + "#" + new + body[end:]
    return body


def _rewrite_text(text: str, fm_fn: ItemFn, match, replace) -> str:
    fm_text, body, offset = split_frontmatter(text)
    new_body = _rewrite_inline(body, match, replace)
    if fm_text is None:
        return new_body
    lines = text.splitlines(keepends=True)
    new_fm = _rewrite_frontmatter(fm_text, fm_fn)
    return lines[0] + (new_fm if new_fm is not None else fm_text) + lines[offset - 1] + new_body


def _apply(index: Index, paths: list[str], fm_fn: ItemFn, match, replace) -> list[str]:
    changed = []
    vault = index.vault
    for rel in paths:
        text = vault.read_text(rel)
        new = _rewrite_text(text, fm_fn, match, replace)
        if new != text:
            vault.atomic_write(rel, new)
            changed.append(rel)
    if changed:
        index.update_paths(set(changed))
    return changed


def affected(index: Index, tag: str, include_children: bool) -> list[str]:
    return index.paths_with_tag(normalize_tag(tag), include_children=include_children)


def rename_tag(index: Index, old: str, new: str) -> list[str]:
    old, new = normalize_tag(old), normalize_tag(new)
    if not old or not is_valid_tag(old):
        raise TagError("Tag de origem inválida.")
    if not new or not is_valid_tag(new):
        raise TagError("Nome novo inválido: use letras, números, '-', '_' ou '/'.")
    if old == new:
        raise TagError("O nome novo é igual ao atual.")

    def match(t: str) -> bool:
        return t == old or t.startswith(old + "/")

    def rename_one(t: str) -> str:
        return new + normalize_tag(t)[len(old) :]

    def fm_fn(item: str) -> str:
        return rename_one(item) if match(normalize_tag(item)) else item

    return _apply(index, affected(index, old, True), fm_fn, match, rename_one)


def delete_tag(index: Index, tag: str) -> list[str]:
    tag = normalize_tag(tag)
    if not tag:
        raise TagError("Tag inválida.")

    def match(t: str) -> bool:
        return t == tag

    def fm_fn(item: str) -> str | None:
        return None if normalize_tag(item) == tag else item

    return _apply(index, affected(index, tag, False), fm_fn, match, lambda t: None)
