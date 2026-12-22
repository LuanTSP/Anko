"""O que o servidor faz fora da API: entrega o cliente React, anexos, /health, login e segurança."""

import pytest
from fastapi.testclient import TestClient

from anko.app import create_app
from anko.config import Settings


@pytest.fixture
def com_cliente(settings, tmp_path):
    """App com um web/dist falso (o build real não é necessário para testar o servidor)."""
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<!doctype html><div id=raiz></div>")
    (dist / "assets" / "app-123.js").write_text("console.log(1)")
    settings.cliente = dist
    with TestClient(create_app(settings)) as c:
        yield c


def entrar(c):
    assert c.post("/api/auth/entrar", json={"senha": "senha-de-teste"}).status_code == 204


def test_telas_entregam_o_cliente_sem_login(com_cliente):
    c = com_cliente
    for url in ("/", "/nota/Cálculo", "/nota/NaoExiste", "/cards/todos", "/grafo", "/tags", "/nova", "/login"):
        r = c.get(url, follow_redirects=False)  # sem login: o próprio app mostra a tela de entrar
        assert r.status_code == 200 and "raiz" in r.text, url
        csp = r.headers["Content-Security-Policy"]
        assert "script-src 'self'" in csp and "img-src 'self' data: blob: https:" in csp  # imagens online
        assert r.headers["Cache-Control"] == "no-cache"
    r = c.get("/assets/app-123.js")
    assert r.status_code == 200 and "immutable" in r.headers["cache-control"]
    assert c.get("/api/notas").status_code == 401
    assert c.get("/health").json() == {"ok": True, "notas": 7}


def test_sem_build_as_telas_avisam(settings):
    settings.cliente = None
    with TestClient(create_app(settings)) as c:
        r = c.get("/")
        assert r.status_code == 503 and "npm run build" in r.text
        assert c.get("/health").status_code == 200


def test_cliente_antigo_nao_existe_mais(com_cliente):
    c = com_cliente
    entrar(c)
    for url in ("/static/css/app.css", "/p/explorador", "/p/grafo-dados", "/notas", "/legado", "/dev/versao"):
        assert c.get(url, follow_redirects=False).status_code == 404, url
    assert c.post("/login", data={"senha": "senha-de-teste"}).status_code == 404  # /login é só tela (GET)
    assert c.post("/org/pasta", json={}).status_code == 404


def test_anexos(com_cliente):
    c = com_cliente
    r = c.get("/arquivo/espectro.png", follow_redirects=False)  # sem login: vai para o login e volta
    assert r.status_code == 303 and r.headers["location"] == "/login?next=/arquivo/espectro.png"
    assert c.post("/arquivo/espectro.png").status_code == 401
    entrar(c)
    r = c.get("/arquivo/espectro.png")
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
    assert c.get("/arquivo/../../etc/passwd").status_code == 404
    assert c.get("/arquivo/notas/Cálculo.md").status_code == 404  # só tipos de anexo
    assert c.get("/arquivo/nada.png").status_code == 404


def test_html_da_nota_sem_obsidian_nem_rodape(com_cliente):
    c = com_cliente
    entrar(c)
    html = c.get("/api/notas/Cálculo").json()["html"]
    assert 'href="/nota/Transformada%20de%20Fourier"' in html and "quebrado" in html  # [[Limites]]
    assert "obsidian" not in html.lower() and "nota-rodape" not in html and "hx-" not in html


def test_local_mode_requires_loopback(settings):
    settings.auth = False
    settings.host = "0.0.0.0"
    with pytest.raises(ValueError):
        create_app(settings)
    settings.host = "127.0.0.1"
    with TestClient(create_app(settings)) as c:
        assert c.get("/api/notas").status_code == 200  # sem login
    with TestClient(create_app(settings), client=("10.0.0.5", 1234)) as c:
        assert c.get("/api/notas").status_code == 403 and c.get("/").status_code == 403


def test_missing_password_fails_fast(tmp_path, vault_dir):
    with pytest.raises(RuntimeError):
        create_app(Settings(vault=vault_dir, data=tmp_path / "d2", watch=False))


def test_modo_dev_so_local(settings):
    settings.dev = True
    settings.host = "0.0.0.0"
    with pytest.raises(ValueError):
        create_app(settings)
