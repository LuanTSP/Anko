"""Esquema do índice SQLite e a linha de nota que as consultas devolvem.

Mudou o esquema? Suba ``SCHEMA_VERSION``: o índice é só cache e é recriado do vault.
"""

from __future__ import annotations

from dataclasses import dataclass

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
