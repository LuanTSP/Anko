"""Notas: abrir (ler e renderizar) e criar pelo template.

Nomes são únicos no vault inteiro: os ``[[links]]`` resolvem pelo nome, então dois arquivos
iguais em pastas diferentes seriam ambíguos.
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field

from ..core.index import Index, NoteRow
from ..core.parser import ParsedNote, first_heading, mask_code, normalize_tag, parse_note, strip_cards_map
from ..core.render import Outline, Renderer, Resolver
from ..core.vault import Vault, VaultError


@dataclass
class NotaAberta:
    nota: NoteRow
    parsed: ParsedNote
    corpo: str  # HTML
    topicos: Outline
    tem_titulo: bool  # o corpo já tem um "# título"
    versao: str = ""  # hash do texto lido (o editor usa para detectar mudança no disco)
    links: list[tuple[str, NoteRow | None]] = field(default_factory=list)  # (alvo escrito, nota ou None)
    backlinks: list[NoteRow] = field(default_factory=list)

    @property
    def nivel_min(self) -> int:
        return min((t[0] for t in self.topicos), default=1)


def separar_tags(raw: str) -> list[str]:
    """Tags digitadas separadas por espaço ou vírgula, já normalizadas."""
    return [normalize_tag(t) for t in re.split(r"[,\s]+", raw or "") if normalize_tag(t)]


def versao_texto(texto: str) -> str:
    return hashlib.sha256(texto.encode("utf-8")).hexdigest()[:16]


def links_da_nota(index: Index, path: str) -> list[tuple[str, NoteRow | None]]:
    """Links de saída sem repetição (pelo destino), na ordem do texto; quebrados com ``None``."""
    vistos: set[str] = set()
    out = []
    for alvo, nota in index.outgoing(path):
        chave = nota.path if nota else alvo.lower()
        if chave in vistos or (nota and nota.path == path):
            continue
        vistos.add(chave)
        out.append((alvo, nota))
    return out


def abrir_nota(index: Index, vault: Vault, renderer: Renderer, resolve: Resolver, slug: str) -> NotaAberta | None:
    note = index.resolve(slug)
    if note is None:
        return None
    texto = vault.read_text(note.path)
    parsed = parse_note(texto, note.slug)
    texto_leitura, linhas = strip_cards_map(parsed.body)
    corpo, topicos = renderer.render_note(texto_leitura, resolve, linhas)
    return NotaAberta(
        note,
        parsed,
        corpo,
        topicos,
        first_heading(mask_code(parsed.body)) is not None,
        versao=versao_texto(texto),
        links=links_da_nota(index, note.path),
        backlinks=index.incoming(note.path),
    )


def criar_nota(index: Index, vault: Vault, titulo: str, tags: list[str], categoria: str = "") -> str:
    """Cria a nota pelo template na categoria e reindexa. Devolve o caminho; erro = VaultError."""
    if titulo.strip() and index.resolve(Vault.filename_for(titulo)) is not None:
        raise VaultError(f"Já existe uma nota chamada {Vault.filename_for(titulo)!r}.")
    rel = vault.create_note(titulo, tags, categoria=categoria)
    index.update_paths({rel})
    return rel
