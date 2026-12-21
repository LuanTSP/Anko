"""Markdown -> HTML com [[wikilinks]], ![[embeds]], #tags e LaTeX (KaTeX no navegador)."""

from __future__ import annotations

import html
import re
from pathlib import PurePosixPath
from typing import Callable
from urllib.parse import quote, unquote

from markdown_it import MarkdownIt
from markdown_it.rules_inline import StateInline
from mdit_py_plugins.dollarmath import dollarmath_plugin
from mdit_py_plugins.footnote import footnote_plugin
from mdit_py_plugins.tasklists import tasklists_plugin

from .core.parser import TAG_RE, is_attachment, link_target

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".bmp", ".avif"}
SCHEME_RE = re.compile(r"^[a-z][a-z0-9+.\-]*:", re.I)

Resolver = Callable[[str], str | None]  # nome do link -> slug da nota (ou None)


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

    resolve: Resolver = env.get("resolve") or (lambda _n: None)
    if not target:  # [[#seção]] na própria nota
        return html.escape(alias or inner.lstrip("#"))
    section = inner.split("|", 1)[0].split("#", 1)[1].strip() if "#" in inner.split("|", 1)[0] else ""
    label = alias or (f"{target} › {section}" if section else target)
    slug = resolve(target)
    cls = "wikilink embed" if embed else "wikilink"
    if slug is None:
        return (f'<a class="{cls} quebrado" title="Nota não existe: criar" '
                f'href="/nova?titulo={quote(PurePosixPath(target).name)}">{html.escape(label)}</a>')
    return f'<a class="{cls}" href="{note_url(slug)}">{html.escape(label)}</a>'


def _render_hashtag(self, tokens, idx, options, env) -> str:
    tag = tokens[idx].meta["tag"]
    return f'<a class="tag" href="/notas?tag={quote(tag.lower())}">#{html.escape(tag)}</a>'


def _local(src: str) -> bool:
    return bool(src) and not SCHEME_RE.match(src) and not src.startswith(("/", "#"))


class Renderer:
    def __init__(self):
        md = MarkdownIt("commonmark", {"html": False, "breaks": False})
        md.enable(["table", "strikethrough"])
        md.use(dollarmath_plugin, allow_space=True, double_inline=True)
        md.use(footnote_plugin)
        md.use(tasklists_plugin)
        md.inline.ruler.before("link", "wikilink", _wikilink_rule)
        md.inline.ruler.before("link", "hashtag", _hashtag_rule)
        md.add_render_rule("wikilink", _render_wikilink)
        md.add_render_rule("hashtag", _render_hashtag)

        default_image = md.renderer.rules["image"]
        default_link_open = md.renderer.rules.get("link_open")

        def image(self_, tokens, idx, options, env):
            tok = tokens[idx]
            src = tok.attrGet("src") or ""
            if _local(src):
                tok.attrSet("src", file_url(unquote(src)))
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
