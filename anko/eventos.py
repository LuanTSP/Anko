"""Eventos do servidor (SSE) em ``GET /api/eventos``.

Um evento ``vault`` sai sempre que a versão do vault muda: índice (nota criada, editada,
apagada, renomeada, inclusive por fora, pelo Syncthing) ou pastas (vazias também). O cliente
invalida o que tem em cache e recarrega. Também sai um comentário a cada 15 s para manter a
conexão viva atrás de proxies.

Formato: ``event: vault`` / ``data: {"versao": "..."}``.
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncIterator, Awaitable, Callable

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from .estado import AppState, Estado
from .explorador.servico import versao_arvore

router = APIRouter(tags=["eventos"])

INTERVALO = 1.0  # s entre verificações
PULSO = 15.0  # s entre comentários de keep-alive
DURACAO = 300.0  # s até encerrar a conexão (o EventSource reconecta sozinho): nada fica aberto para sempre


def _evento(nome: str, dados: dict) -> str:
    return f"event: {nome}\ndata: {json.dumps(dados, ensure_ascii=False)}\n\n"


async def fluxo(
    st: AppState,
    desconectado: Callable[[], Awaitable[bool]],
    intervalo: float = INTERVALO,
    limite: int | None = None,
    duracao: float = DURACAO,
) -> AsyncIterator[str]:
    """Gera os eventos; o primeiro sai logo (versão atual). ``limite`` encerra após N eventos (testes)."""
    ultima, enviados, ocioso, total = None, 0, 0.0, 0.0
    while total < duracao and not await desconectado():
        versao = versao_arvore(st.index, st.vault)
        if versao != ultima:
            ultima = versao
            yield _evento("vault", {"versao": versao})
            enviados += 1
            ocioso = 0.0
            if limite is not None and enviados >= limite:
                return
        elif ocioso >= PULSO:
            yield ": pulso\n\n"
            ocioso = 0.0
        await asyncio.sleep(intervalo)
        ocioso += intervalo
        total += intervalo


@router.get("/api/eventos", response_class=StreamingResponse)
async def eventos(request: Request, st: Estado):
    headers = {"Cache-Control": "no-store", "X-Accel-Buffering": "no"}
    return StreamingResponse(fluxo(st, request.is_disconnected), media_type="text/event-stream", headers=headers)
