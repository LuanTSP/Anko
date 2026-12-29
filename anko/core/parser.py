"""Leitura de uma nota markdown: frontmatter, links, tags inline e flashcards.

Regras:
- Link: ``[[alvo]]``, ``[[alvo|texto]]``, ``[[alvo#seção]]``. Se a nota A contém
  ``[[B]]``, A e B estão ligadas (sem hierarquia: o grafo não tem direção).
- Embed: ``![[imagem.png]]`` é um anexo; ``![[nota]]`` conta como link.
- Tag inline: ``#tag`` ou ``#area/subarea`` (não pode ser só números).
- Flashcard de uma linha: ``frente :: verso`` (espaço dos dois lados de ``::``).
- Flashcard multilinha: linhas da frente, uma linha só com ``?``, linhas do verso
  até a primeira linha em branco.
Tudo dentro de blocos de código é ignorado.
"""

from __future__ import annotations

import hashlib
import io
import re
from dataclasses import dataclass
from pathlib import PurePosixPath

from ruamel.yaml import YAML
from ruamel.yaml.error import YAMLError

ATTACHMENT_EXTS = {
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".svg",
    ".webp",
    ".bmp",
    ".avif",
    ".ico",
    ".pdf",
    ".mp3",
    ".mp4",
    ".webm",
    ".ogg",
    ".wav",
    ".m4a",
    ".mov",
}

WIKILINK_RE = re.compile(r"(!?)\[\[([^\[\]\n]+?)\]\]")
TAG_RE = re.compile(r"(?<![\w/#&\]\)])#([\w][\w\-/]*)", re.UNICODE)
INLINE_CODE_RE = re.compile(r"(`+)[^\n]*?\1")
LIST_PREFIX_RE = re.compile(r"^\s*(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?")
SINGLE_CARD_RE = re.compile(r"^(?P<front>.*\S)\s+::\s+(?P<back>\S.*)$")
FENCE_RE = re.compile(r"^\s{0,3}(`{3,}|~{3,})")

_yaml = YAML(typ="safe", pure=True)


@dataclass
class Card:
    id: str
    front: str
    back: str
    line: int  # linha (1-based) no arquivo onde o cartão começa
    end: int = 0  # última linha (1-based) do cartão no arquivo


@dataclass
class Link:
    target: str  # nome da nota como escrito (sem #seção e sem |texto)
    embed: bool


@dataclass
class ParsedNote:
    meta: dict
    body: str
    title: str
    tags: list[str]
    links: list[Link]
    attachments: list[str]
    cards: list[Card]
    error: str | None = None


# --------------------------------------------------------------------------- #
# Frontmatter
# --------------------------------------------------------------------------- #
def split_frontmatter(text: str) -> tuple[str | None, str, int]:
    """Retorna (yaml_do_frontmatter | None, corpo, linhas_antes_do_corpo)."""
    if not (text.startswith("---\n") or text.startswith("---\r\n")):
        return None, text, 0
    lines = text.splitlines(keepends=True)
    for i in range(1, len(lines)):
        if lines[i].rstrip("\r\n") in ("---", "..."):
            fm = "".join(lines[1:i])
            body = "".join(lines[i + 1 :])
            return fm, body, i + 1
    return None, text, 0


def load_yaml(fm: str) -> dict:
    data = _yaml.load(io.StringIO(fm))
    return data if isinstance(data, dict) else {}


def normalize_tag(tag: str) -> str:
    return tag.strip().lstrip("#").strip().lower()


def is_valid_tag(tag: str) -> bool:
    t = tag.lstrip("#")
    return bool(re.fullmatch(r"[\w][\w\-/]*", t, re.UNICODE)) and not t.replace("/", "").isdigit()


def frontmatter_tags(meta: dict) -> list[str]:
    out: list[str] = []
    for key in ("tags", "tag"):
        value = meta.get(key)
        if value is None:
            continue
        items = value if isinstance(value, list) else re.split(r"[,\s]+", str(value))
        for item in items:
            if item is None:
                continue
            t = normalize_tag(str(item))
            if t and is_valid_tag(t):
                out.append(t)
    return out


# --------------------------------------------------------------------------- #
# Máscara de código
# --------------------------------------------------------------------------- #
def mask_code(text: str) -> str:
    """Substitui blocos e trechos de código por espaços, mantendo posições."""
    out: list[str] = []
    fence: str | None = None
    for line in text.splitlines(keepends=True):
        content = line.rstrip("\r\n")
        ending = line[len(content) :]
        m = FENCE_RE.match(content)
        if fence is None and m:
            fence = m.group(1)[0] * 3
            out.append(" " * len(content) + ending)
            continue
        if fence is not None:
            if content.strip().startswith(fence):
                fence = None
            out.append(" " * len(content) + ending)
            continue
        content = INLINE_CODE_RE.sub(lambda mm: " " * len(mm.group(0)), content)
        out.append(content + ending)
    return "".join(out)


def mask_wikilinks(text: str) -> str:
    return WIKILINK_RE.sub(lambda m: " " * len(m.group(0)), text)


