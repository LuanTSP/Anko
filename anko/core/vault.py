"""Acesso ao vault: layout, varredura de arquivos, gravação atômica, nova nota."""

from __future__ import annotations

import json
import os
import re
import tempfile
from datetime import datetime
from pathlib import Path

from .parser import is_valid_tag, normalize_tag

NOTES_DIR = "notas"
ATTACH_DIR = "anexos"
TEMPLATES_DIR = "templates"
ANKO_DIR = ".anko"
REVIEWS_DIR = ".anko/reviews"
TEMPLATE_FILE = "templates/nota.md"

IGNORED_DIRS = {TEMPLATES_DIR, ANKO_DIR, ".obsidian", ".stfolder", ".stversions", ".trash", ".git"}
CONFLICT_MARK = ".sync-conflict-"

DEFAULT_TEMPLATE = """---
id: {{id}}
titulo: {{titulo}}
criado: {{data}}
atualizado: {{data}}
tags: [{{tags}}]
---

# {{titulo_texto}}

"""

DEFAULT_STIGNORE = """// Gerado pelo Anko: arquivos temporários que não devem ser sincronizados
*.anko-tmp
.obsidian/workspace*.json
"""

INVALID_FILENAME_CHARS = re.compile(r'[\\/:*?"<>|#^\[\]\x00-\x1f]')


class VaultError(Exception):
    pass


class Vault:
    def __init__(self, root: Path):
        self.root = Path(root).resolve()

    # ------------------------------------------------------------------ layout
    def ensure_layout(self) -> None:
        for d in (NOTES_DIR, ATTACH_DIR, TEMPLATES_DIR, REVIEWS_DIR):
            (self.root / d).mkdir(parents=True, exist_ok=True)
        tpl = self.root / TEMPLATE_FILE
        if not tpl.exists():
            self.atomic_write(TEMPLATE_FILE, DEFAULT_TEMPLATE)
        stignore = self.root / ".stignore"
        if not stignore.exists():
            self.atomic_write(".stignore", DEFAULT_STIGNORE)

    # ------------------------------------------------------------------ paths
    def rel(self, path: Path) -> str:
        return Path(path).resolve().relative_to(self.root).as_posix()

    def abs(self, rel: str) -> Path:
        p = (self.root / rel).resolve()
        if p != self.root and self.root not in p.parents:
            raise VaultError("Caminho fora do vault.")
        return p

    @staticmethod
    def is_ignored_rel(rel: str) -> bool:
        parts = rel.split("/")
        if any(part in IGNORED_DIRS for part in parts[:-1]):
            return True
        return any(part.startswith(".") for part in parts)

    @staticmethod
    def is_conflict(rel: str) -> bool:
        return CONFLICT_MARK in rel.rsplit("/", 1)[-1]

    def is_note_rel(self, rel: str) -> bool:
        return rel.lower().endswith(".md") and not self.is_ignored_rel(rel) and not self.is_conflict(rel)

    def iter_note_files(self):
        for dirpath, dirnames, filenames in os.walk(self.root):
            dirnames[:] = [d for d in dirnames if d not in IGNORED_DIRS and not d.startswith(".")]
            for name in filenames:
                p = Path(dirpath) / name
                rel = self.rel(p)
                if self.is_note_rel(rel):
                    yield rel, p

    def conflict_files(self) -> list[str]:
        out = []
        for dirpath, dirnames, filenames in os.walk(self.root):
            dirnames[:] = [d for d in dirnames if d not in {".stversions", ".git", ".trash"}]
            for name in filenames:
                if CONFLICT_MARK in name:
                    out.append(self.rel(Path(dirpath) / name))
        return sorted(out)

    def find_attachment(self, name: str) -> Path | None:
        """Resolve um anexo pelo nome, como o Obsidian (pasta anexos/ primeiro)."""
        base = Path(name).name
        if not base or base.startswith("."):
            return None
        direct = self.abs(f"{ATTACH_DIR}/{base}")
        if direct.is_file():
            return direct
        try:
            candidate = self.abs(name)
            if candidate.is_file():
                return candidate
        except VaultError:
            pass
        for dirpath, dirnames, filenames in os.walk(self.root):
            dirnames[:] = [d for d in dirnames if not d.startswith(".")]
            if base in filenames:
                return Path(dirpath) / base
        return None

    # ------------------------------------------------------------------ I/O
    def read_text(self, rel: str) -> str:
        return self.abs(rel).read_text(encoding="utf-8")

    def atomic_write(self, rel: str, text: str) -> None:
        target = self.abs(rel)
        target.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".anko-tmp", dir=target.parent)
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="") as fh:
                fh.write(text)
                fh.flush()
                os.fsync(fh.fileno())
            if target.exists():
                os.chmod(tmp, target.stat().st_mode & 0o777)
            else:
                os.chmod(tmp, 0o644)
            os.replace(tmp, target)
        except BaseException:
            if os.path.exists(tmp):
                os.unlink(tmp)
            raise

    # ------------------------------------------------------------------ notas
    @staticmethod
    def filename_for(title: str) -> str:
        name = INVALID_FILENAME_CHARS.sub("", title).strip().strip(".")
        name = re.sub(r"\s+", " ", name)
        if not name:
            raise VaultError("Título inválido para nome de arquivo.")
        return name[:150]

    def render_template(self, title: str, tags: list[str], now: datetime) -> str:
        tpl_path = self.root / TEMPLATE_FILE
        tpl = tpl_path.read_text(encoding="utf-8") if tpl_path.exists() else DEFAULT_TEMPLATE
        values = {
            "id": now.strftime("%Y%m%d-%H%M%S"),
            "titulo": json.dumps(title, ensure_ascii=False),
            "titulo_texto": title,
            "data": now.strftime("%Y-%m-%d"),
            "tags": ", ".join(tags),
        }
        return re.sub(r"\{\{(\w+)\}\}", lambda m: values.get(m.group(1), m.group(0)), tpl)

    def create_note(
        self,
        title: str,
        tags: list[str] | None = None,
        parent_rel: str | None = None,
        now: datetime | None = None,
        categoria: str = "",
    ) -> str:
        title = title.strip()
        if not title:
            raise VaultError("O título é obrigatório.")
        clean_tags: list[str] = []
        for t in tags or []:
            nt = normalize_tag(t)
            if not nt:
                continue
            if not is_valid_tag(nt):
                raise VaultError(f"Tag inválida: {t!r}")
            if nt not in clean_tags:
                clean_tags.append(nt)
        name = self.filename_for(title)
        categoria = categoria.strip("/")
        pasta = f"{NOTES_DIR}/{categoria}" if categoria else NOTES_DIR
        if categoria and (any(p.startswith(".") for p in categoria.split("/")) or not self.abs(pasta).is_dir()):
            raise VaultError(f"Categoria {categoria!r} não encontrada.")
        rel = f"{pasta}/{name}.md"
        target = self.abs(rel)
        if target.exists():
            raise VaultError(f"Já existe uma nota chamada {name!r}.")
        now = now or datetime.now().astimezone()
        self.atomic_write(rel, self.render_template(title, clean_tags, now))
        if parent_rel:
            parent_text = self.read_text(parent_rel)
            if parent_text and not parent_text.endswith("\n"):
                parent_text += "\n"
            parent_text += f"\n[[{name}]]\n"
            self.atomic_write(parent_rel, parent_text)
        return rel

    # ------------------------------------------------------------------ revisões
    def reviews_dir(self) -> Path:
        return self.root / REVIEWS_DIR
