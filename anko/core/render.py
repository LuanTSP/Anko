"""Markdown -> HTML com [[wikilinks]], ![[embeds]], #tags e LaTeX (KaTeX no navegador)."""

from __future__ import annotations

import html
import re
import unicodedata
from collections.abc import Callable
from pathlib import PurePosixPath
from urllib.parse import quote, unquote

from markdown_it import MarkdownIt
from markdown_it.rules_inline import StateInline
from mdit_py_plugins.dollarmath import dollarmath_plugin
from mdit_py_plugins.footnote import footnote_plugin
from mdit_py_plugins.tasklists import tasklists_plugin

from .parser import TAG_RE, is_attachment, link_target

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".bmp", ".avif"}
SCHEME_RE = re.compile(r"^[a-z][a-z0-9+.\-]*:", re.I)

Resolver = Callable[[str], str | None]  # nome do link -> slug da nota (ou None)
Outline = list[tuple[int, str, str]]  # (nível, texto, id)


def heading_slug(text: str) -> str:
    """Id de âncora de um cabeçalho (o mesmo cálculo serve para [[#Seção]])."""
    s = unicodedata.normalize("NFKC", text).strip().lower()
    s = re.sub(r"[^\w\s-]", "", s, flags=re.UNICODE)
    s = re.sub(r"[\s_]+", "-", s).strip("-")
    return s or "secao"


def anchor_href(section: str) -> str:
    return "#" + quote(heading_slug(section), safe="")


def note_url(slug: str) -> str:
    return "/nota/" + quote(slug, safe="")


def file_url(target: str) -> str:
    return "/arquivo/" + quote(target, safe="/")


def _wikilink_rule(state: StateInline, silent: bool) -> bool:
    src, pos = state.src, state.pos
    embed = src.startswith("![[", pos)
    if not embed and not src.startswith("[[", pos):
        return False
    start = pos + (3 if embed else 2)
    end = src.find("]]", start)
    if end == -1 or "\n" in src[start:end] or "[" in src[start:end] or start == end:
        return False
    if not silent:
        tok = state.push("wikilink", "", 0)
        tok.meta = {"inner": src[start:end], "embed": embed}
    state.pos = end + 2
    return True


def _hashtag_rule(state: StateInline, silent: bool) -> bool:
    if state.src[state.pos] != "#":
        return False
    m = TAG_RE.match(state.src, state.pos)
    if not m:
        return False
    tag = m.group(1).rstrip("/-")
    if not tag or tag.replace("/", "").isdigit():
        return False
    if not silent:
        tok = state.push("hashtag", "", 0)
        tok.meta = {"tag": tag}
    state.pos += 1 + len(tag)
    return True


def _render_wikilink(self, tokens, idx, options, env) -> str:
    inner: str = tokens[idx].meta["inner"]
    embed: bool = tokens[idx].meta["embed"]
    target = link_target(inner)
    alias = inner.split("|", 1)[1].strip() if "|" in inner else None

    if is_attachment(target):
        url = file_url(target)
        if embed and PurePosixPath(target).suffix.lower() in IMAGE_EXTS:
            width = f' width="{int(alias)}"' if alias and alias.isdigit() else ""
            alt = html.escape(alias if alias and not alias.isdigit() else PurePosixPath(target).name)
            return f'<img src="{url}" alt="{alt}" loading="lazy"{width}>'
        return f'<a class="anexo" href="{url}">{html.escape(alias or PurePosixPath(target).name)}</a>'

    head = inner.split("|", 1)[0]
    section = head.split("#", 1)[1].strip() if "#" in head else ""
    if not target:  # [[#seção]] na própria nota
        label = alias or section
        if not section:
            return html.escape(label)
        return f'<a class="wikilink secao" href="{anchor_href(section)}">{html.escape(label)}</a>'
    label = alias or (f"{target} › {section}" if section else target)
    resolve: Resolver = env.get("resolve") or (lambda _n: None)
    slug = resolve(target)
    cls = "wikilink embed" if embed else "wikilink"
    if slug is None:
        return (
            f'<a class="{cls} quebrado" title="Nota não existe: criar" '
            f'href="/nova?titulo={quote(PurePosixPath(target).name)}">{html.escape(label)}</a>'
        )
    href = note_url(slug) + (anchor_href(section) if section else "")
    return f'<a class="{cls}" href="{href}">{html.escape(label)}</a>'


def _inline_text(inline) -> str:
    parts = []
    for child in inline.children or []:
        if child.type in ("text", "code_inline", "math_inline"):
            parts.append(child.content)
        elif child.type == "wikilink":
            inner = child.meta["inner"]
            parts.append(inner.split("|", 1)[1] if "|" in inner else link_target(inner))
        elif child.type == "hashtag":
            parts.append("#" + child.meta["tag"])
        elif child.type in ("softbreak", "hardbreak"):
            parts.append(" ")
    return "".join(parts).strip() or inline.content.strip()


