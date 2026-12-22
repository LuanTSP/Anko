"""Notas: abrir (ler e renderizar) e criar pelo template.

Nomes são únicos no vault inteiro: os ``[[links]]`` resolvem pelo nome, então dois arquivos
iguais em pastas diferentes seriam ambíguos.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from ..core.index import Index, NoteRow
from ..core.parser import ParsedNote, first_heading, mask_code, normalize_tag, parse_note
from ..core.render import Outline, Renderer, Resolver
from ..core.vault import Vault, VaultError


@dataclass
class NotaAberta:
    nota: NoteRow
    parsed: ParsedNote
    corpo: str  # HTML
    topicos: Outline
    tem_titulo: bool  # o corpo já tem um "# título"

    @property
    def nivel_min(self) -> int:
        return min((t[0] for t in self.topicos), default=1)


def separar_tags(raw: str) -> list[str]:
    """Tags digitadas separadas por espaço ou vírgula, já normalizadas."""
    return [normalize_tag(t) for t in re.split(r"[,\s]+", raw or "") if normalize_tag(t)]


def abrir_nota(index: Index, vault: Vault, renderer: Renderer, resolve: Resolver, slug: str) -> NotaAberta | None:
    note = index.resolve(slug)
    if note is None:
        return None
    parsed = parse_note(vault.read_text(note.path), note.slug)
    corpo, topicos = renderer.render_note(parsed.body, resolve)
    return NotaAberta(note, parsed, corpo, topicos, first_heading(mask_code(parsed.body)) is not None)


def criar_nota(index: Index, vault: Vault, titulo: str, tags: list[str], categoria: str = "") -> str:
    """Cria a nota pelo template na categoria e reindexa. Devolve o caminho; erro = VaultError."""
    if titulo.strip() and index.resolve(Vault.filename_for(titulo)) is not None:
        raise VaultError(f"Já existe uma nota chamada {Vault.filename_for(titulo)!r}.")
    rel = vault.create_note(titulo, tags, categoria=categoria)
    index.update_paths({rel})
    return rel
