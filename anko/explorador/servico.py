"""Explorador: a árvore de categorias (pastas de ``notas/``) e notas, e a versão dela."""

from __future__ import annotations

import zlib

from ..categorias.servico import categoria_de
from ..core.index import Index, NoteRow
from ..core.vault import Vault
from ..organizar.servico import listar_categorias


def montar_arvore(notes: list[NoteRow], categorias: list[str] | None = None) -> list[dict]:
    """Árvore do explorador: as categorias (pastas de ``notas/``, inclusive vazias) e as notas.

    A pasta ``notas/`` em si não aparece; notas fora dela também não.
    Itens: ``{"tipo": "pasta", "nome", "path", "filhos"}`` e ``{"tipo": "nota", "nota"}``.
    """
    root: dict = {"dirs": {}, "notes": [], "path": ""}

    def pasta(cat: str) -> dict:
        node, acc = root, []
        for part in cat.split("/"):
            acc.append(part)
            node = node["dirs"].setdefault(part, {"dirs": {}, "notes": [], "path": "/".join(acc)})
        return node

    for cat in categorias or []:
        pasta(cat)
    for n in notes:
        cat = categoria_de(n.path)
        if cat is None:
            continue
        (pasta(cat) if cat else root)["notes"].append(n)

    def convert(node: dict) -> list[dict]:
        out = [
            {"tipo": "pasta", "nome": name, "path": child["path"], "filhos": convert(child)}
            for name, child in sorted(node["dirs"].items(), key=lambda kv: kv[0].lower())
        ]
        out += [{"tipo": "nota", "nota": n} for n in sorted(node["notes"], key=lambda n: n.slug.lower())]
        return out

    return convert(root)


def versao_arvore(index: Index, vault: Vault) -> str:
    """Muda quando o índice muda ou quando surge/some uma pasta (pastas vazias não mexem no índice)."""
    cats = listar_categorias(vault)
    return f"{index.version}-{zlib.crc32(chr(10).join(cats).encode()):x}"


def arvore(index: Index, vault: Vault) -> tuple[list[dict], str]:
    """A árvore atual e a versão dela."""
    return montar_arvore(index.all_notes(), listar_categorias(vault)), versao_arvore(index, vault)