def _heading_ids(state) -> None:
    """Regra de core: id único em cada cabeçalho + lista de tópicos em env['outline']."""
    seen: dict[str, int] = {}
    outline: Outline = []
    tokens = state.tokens
    for i, tok in enumerate(tokens):
        if tok.type != "heading_open" or i + 1 >= len(tokens):
            continue
        text = _inline_text(tokens[i + 1])
        base = heading_slug(text)
        seen[base] = seen.get(base, 0) + 1
        hid = base if seen[base] == 1 else f"{base}-{seen[base]}"
        tok.attrSet("id", hid)
        outline.append((int(tok.tag[1]), text, hid))
    if isinstance(state.env, dict):
        state.env["outline"] = outline


# blocos que ganham data-linha (a linha de origem no corpo): a leitura edita o texto por ela
_BLOCOS_COM_LINHA = {
    "paragraph_open",
    "heading_open",
    "list_item_open",
    "blockquote_open",
    "table_open",
    "tr_open",
    "fence",
    "code_block",
    "math_block",
    "math_block_eqno",
    "hr",
}


def _source_lines(state) -> None:
    """Regra de core: ``data-linha`` (0-based, no corpo original) nos blocos, só em ``render_note``.

    ``env['line_map']`` traduz a linha do texto renderizado para a do corpo (os cards saem antes)."""
    env = state.env if isinstance(state.env, dict) else {}
    line_map: list[int] | None = env.get("line_map")
    if line_map is None:
        return
    for tok in state.tokens:
        if tok.type in _BLOCOS_COM_LINHA and tok.map:
            n = tok.map[0]
            tok.attrSet("data-linha", str(line_map[n] if n < len(line_map) else n))


def _render_hashtag(self, tokens, idx, options, env) -> str:
    tag = tokens[idx].meta["tag"]
    return (
        f'<a class="tag" data-tag="{html.escape(tag.lower())}" '
        f'href="/notas?tag={quote(tag.lower())}">#{html.escape(tag)}</a>'
    )


def _local(src: str) -> bool:
    return bool(src) and not SCHEME_RE.match(src) and not src.startswith(("/", "#"))


class Renderer:
    def __init__(self):
        md = MarkdownIt("commonmark", {"html": False, "breaks": False})
        md.enable(["table", "strikethrough"])
        md.use(dollarmath_plugin, allow_space=True, double_inline=True)
        md.use(footnote_plugin)
        md.use(tasklists_plugin, enabled=True)  # a leitura marca e desmarca (grava no .md)
        md.inline.ruler.before("link", "wikilink", _wikilink_rule)
        md.inline.ruler.before("link", "hashtag", _hashtag_rule)
        md.add_render_rule("wikilink", _render_wikilink)
        md.add_render_rule("hashtag", _render_hashtag)
        md.core.ruler.push("heading_ids", _heading_ids)
        md.core.ruler.push("source_lines", _source_lines)

        default_image = md.renderer.rules["image"]
        default_link_open = md.renderer.rules.get("link_open")

        def image(self_, tokens, idx, options, env):
            tok = tokens[idx]
            src = tok.attrGet("src") or ""
            if _local(src):
                tok.attrSet("src", file_url(unquote(src)))
            elif SCHEME_RE.match(src):
                tok.attrSet("referrerpolicy", "no-referrer")  # imagem online: o site não vê de qual nota veio
            tok.attrSet("loading", "lazy")
            return default_image(tokens, idx, options, env)

        def link_open(self_, tokens, idx, options, env):
            tok = tokens[idx]
            href = tok.attrGet("href") or ""
            if _local(href):
                path = unquote(href.split("#", 1)[0])
                if path.lower().endswith(".md"):
                    resolve: Resolver = env.get("resolve") or (lambda _n: None)
                    slug = resolve(PurePosixPath(path).stem)
                    tok.attrSet("href", note_url(slug) if slug else "/nova?titulo=" + quote(PurePosixPath(path).stem))
                elif is_attachment(path):
                    tok.attrSet("href", file_url(path))
            elif SCHEME_RE.match(href):
                tok.attrSet("target", "_blank")
                tok.attrSet("rel", "noopener noreferrer")
            if default_link_open:
                return default_link_open(tokens, idx, options, env)
            return self_.renderToken(tokens, idx, options, env)

        md.add_render_rule("image", image)
        md.add_render_rule("link_open", link_open)
        self.md = md

    def render(self, text: str, resolve: Resolver | None = None) -> str:
        return self.md.render(text, {"resolve": resolve})

    def render_note(
        self, text: str, resolve: Resolver | None = None, line_map: list[int] | None = None
    ) -> tuple[str, Outline]:
        """Renderiza uma nota e devolve também os tópicos (cabeçalhos com âncoras).

        Os blocos ganham ``data-linha``: a linha no texto ou, com ``line_map``, a linha original."""
        env: dict = {
            "resolve": resolve,
            "line_map": line_map if line_map is not None else list(range(text.count("\n") + 1)),
        }
        out = self.md.render(text, env)
        return out, env.get("outline", [])
