"""API de notas: listar, abrir (HTML + tópicos + links/backlinks) e criar."""

from __future__ import annotations

from pathlib import PurePosixPath

from fastapi import APIRouter, HTTPException

from ..core.parser import normalize_tag
from ..core.vault import VaultError
from ..esquemas import ERROS, NotaResumo, nota_ref, nota_resumo
from ..estado import Estado
from .esquemas import LinkSaida, NotaCriada, NotaDetalhe, NovaNota, Topico
from .servico import abrir_nota, criar_nota

router = APIRouter(prefix="/api/notas", tags=["notas"])


@router.get("", response_model=list[NotaResumo])
def listar(st: Estado, ordem: str = "title"):
    """Todas as notas (para autocompletar e listas). ``ordem``: ``title`` ou ``recent``."""
    return [nota_resumo(n) for n in st.index.all_notes(order="recent" if ordem == "recent" else "title")]


@router.get("/{slug:path}", response_model=NotaDetalhe, responses=ERROS)
def abrir(slug: str, st: Estado):
    aberta = abrir_nota(st.index, st.vault, st.renderer, st.resolver(), slug)
    if aberta is None:
        raise HTTPException(404, f"Nota {slug!r} não encontrada.")
    n = aberta.nota
    return NotaDetalhe(
        **nota_resumo(n).model_dump(),
        criada=n.created,
        html=aberta.corpo,
        tem_titulo=aberta.tem_titulo,
        topicos=[Topico(nivel=lv, texto=tx, id=i) for lv, tx, i in aberta.topicos],
        links=[LinkSaida(alvo=alvo, nota=nota_ref(m) if m else None) for alvo, m in aberta.links],
        backlinks=[nota_ref(m) for m in aberta.backlinks],
        versao=aberta.versao,
    )


@router.post("", response_model=NotaCriada, status_code=201, responses=ERROS)
def criar(dados: NovaNota, st: Estado):
    tags = [normalize_tag(t) for t in dados.tags if normalize_tag(t)]
    try:
        rel = criar_nota(st.index, st.vault, dados.titulo, tags, dados.categoria)
    except VaultError as exc:
        raise HTTPException(400, str(exc)) from exc
    return NotaCriada(slug=PurePosixPath(rel).stem, path=rel)
