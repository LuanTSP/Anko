import re

import pytest
from fastapi.testclient import TestClient

from anko.config import Settings
from anko.main import create_app


@pytest.fixture
def client(settings):
    with TestClient(create_app(settings)) as c:
        yield c


def login(client):
    r = client.post("/login", data={"senha": "senha-de-teste", "next": "/"}, follow_redirects=False)
    assert r.status_code == 303
    return r


def test_requires_login(client):
    r = client.get("/", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"].startswith("/login")
    assert client.get("/health").status_code == 200
    assert client.get("/static/css/app.css").status_code == 200
    assert client.post("/nova", data={"titulo": "x"}).status_code == 401


def test_wrong_password_and_rate_limit(client):
    for _ in range(5):
        assert client.post("/login", data={"senha": "errada"}).status_code == 401
    assert client.post("/login", data={"senha": "senha-de-teste"}).status_code == 429


def test_open_redirect_blocked(client):
    r = client.post("/login", data={"senha": "senha-de-teste", "next": "//evil.com"}, follow_redirects=False)
    assert r.headers["location"] == "/"


def test_pages_render(client):
    login(client)
    r = client.get("/")
    assert r.status_code == 200 and "links quebrados" in r.text
    assert "Content-Security-Policy" in r.headers
    assert "Transformada de Fourier" in client.get("/notas?q=fourier").text
    nota = client.get("/nota/Cálculo")
    assert nota.status_code == 200
    assert 'href="/nota/Transformada%20de%20Fourier"' in nota.text
    assert "quebrado" in nota.text  # [[Limites]]
    assert "Matemática" in nota.text  # pai
    assert "obsidian://open?vault=vault&amp;file=notas%2FC%C3%A1lculo" in nota.text
    assert client.get("/nota/NaoExiste").status_code == 404
    assert client.get("/grafo").status_code == 200
    data = client.get("/api/grafo").json()
    assert len(data["nodes"]) == 7 and len(data["links"]) == 5
    assert client.get("/tags").status_code == 200
    assert "3 nota(s)" in client.get("/tags/previa?tag=mat&acao=apagar").text
    assert client.get("/arquivo/espectro.png").status_code == 200
    assert client.get("/arquivo/../../etc/passwd").status_code == 404


def test_htmx_partial_search(client):
    login(client)
    r = client.get("/notas?q=receitas", headers={"HX-Request": "true", "HX-Target": "resultados"})
    assert "<header" not in r.text and "Receitas" in r.text


def test_create_note_flow(client, settings):
    login(client)
    r = client.post("/nova", data={"titulo": "Limites", "tags": "mat calc", "pai": ""}, follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/nota/Limites?criada=1"
    assert (settings.vault / "notas" / "Limites.md").exists()
    page = client.get("/nota/Cálculo").text
    assert "quebrado" not in page.split('class="markdown"')[1].split("</div>")[0]
    dup = client.post("/nova", data={"titulo": "Limites"})
    assert dup.status_code == 400 and "Já existe" in dup.text


def test_tag_rename_via_web(client, settings):
    login(client)
    r = client.post("/tags/renomear", data={"tag": "solta", "novo": "avulsa"}, follow_redirects=True)
    assert "1 nota(s) alterada(s)" in r.text
    assert "#avulsa" in (settings.vault / "notas" / "Isolada.md").read_text()


def test_review_flow(client, settings):
    login(client)
    page = client.get("/revisar").text
    card = re.search(r'name="card_id" value="(\w+)"', page).group(1)
    r = client.post("/revisar/responder", data={"card_id": card, "rating": "3", "tags": "", "ms": "1500"},
                    headers={"HX-Request": "true"})
    assert r.status_code == 200 and 'id="carta"' in r.text and "<header" not in r.text
    log = (settings.vault / ".anko" / "reviews" / "teste.jsonl").read_text()
    assert card in log and '"ms": 1500' in log
    # cartão inexistente não é gravado
    client.post("/revisar/responder", data={"card_id": "nao-existe", "rating": "3"})
    assert "nao-existe" not in (settings.vault / ".anko" / "reviews" / "teste.jsonl").read_text()


def test_local_mode_requires_loopback(settings):
    settings.auth = False
    settings.host = "0.0.0.0"
    with pytest.raises(ValueError):
        create_app(settings)
    settings.host = "127.0.0.1"
    with TestClient(create_app(settings)) as c:
        assert c.get("/").status_code == 200


def test_missing_password_fails_fast(tmp_path, vault_dir):
    with pytest.raises(RuntimeError):
        create_app(Settings(vault=vault_dir, data=tmp_path / "d2", watch=False))
