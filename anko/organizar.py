"""Organização do vault pelo explorador: categorias (pastas), mover, lixeira, renomear nota.

Todas as funções devolvem o conjunto de caminhos de notas afetados (antigos e novos),
para o chamador passar a ``Index.update_paths``. Erros viram ``OrgError`` com mensagem
para o usuário. Regras:

- Categorias são pastas dentro de ``notas/`` (ver ``categorias.py``).
- Apagar = mover para ``.trash/`` do vault (a lixeira do Obsidian), nunca remover.
- Renomear nota renomeia o arquivo e reescreve os ``[[links]]`` para ela em todo o vault
  (mantendo pasta, ``#seção`` e ``|apelido``), fora de blocos de código. O ``titulo`` do
  frontmatter e o primeiro ``# título`` mudam só se eram iguais ao nome antigo.
"""

from __future__ import annotations

import io
import os
from pathlib import Path, PurePosixPath

from .core.index import Index
from .core.parser import WIKILINK_RE, link_key, link_target, mask_code, split_frontmatter
from .core.vault import IGNORED_DIRS, NOTES_DIR, Vault, VaultError
from .tags import _rt_yaml

TRASH_DIR = ".trash"


class OrgError(Exception):
    pass


def _nome(nome: str) -> str:
    try:
        return Vault.filename_for(nome)
    except VaultError as exc:
        raise OrgError(str(exc)) from None


def cat_rel(cat: str) -> str:
    """Caminho no vault da pasta de uma categoria (``""`` = a própria ``notas/``)."""
    cat = cat.strip("/")
    return f"{NOTES_DIR}/{cat}" if cat else NOTES_DIR


def _pasta_existente(vault: Vault, cat: str) -> Path:
    try:
        p = vault.abs(cat_rel(cat))
    except VaultError as exc:
        raise OrgError(str(exc)) from None
    notas = vault.abs(NOTES_DIR)
    if (p != notas and notas not in p.parents) or not p.is_dir():
        raise OrgError(f"Categoria {cat!r} não encontrada.")
    if any(part.startswith(".") for part in PurePosixPath(cat).parts):
        raise OrgError("Categoria inválida.")
    return p


def _notas_em(vault: Vault, pasta: Path) -> set[str]:
    out = set()
    for dirpath, dirnames, filenames in os.walk(pasta):
        dirnames[:] = [d for d in dirnames if not d.startswith(".")]
        for f in filenames:
            rel = vault.rel(Path(dirpath) / f)
            if vault.is_note_rel(rel):
                out.add(rel)
    return out


def listar_categorias(vault: Vault) -> list[str]:
    """Todas as categorias (pastas de ``notas/``), inclusive vazias, ordenadas."""
    raiz = vault.root / NOTES_DIR
    out: list[str] = []
    for dirpath, dirnames, _ in os.walk(raiz):
        dirnames[:] = sorted((d for d in dirnames if not d.startswith(".") and d not in IGNORED_DIRS),
                             key=str.lower)
        for d in dirnames:
            out.append((Path(dirpath) / d).relative_to(raiz).as_posix())
    return sorted(out, key=str.lower)


# --------------------------------------------------------------------------- categorias
def criar_categoria(vault: Vault, pai: str, nome: str) -> str:
    base = _pasta_existente(vault, pai)
    nome = _nome(nome)
    alvo = base / nome
    if alvo.exists():
        raise OrgError(f"Já existe {nome!r} nesta categoria.")
    alvo.mkdir()
    return f"{pai.strip('/')}/{nome}".strip("/")


def renomear_categoria(vault: Vault, cat: str, novo: str) -> tuple[str, set[str]]:
    if not cat.strip("/"):
        raise OrgError("A pasta raiz não pode ser renomeada.")
    p = _pasta_existente(vault, cat)
    novo = _nome(novo)
    alvo = p.with_name(novo)
    if alvo.exists() and alvo.resolve() != p.resolve():
        raise OrgError(f"Já existe {novo!r} nesta categoria.")
    antes = _notas_em(vault, p)
    p.rename(alvo)
    return vault.rel(alvo)[len(NOTES_DIR) + 1:], antes | _notas_em(vault, alvo)


# --------------------------------------------------------------------------- mover
def mover(vault: Vault, origem: str, destino_cat: str) -> tuple[str, set[str]]:
    """Move uma nota (``notas/.../x.md``) ou categoria (``notas/A``) para outra categoria."""
    try:
        src = vault.abs(origem)
    except VaultError as exc:
        raise OrgError(str(exc)) from None
    notas = vault.abs(NOTES_DIR)
    if notas not in src.parents or not src.exists():
        raise OrgError("Origem não encontrada.")
    dest_dir = _pasta_existente(vault, destino_cat)
    if src.is_dir() and (dest_dir == src or src in dest_dir.parents):
        raise OrgError("Uma pasta não pode ir para dentro dela mesma.")
    if src.is_file() and not vault.is_note_rel(origem):
        raise OrgError("Só notas e pastas podem ser movidas.")
    alvo = dest_dir / src.name
    if alvo == src:
        return origem, set()
    if alvo.exists():
        raise OrgError(f"Já existe {src.name!r} no destino.")
    antes = _notas_em(vault, src) if src.is_dir() else {origem}
    src.rename(alvo)
    depois = _notas_em(vault, alvo) if alvo.is_dir() else {vault.rel(alvo)}
    return vault.rel(alvo), antes | depois


