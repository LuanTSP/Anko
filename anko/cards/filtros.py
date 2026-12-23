"""Filtros dos cards vindos da interface: quais notas entram, tags e categorias digitadas."""

from __future__ import annotations

from ..categorias.servico import categoria_de, categorias_aprox, em_alguma, tags_aprox
from ..core.index import Index
from ..core.parser import normalize_tag


def allowed_paths(
    index: Index, tags: list[str] | None = None, nota: str | None = None, categorias: list[str] | None = None
) -> set[str] | None:
    """Notas cujos cards entram no filtro; None = todas.

    Tags: qualquer uma das marcadas (só a tag exata: tags não têm hierarquia). Categorias: qualquer uma das marcadas
    (inclui subcategorias). Tags e categorias juntas: a nota precisa passar nos dois.
    """
    allowed: set[str] | None = None
    if tags:
        allowed = set()
        for t in tags:
            allowed.update(index.paths_with_tag(t))
    if categorias:
        base = allowed if allowed is not None else {n.path for n in index.all_notes()}
        allowed = {p for p in base if em_alguma(p, categorias)}
    if nota:
        allowed = {nota} if allowed is None else allowed & {nota}
    return allowed


def resolver_filtros(index: Index, tag: list[str], nota: str, cat: list[str] | None = None):
    """Tags normalizadas, categorias e a nota do filtro (aceita slug ou caminho)."""
    tags = [normalize_tag(t) for t in tag if normalize_tag(t)]
    cats = [c.strip("/") for c in (cat or []) if c.strip("/")]
    note = (index.get_by_path(nota) or index.resolve(nota)) if nota else None
    return tags, cats, note


def somar_digitados(index: Index, tags: list[str], cats: list[str], consulta) -> tuple[list[str], list[str]]:
    """Soma aos filtros do painel o ``#tag``/``@categoria`` digitado, trocado pelos nomes parecidos que existem.

    Um termo sem nada parecido fica como está (e não casa com nada), para não virar "tudo".
    """
    f_tags, f_cats = list(tags), list(cats)
    todas_tags = [t for t, _ in index.tag_counts()]
    todas_cats = sorted({x for n in index.all_notes() if (x := categoria_de(n.path))})
    for t in consulta.tags:
        f_tags += [x for x in (tags_aprox(t, todas_tags) or [t]) if x not in f_tags]
    for c in consulta.categorias:
        f_cats += [x for x in (categorias_aprox(c, todas_cats) or [c]) if x not in f_cats]
    return f_tags, f_cats
