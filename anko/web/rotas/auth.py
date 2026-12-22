"""Saúde e login."""

from __future__ import annotations

from fastapi import APIRouter, Form, Request
from fastapi.responses import HTMLResponse, RedirectResponse

from ...auth.servico import COOKIE, SESSION_MAX_AGE
from .base import S, page, safe_next

router = APIRouter()


@router.get("/health")
def health(request: Request):
    return {"ok": True, "notas": S(request).index.note_count()}


@router.get("/login", response_class=HTMLResponse)
def login_form(request: Request, next: str = "/"):
    if not S(request).settings.auth:
        return RedirectResponse("/", 303)
    return page(request, "login.html", next=safe_next(next), erro=None)


@router.post("/login")
def login(request: Request, senha: str = Form(...), next: str = Form("/")):
    st = S(request)
    if not st.settings.auth:
        return RedirectResponse("/", 303)
    ip = request.client.host if request.client else "?"
    if st.auth.blocked(ip):
        return page(request, "login.html", 429, next=safe_next(next), erro="Muitas tentativas. Aguarde 15 minutos.")
    if not st.auth.check_password(ip, senha):
        return page(request, "login.html", 401, next=safe_next(next), erro="Senha incorreta.")
    resp = RedirectResponse(safe_next(next), 303)
    resp.set_cookie(
        COOKIE,
        st.auth.make_token(),
        max_age=SESSION_MAX_AGE,
        httponly=True,
        samesite="lax",
        secure=st.settings.cookie_secure,
    )
    return resp


@router.post("/sair")
def logout():
    resp = RedirectResponse("/login", 303)
    resp.delete_cookie(COOKIE)
    return resp
