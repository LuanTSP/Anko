"""Anexos do vault (``/arquivo/<nome>``), citados no HTML das notas (``core/render.py``).

Fica fora de ``/api`` porque é um arquivo, não JSON: o navegador o abre direto pelo link.
Pede login como o resto (o middleware manda para ``/login?next=...``).
"""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import FileResponse, PlainTextResponse

from ..core.parser import is_attachment
from ..core.vault import VaultError
from ..estado import Estado

router = APIRouter()


@router.get("/arquivo/{nome:path}", include_in_schema=False)
def anexo(st: Estado, nome: str):
    if not is_attachment(nome):
        return PlainTextResponse("Tipo de arquivo não permitido.", 404)
    try:
        caminho = st.vault.find_attachment(nome)
    except VaultError:
        caminho = None
    if caminho is None:
        return PlainTextResponse("Anexo não encontrado.", 404)
    return FileResponse(caminho)