# --------------------------------------------------------------------------- #
# Links, tags e cartões
# --------------------------------------------------------------------------- #
def link_target(inner: str) -> str:
    target = inner.split("|", 1)[0].split("#", 1)[0].split("^", 1)[0].strip()
    if target.lower().endswith(".md"):
        target = target[:-3]
    return target


def is_attachment(target: str) -> bool:
    return PurePosixPath(target).suffix.lower() in ATTACHMENT_EXTS


def link_key(target: str) -> str:
    """Chave de resolução: nome do arquivo (sem pasta), em minúsculas."""
    return PurePosixPath(target).name.lower()


def iter_inline_tags(masked: str):
    """Gera (início, fim, tag) das #tags no texto já mascarado."""
    clean = mask_wikilinks(masked)
    for m in TAG_RE.finditer(clean):
        tag = m.group(1).rstrip("/-")
        if not tag or tag.replace("/", "").isdigit():
            continue
        yield m.start(), m.start() + 1 + len(tag), tag


def card_id(front: str) -> str:
    norm = " ".join(front.split()).lower()
    return hashlib.sha1(norm.encode("utf-8")).hexdigest()[:12]


def extract_cards(masked_body: str, original_body: str, line_offset: int) -> list[Card]:
    mlines = masked_body.splitlines()
    olines = original_body.splitlines()
    used: set[int] = set()
    cards: list[Card] = []

    # Multilinha: frente / "?" / verso
    for i, line in enumerate(mlines):
        if line.strip() != "?":
            continue
        start = i
        while start > 0 and mlines[start - 1].strip() and mlines[start - 1].strip() != "?":
            start -= 1
        end = i + 1
        while end < len(mlines) and mlines[end].strip():
            end += 1
        if start == i or end == i + 1:
            continue
        if any(n in used for n in range(start, end)):
            continue
        front = "\n".join(olines[start:i]).strip()
        back = "\n".join(olines[i + 1 : end]).strip()
        used.update(range(start, end))
        cards.append(Card(card_id(front), front, back, start + 1 + line_offset, end + line_offset))

    # Uma linha: frente :: verso
    for i, line in enumerate(mlines):
        if i in used or "::" not in line:
            continue
        stripped = LIST_PREFIX_RE.sub("", olines[i]) if i < len(olines) else ""
        masked_stripped = LIST_PREFIX_RE.sub("", line)
        m = SINGLE_CARD_RE.match(masked_stripped)
        if not m:
            continue
        # posições na versão mascarada valem para a original (mesmo tamanho)
        front = stripped[: m.end("front")].strip()
        back = stripped[m.start("back") :].strip()
        if front.startswith("#"):
            continue
        cards.append(Card(card_id(front), front, back, i + 1 + line_offset, i + 1 + line_offset))

    cards.sort(key=lambda c: c.line)
    return cards


def strip_cards(body: str) -> str:
    """O corpo sem as linhas dos cartões (a leitura não mostra os flashcards)."""
    return strip_cards_map(body)[0]


def strip_cards_map(body: str) -> tuple[str, list[int]]:
    """Como ``strip_cards``, mais a linha original (0-based, no corpo) de cada linha que ficou."""
    lines = body.splitlines(keepends=True)
    cards = extract_cards(mask_code(body), body, 0)
    drop = {n for c in cards for n in range(c.line - 1, c.end)}
    kept = [i for i in range(len(lines)) if i not in drop]
    return "".join(lines[i] for i in kept), kept


def first_heading(body_masked: str) -> str | None:
    for line in body_masked.splitlines():
        m = re.match(r"^#\s+(.+?)\s*#*\s*$", line)
        if m:
            return m.group(1).strip()
    return None


def parse_note(text: str, stem: str) -> ParsedNote:
    fm_text, body, offset = split_frontmatter(text)
    meta: dict = {}
    error = None
    if fm_text is not None:
        try:
            meta = load_yaml(fm_text)
        except YAMLError as exc:
            error = f"Frontmatter inválido: {exc.__class__.__name__}"
    masked = mask_code(body)

    links: list[Link] = []
    attachments: list[str] = []
    seen_links: set[str] = set()
    for m in WIKILINK_RE.finditer(masked):
        target = link_target(m.group(2))
        if not target:
            continue
        if is_attachment(target):
            if target not in attachments:
                attachments.append(target)
            continue
        key = link_key(target)
        if key not in seen_links:
            seen_links.add(key)
            links.append(Link(target, bool(m.group(1))))

    tags: list[str] = []
    for t in frontmatter_tags(meta) + [normalize_tag(t) for _, _, t in iter_inline_tags(masked)]:
        if t not in tags:
            tags.append(t)

    title = str(meta.get("titulo") or meta.get("title") or first_heading(masked) or stem).strip()

    return ParsedNote(
        meta=meta,
        body=body,
        title=title,
        tags=tags,
        links=links,
        attachments=attachments,
        cards=extract_cards(masked, body, offset),
        error=error,
    )
