"""API de sessão: dados da instância, entrar (cookie de sessão) e sair.

``/api/auth/*`` é público; o resto da API responde 401 sem sessão válida.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, Response

from ..esquemas import Erro
from ..estado import Estado
from .esquemas import Entrar, Sessao
from .servico import COOKIE, SESSION_MAX_AGE

router = APIRouter(tags=["auth"])


@router.get("/api/sessao", response_model=Sessao)
def sessao(st: Estado):
    return Sessao(login=st.settings.auth, dispositivo=st.settings.device, dev=st.settings.dev)


@router.post("/api/auth/entrar", status_code=204, responses={401: {"model": Erro}, 429: {"model": Erro}})
def entrar(dados: Entrar, request: Request, st: Estado):
    if not st.settings.auth:
        return Response(status_code=204)
    ip = request.client.host if request.client else "?"
    if st.auth.blocked(ip):
        raise HTTPException(429, "Muitas tentativas. Aguarde 15 minutos.")
    if not st.auth.check_password(ip, dados.senha):
        raise HTTPException(401, "Senha incorreta.")
    resp = Response(status_code=204)
    resp.set_cookie(
        COOKIE,
        st.auth.make_token(),
        max_age=SESSION_MAX_AGE,
        httponly=True,
        samesite="lax",
        secure=st.settings.cookie_secure,
    )
    return resp


@router.post("/api/auth/sair", status_code=204)
def sair():
    resp = Response(status_code=204)
    resp.delete_cookie(COOKIE)
    return resp