# --------------------------------------------------------------------------- lixeira
def para_lixeira(vault: Vault, origem: str) -> set[str]:
    """Move nota ou categoria para ``.trash/`` (nome com sufixo se já houver um igual)."""
    try:
        src = vault.abs(origem)
    except VaultError as exc:
        raise OrgError(str(exc)) from None
    notas = vault.abs(NOTES_DIR)
    if notas not in src.parents or not src.exists():
        raise OrgError("Item não encontrado.")
    if src.is_file() and not vault.is_note_rel(origem):
        raise OrgError("Só notas e pastas podem ser apagadas.")
    afetadas = _notas_em(vault, src) if src.is_dir() else {origem}
    lixeira = vault.root / TRASH_DIR
    lixeira.mkdir(exist_ok=True)
    stem, suf = (src.name, "") if src.is_dir() else (src.stem, src.suffix)
    alvo, n = lixeira / src.name, 1
    while alvo.exists():
        alvo, n = lixeira / f"{stem} {n}{suf}", n + 1
    src.rename(alvo)
    return afetadas


# --------------------------------------------------------------------------- renomear nota
def _novo_alvo(inner: str, velho_lc: str, novo: str) -> str | None:
    """Reescreve o alvo de um wikilink se ele aponta para ``velho_lc``; senão None."""
    if link_key(link_target(inner)) != velho_lc:
        return None
    corte = min([i for i in (inner.find("|"), inner.find("#"), inner.find("^")) if i >= 0] or [len(inner)])
    alvo, resto = inner[:corte], inner[corte:]
    sp = alvo.rstrip()
    fim = alvo[len(sp):]
    ext = ".md" if sp.lower().endswith(".md") else ""
    base = sp[:-3] if ext else sp
    pasta = base.rsplit("/", 1)[0] + "/" if "/" in base else ""
    return f"{pasta}{novo}{ext}{fim}{resto}"


def reescrever_links(texto: str, velho: str, novo: str) -> str:
    fm, corpo, offset = split_frontmatter(texto)
    mascarado = mask_code(corpo)
    velho_lc = velho.lower()
    partes, pos = [], 0
    for m in WIKILINK_RE.finditer(mascarado):
        novo_inner = _novo_alvo(corpo[m.start(2):m.end(2)], velho_lc, novo)
        if novo_inner is None:
            continue
        partes += [corpo[pos:m.start(2)], novo_inner]
        pos = m.end(2)
    if not partes:
        return texto
    novo_corpo = "".join(partes) + corpo[pos:]
    if fm is None:
        return novo_corpo
    linhas = texto.splitlines(keepends=True)
    return "".join(linhas[:offset]) + novo_corpo


def _retitular(texto: str, velho: str, novo: str) -> str:
    """Troca o titulo do frontmatter e o primeiro ``# título`` se eram o nome antigo."""
    fm, corpo, offset = split_frontmatter(texto)
    linhas = texto.splitlines(keepends=True)
    cab = "".join(linhas[:offset])
    if fm is not None:
        y = _rt_yaml(fm)
        try:
            data = y.load(fm)
        except Exception:
            data = None
        if isinstance(data, dict):
            mudou = False
            for k in ("titulo", "title"):
                if isinstance(data.get(k), str) and data[k].strip() == velho:
                    data[k] = novo
                    mudou = True
            if mudou:
                buf = io.StringIO()
                y.dump(data, buf)
                cab = linhas[0] + buf.getvalue() + linhas[offset - 1]
    corpo_linhas = corpo.splitlines(keepends=True)
    for i, ln in enumerate(corpo_linhas):
        s = ln.strip()
        if not s:
            continue
        if s == f"# {velho}":
            corpo_linhas[i] = ln.replace(f"# {velho}", f"# {novo}", 1)
        break
    return cab + "".join(corpo_linhas)


def renomear_nota(index: Index, origem: str, novo_titulo: str) -> tuple[str, set[str]]:
    vault = index.vault
    nota = index.get_by_path(origem)
    if nota is None:
        raise OrgError("Nota não encontrada.")
    novo = _nome(novo_titulo)
    velho = nota.slug
    if novo == velho:
        return origem, set()
    outra = index.resolve(novo)
    if outra is not None and outra.path != origem:
        raise OrgError(f"Já existe uma nota chamada {novo!r}.")
    src = vault.abs(origem)
    alvo = src.with_name(novo + src.suffix)
    if alvo.exists() and alvo.resolve() != src.resolve():  # (só muda maiúsculas: pode)
        raise OrgError(f"Já existe um arquivo {alvo.name!r}.")
    # quem aponta para ela (só se o nome antigo resolve para esta nota, não para homônima)
    citantes: list[str] = []
    if index.resolve(velho) is not None and index.resolve(velho).path == origem:
        citantes = [r["src"] for r in index._rows(
            "SELECT DISTINCT src FROM links WHERE target_lc = ?", (velho.lower(),))]
    src.rename(alvo)
    novo_rel = vault.rel(alvo)
    mudadas = {origem, novo_rel}
    for rel in citantes:
        rel = novo_rel if rel == origem else rel
        texto = vault.read_text(rel)
        novo_texto = reescrever_links(texto, velho, novo)
        if novo_texto != texto:
            vault.atomic_write(rel, novo_texto)
            mudadas.add(rel)
    texto = vault.read_text(novo_rel)
    retitulado = _retitular(texto, velho, novo)
    if retitulado != texto:
        vault.atomic_write(novo_rel, retitulado)
    return novo_rel, mudadas
