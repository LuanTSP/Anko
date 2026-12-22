"""Anexos: ``/arquivo/<nome>`` serve o arquivo (citado no HTML das notas) e ``/api/anexos`` lista e recebe.

``/arquivo`` fica fora de ``/api`` porque é um arquivo, não JSON: o navegador o abre direto pelo link.
Pede login como o resto (o middleware manda para ``/login?next=...``).
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse, PlainTextResponse

from ..core.parser import is_attachment
from ..core.vault import VaultError
from ..esquemas import ERROS
from ..estado import Estado
from .esquemas import AnexoSalvo
from .servico import LIMITE_BYTES, AnexoError, listar_imagens, salvar_imagem

router = APIRouter()
api = APIRouter(prefix="/api/anexos", tags=["anexos"])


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


@api.get("", response_model=list[str])
def listar(st: Estado):
    """Imagens de ``anexos/`` (para o autocompletar de ``![[``)."""
    return listar_imagens(st.vault)


@api.post(
    "",
    response_model=AnexoSalvo,
    status_code=201,
    responses={**ERROS, 413: {"description": "Arquivo grande demais"}},
    openapi_extra={
        "requestBody": {"required": True, "content": {"image/*": {"schema": {"type": "string", "format": "binary"}}}}
    },
)
async def enviar(request: Request, st: Estado, nome: str):
    """Recebe a imagem no corpo cru (sem multipart) e grava em ``anexos/`` com nome único."""
    dados = bytearray()
    async for parte in request.stream():
        dados += parte
        if len(dados) > LIMITE_BYTES:
            raise HTTPException(413, f"Arquivo grande demais (máximo {LIMITE_BYTES // 1024 // 1024} MB).")
    try:
        return AnexoSalvo(nome=salvar_imagem(st.vault, nome, bytes(dados)))
    except AnexoError as exc:
        raise HTTPException(400, str(exc)) from exc
