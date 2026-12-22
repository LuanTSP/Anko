"""Índice SQLite do vault. É só um cache: pode ser apagado e é recriado."""

from __future__ import annotations

import html
import re
import sqlite3
import threading
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

from .parser import link_key, parse_note
from .vault import Vault

SCHEMA_VERSION = 2

SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS notes (
    path TEXT PRIMARY KEY,
    slug TEXT NOT NULL,
    slug_lc TEXT NOT NULL,
    title TEXT NOT NULL,
    mtime REAL NOT NULL,
    size INTEGER NOT NULL,
    created TEXT,
    updated TEXT,
    error TEXT
);
CREATE INDEX IF NOT EXISTS notes_slug_lc ON notes(slug_lc);
CREATE TABLE IF NOT EXISTS links (
    src TEXT NOT NULL,
    target TEXT NOT NULL,
    target_lc TEXT NOT NULL,
    embed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS links_src ON links(src);
CREATE INDEX IF NOT EXISTS links_target ON links(target_lc);
CREATE TABLE IF NOT EXISTS tags (path TEXT NOT NULL, tag TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS tags_tag ON tags(tag);
CREATE INDEX IF NOT EXISTS tags_path ON tags(path);
CREATE TABLE IF NOT EXISTS cards (
    id TEXT NOT NULL,
    path TEXT NOT NULL,
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    line INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cards_path ON cards(path);
CREATE INDEX IF NOT EXISTS cards_id ON cards(id);
CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
    path UNINDEXED, title, body, tokenize = 'unicode61 remove_diacritics 2'
);
"""


@dataclass
class NoteRow:
    path: str
    slug: str
    title: str
    mtime: float
    created: str | None
    updated: str | None
    error: str | None
    tags: list[str]


def _s(value) -> str | None:
    return None if value is None else str(value)


class Index:
    def __init__(self, db_path: Path, vault: Vault):
        self.vault = vault
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self.conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("PRAGMA synchronous=NORMAL")
        self.version = 0  # incrementa a cada mudança (invalida caches)
        self._init_schema()

    def _init_schema(self) -> None:
        with self.lock:
            cur = self.conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='meta'")
            if cur.fetchone():
                row = self.conn.execute("SELECT value FROM meta WHERE key='schema'").fetchone()
                if not row or int(row["value"]) != SCHEMA_VERSION:
                    self._drop_all()
            self.conn.executescript(SCHEMA)
            self.conn.execute("INSERT OR REPLACE INTO meta(key, value) VALUES('schema', ?)", (str(SCHEMA_VERSION),))
            self.conn.commit()

    def _drop_all(self) -> None:
        for (name,) in self.conn.execute(
            "SELECT name FROM sqlite_master WHERE type IN ('table') AND name NOT LIKE 'sqlite_%' "
            "AND name NOT LIKE 'notes_fts_%'"
        ).fetchall():
            self.conn.execute(f'DROP TABLE IF EXISTS "{name}"')

    def close(self) -> None:
        with self.lock:
            self.conn.close()

    # ------------------------------------------------------------------ escrita
    def full_sync(self) -> int:
        """Sincroniza o índice com o disco (mtime/tamanho). Retorna nº de mudanças."""
        changes = 0
        with self.lock:
            known = {
                r["path"]: (r["mtime"], r["size"]) for r in self.conn.execute("SELECT path, mtime, size FROM notes")
            }
            seen = set()
            for rel, p in self.vault.iter_note_files():
                seen.add(rel)
                try:
                    st = p.stat()
                except FileNotFoundError:
                    continue
                if known.get(rel) != (st.st_mtime, st.st_size):
                    self._index_file(rel, p)
                    changes += 1
            for rel in set(known) - seen:
                self._remove(rel)
                changes += 1
            if changes:
                self.conn.commit()
                self.version += 1
        return changes

    def update_paths(self, rels: set[str]) -> None:
        with self.lock:
            for rel in rels:
                try:
                    p = self.vault.abs(rel)
                except Exception:
                    continue
                if p.is_file() and self.vault.is_note_rel(rel):
                    self._index_file(rel, p)
                else:
                    self._remove(rel)
            self.conn.commit()
            self.version += 1

    def _index_file(self, rel: str, p: Path) -> None:
        try:
            text = p.read_text(encoding="utf-8", errors="replace")
            st = p.stat()
        except FileNotFoundError:
            self._remove(rel)
            return
        stem = PurePosixPath(rel).stem
        note = parse_note(text, stem)
        self._remove(rel)
        c = self.conn
        c.execute(
            "INSERT INTO notes(path, slug, slug_lc, title, mtime, size, created, updated, error) "
            "VALUES(?,?,?,?,?,?,?,?,?)",
            (
                rel,
                stem,
                stem.lower(),
                note.title,
                st.st_mtime,
                st.st_size,
                _s(note.meta.get("criado") or note.meta.get("created")),
                _s(note.meta.get("atualizado") or note.meta.get("updated")),
                note.error,
            ),
        )
        c.executemany(
            "INSERT INTO links(src, target, target_lc, embed) VALUES(?,?,?,?)",
            [(rel, lk.target, link_key(lk.target), int(lk.embed)) for lk in note.links],
        )
        c.executemany("INSERT INTO tags(path, tag) VALUES(?,?)", [(rel, t) for t in note.tags])
        c.executemany(
            "INSERT INTO cards(id, path, front, back, line) VALUES(?,?,?,?,?)",
            [(cd.id, rel, cd.front, cd.back, cd.line) for cd in note.cards],
        )
        c.execute("INSERT INTO notes_fts(path, title, body) VALUES(?,?,?)", (rel, note.title, note.body))

    def _remove(self, rel: str) -> None:
        c = self.conn
        for table, col in (
            ("notes", "path"),
            ("links", "src"),
            ("tags", "path"),
            ("cards", "path"),
            ("notes_fts", "path"),
        ):
            c.execute(f"DELETE FROM {table} WHERE {col} = ?", (rel,))

    # ------------------------------------------------------------------ leitura
    def _rows(self, sql: str, params=()) -> list[sqlite3.Row]:
        with self.lock:
            return self.conn.execute(sql, params).fetchall()

    def _tags_by_path(self) -> dict[str, list[str]]:
        out: dict[str, list[str]] = {}
        for r in self._rows("SELECT path, tag FROM tags ORDER BY rowid"):
            out.setdefault(r["path"], []).append(r["tag"])
        return out

    def _note_rows(self, rows, tags_map=None) -> list[NoteRow]:
        tags_map = tags_map if tags_map is not None else self._tags_by_path()
        return [
            NoteRow(
                r["path"],
                r["slug"],
                r["title"],
                r["mtime"],
                r["created"],
                r["updated"],
                r["error"],
                tags_map.get(r["path"], []),
            )
            for r in rows
        ]

    def note_count(self) -> int:
        return self._rows("SELECT COUNT(*) AS n FROM notes")[0]["n"]

    def all_notes(self, order: str = "title") -> list[NoteRow]:
        orders = {"title": "title COLLATE NOCASE", "recent": "mtime DESC"}
        return self._note_rows(self._rows(f"SELECT * FROM notes ORDER BY {orders.get(order, orders['title'])}"))

    def get_by_path(self, rel: str) -> NoteRow | None:
        rows = self._rows("SELECT * FROM notes WHERE path = ?", (rel,))
        return self._note_rows(rows)[0] if rows else None

    def resolve(self, name: str) -> NoteRow | None:
        """Resolve um nome de link ([[nome]]) ou slug para uma nota."""
        rows = self._rows(
            "SELECT * FROM notes WHERE slug_lc = ? ORDER BY length(path), path LIMIT 1",
            (link_key(name),),
        )
        return self._note_rows(rows)[0] if rows else None

    def slug_map(self) -> dict[str, str]:
        """slug_lc -> path (primeira ocorrência por caminho mais curto)."""
        out: dict[str, str] = {}
        for r in self._rows("SELECT slug_lc, path FROM notes ORDER BY length(path), path"):
            out.setdefault(r["slug_lc"], r["path"])
        return out

    def all_edges(self) -> list[tuple[str, str, str]]:
        """(src, target_lc, target_como_escrito)."""
        return [(r["src"], r["target_lc"], r["target"]) for r in self._rows("SELECT src, target_lc, target FROM links")]

    def outgoing(self, rel: str) -> list[tuple[str, NoteRow | None]]:
        smap = self.slug_map()
        out = []
        for r in self._rows("SELECT target, target_lc FROM links WHERE src = ? ORDER BY rowid", (rel,)):
            path = smap.get(r["target_lc"])
            out.append((r["target"], self.get_by_path(path) if path else None))
        return out

    def incoming(self, rel: str) -> list[NoteRow]:
        note = self.get_by_path(rel)
        if not note:
            return []
        smap = self.slug_map()
        if smap.get(note.slug.lower()) != rel:
            return []  # nome duplicado: links resolvem para outra nota
        rows = self._rows(
            "SELECT DISTINCT n.* FROM links l JOIN notes n ON n.path = l.src "
            "WHERE l.target_lc = ? AND l.src != ? ORDER BY n.title COLLATE NOCASE",
            (note.slug.lower(), rel),
        )
        return self._note_rows(rows)

    def tag_counts(self) -> list[tuple[str, int]]:
        return [
            (r["tag"], r["n"])
            for r in self._rows("SELECT tag, COUNT(DISTINCT path) AS n FROM tags GROUP BY tag ORDER BY tag")
        ]

    def paths_with_tag(self, tag: str, include_children: bool = False) -> list[str]:
        if include_children:
            rows = self._rows(
                "SELECT DISTINCT path FROM tags WHERE tag = ? OR tag LIKE ? ESCAPE '\\' ORDER BY path",
                (tag, _like_prefix(tag) + "/%"),
            )
        else:
            rows = self._rows("SELECT DISTINCT path FROM tags WHERE tag = ? ORDER BY path", (tag,))
        return [r["path"] for r in rows]

    def cards(self) -> list[sqlite3.Row]:
        return self._rows(
            "SELECT c.id, c.path, c.front, c.back, c.line, n.title FROM cards c "
            "JOIN notes n ON n.path = c.path ORDER BY c.path, c.line"
        )

    def cards_for(self, rel: str) -> list[sqlite3.Row]:
        return self._rows("SELECT * FROM cards WHERE path = ? ORDER BY line", (rel,))

    def fts(self, query: str, limit: int = 50) -> list[tuple[str, str]]:
        """Busca de texto completo. Retorna (path, trecho_html)."""
        tokens = re.findall(r"[\w\-]+", query, re.UNICODE)
        if not tokens:
            return []
        q = " ".join('"' + t.replace('"', "") + '"*' for t in tokens)
        try:
            rows = self._rows(
                "SELECT path, snippet(notes_fts, 2, char(2), char(3), '…', 12) AS snip "
                "FROM notes_fts WHERE notes_fts MATCH ? ORDER BY bm25(notes_fts, 0, 5.0, 1.0) LIMIT ?",
                (q, limit),
            )
        except sqlite3.OperationalError:
            return []
        return [
            (r["path"], html.escape(r["snip"] or "").replace("\x02", "<mark>").replace("\x03", "</mark>")) for r in rows
        ]


def _like_prefix(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
