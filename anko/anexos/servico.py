"""Anexos (imagens) do vault: listar para o autocompletar e salvar o que o editor envia."""

from __future__ import annotations

import re
from pathlib import PurePosixPath

from ..core.render import IMAGE_EXTS
from ..core.vault import ATTACH_DIR, INVALID_FILENAME_CHARS, Vault

LIMITE_BYTES = 20 * 1024 * 1024


class AnexoError(Exception):
    pass


def listar_imagens(vault: Vault) -> list[str]:
    """Imagens em ``anexos/`` (com subpastas), como se escrevem no link: ``foto.png``, ``sub/x.png``."""
    raiz = vault.abs(ATTACH_DIR)
    if not raiz.is_dir():
        return []
    out = [
        p.relative_to(raiz).as_posix()
        for p in raiz.rglob("*")
        if p.is_file()
        and p.suffix.lower() in IMAGE_EXTS
        and not any(x.startswith(".") for x in p.relative_to(raiz).parts)
    ]
    return sorted(out, key=str.lower)


def nome_seguro(nome: str) -> str:
    """Só o nome do arquivo, sem caracteres que quebram links ou o sistema de arquivos."""
    base = PurePosixPath(nome.replace("\\", "/")).name
    base = re.sub(r"\s+", " ", INVALID_FILENAME_CHARS.sub("", base)).strip()
    i = base.rfind(".")
    stem, ext = (base[:i], base[i:].lower()) if i >= 0 else (base, "")
    stem = stem.strip().lstrip(".").strip()  # sem arquivo oculto
    if ext not in IMAGE_EXTS:
        raise AnexoError("Só imagens: " + ", ".join(sorted(IMAGE_EXTS)) + ".")
    return (stem[:120] or "imagem") + ext


def salvar_imagem(vault: Vault, nome: str, dados: bytes) -> str:
    """Grava em ``anexos/`` com nome único (``x.png``, ``x-1.png``…). Devolve o nome usado."""
    if not dados:
        raise AnexoError("Arquivo vazio.")
    if len(dados) > LIMITE_BYTES:
        raise AnexoError(f"Arquivo grande demais (máximo {LIMITE_BYTES // 1024 // 1024} MB).")
    base = nome_seguro(nome)
    stem, ext = PurePosixPath(base).stem, PurePosixPath(base).suffix
    final, i = base, 0
    while vault.abs(f"{ATTACH_DIR}/{final}").exists():
        i += 1
        final = f"{stem}-{i}{ext}"
    vault.atomic_write_bytes(f"{ATTACH_DIR}/{final}", dados)
    return final
