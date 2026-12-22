import re

import pytest
from fastapi.testclient import TestClient

from anko.app import create_app
from anko.config import Settings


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
    assert "obsidian" not in nota.text.lower()  # nada de Obsidian
    assert "nota-rodape" not in nota.text and "Nova nota filha" not in nota.text  # sem rodapé nem pai/filho
    assert client.get("/nota/NaoExiste").status_code == 404
    assert client.get("/grafo").status_code == 200
    data = client.get("/p/grafo-dados").json()
    assert len(data["nodes"]) == 7 and len(data["links"]) == 4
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
    r = client.post(
        "/nova",
        data={
            "titulo": "Limites",
            "tags": "mat calc",
        },
        follow_redirects=False,
    )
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
    page = client.get("/cards").text
    card = re.search(r'name="card_id" value="(\w+)"', page).group(1)
    r = client.post(
        "/cards/responder",
        data={"card_id": card, "rating": "3", "tags": "", "ms": "1500"},
        headers={"HX-Request": "true"},
    )
    assert r.status_code == 200 and 'id="carta"' in r.text and "<header" not in r.text
    assert 'id="cards-resumo" class="painel-secao cards-resumo" hx-swap-oob="true"' in r.text
    assert 'id="cards-previsao"' in r.text
    log = (settings.vault / ".anko" / "reviews" / "teste.jsonl").read_text()
    assert card in log and '"ms": 1500' in log
    # cartão inexistente não é gravado
    client.post("/cards/responder", data={"card_id": "nao-existe", "rating": "3"})
    assert "nao-existe" not in (settings.vault / ".anko" / "reviews" / "teste.jsonl").read_text()


def test_cards_tab(client):
    login(client)
    r = client.get("/cards")
    assert r.status_code == 200
    assert 'data-atividade="cards"' in r.text and 'data-modo="cards"' in r.text
    assert 'id="cards-resumo"' in r.text and 'id="cards-previsao"' in r.text and 'id="cards-filtros"' in r.text
    assert 'class="ativo" aria-current="page">Revisar' in r.text
    # a página antiga redireciona, mantendo os filtros
    old = client.get("/revisar?tag=mat", follow_redirects=False)
    assert old.status_code == 303 and old.headers["location"] == "/cards?tag=mat"
    # filtro por nota (slug ou caminho) mostra só os cards dela
    so = client.get("/cards/todos?nota=Cálculo").text
    assert (
        "2 card(s)" in so and "derivada" in so and "Fourier" not in so.split('id="cards-lista"')[1].split("</div>")[0]
    )
    assert "Remover filtro de nota" in so
    assert "2 card(s)" in client.get("/cards/todos?nota=notas/Cálculo.md").text
    todos = client.get("/cards/todos")
    assert "3 card(s)" in todos.text and 'class="ativo" aria-current="page">Todos os cards' in todos.text
    assert "Novos (3)" in todos.text
    assert "1 card(s)" in client.get("/cards/todos?tag=sinais").text


def test_cards_list_partial(client):
    login(client)
    r = client.get("/cards/todos?q=frequências", headers={"HX-Request": "true", "HX-Target": "cards-lista"})
    assert "1 card(s)" in r.text and 'id="explorador"' not in r.text and 'id="cards-resumo"' not in r.text
    assert 'id="cards-estado" name="estado" aria-label="Estado" hx-swap-oob="true"' in r.text
    assert "Todos (1)" in r.text
    # dentro do centro (troca de aba/visão) vem o centro + painel direito
    c = client.get("/cards/todos", headers={"HX-Request": "true", "HX-Target": "centro"})
    assert 'id="cards-busca"' in c.text and 'hx-swap-oob="true"' in c.text and 'id="explorador"' not in c.text


def test_home_links_to_cards_tab(client):
    login(client)
    nota = client.get("/nota/Cálculo").text
    assert "/cards?nota=" not in nota and "/cards/todos?nota=" not in nota  # sem atalhos de cards na nota
    assert 'data-abrir-atividade="cards" href="/cards"' in client.get("/").text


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


HX_CENTRO = {"HX-Request": "true", "HX-Target": "centro"}


def test_shell_layout(client):
    login(client)
    r = client.get("/nota/Cálculo")
    assert 'class="atividades barra vertical"' in r.text and 'id="explorador"' in r.text
    assert 'id="abas"' in r.text  # barra de abas fica fora do #centro (não é trocada)
    assert 'data-path="notas/Cálculo.md"' in r.text  # item no explorador + centro
    assert "Tópicos" in r.text and "Filtros do grafo" not in r.text
    g = client.get("/grafo").text
    assert 'id="grafo-filtros"' in g and 'id="grafo"' in g


def test_center_partial_with_oob_right_panel(client):
    login(client)
    r = client.get("/nota/Cálculo", headers=HX_CENTRO)
    assert r.status_code == 200
    assert 'id="explorador"' not in r.text and 'class="atividades barra vertical"' not in r.text
    assert 'id="abas"' not in r.text
    assert 'hx-swap-oob="true"' in r.text and "<title>" in r.text
    assert r.headers["HX-Push-Url"] == "/nota/C%C3%A1lculo"
    g = client.get("/grafo", headers=HX_CENTRO)
    assert 'id="grafo-filtros"' in g.text and 'id="explorador"' not in g.text
    # restauração de histórico pede a página inteira
    full = client.get("/grafo", headers={**HX_CENTRO, "HX-History-Restore-Request": "true"})
    assert 'id="explorador"' in full.text


def test_explorer_partial(client):
    login(client)
    arvore = client.get("/p/explorador")
    assert arvore.status_code == 200 and "Transformada de Fourier" in arvore.text
    busca = client.get("/p/explorador?q=fourier")
    assert "resultado(s)" in busca.text and "Transformada de Fourier" in busca.text
    assert "Receitas" not in client.get("/p/explorador?q=%23mat").text
    v = re.search(r'id="arvore-v" value="([^"]+)"', arvore.text).group(1)
    assert client.get(f"/p/explorador?poll=1&v={v}").status_code == 204
    assert client.get("/p/explorador?poll=1&v=-1").status_code == 200


def test_create_note_via_htmx(client):
    login(client)
    r = client.post(
        "/nova",
        data={
            "titulo": "Limites",
            "tags": "",
        },
        headers=HX_CENTRO,
    )
    assert r.status_code == 200 and "/nota/Limites" in r.headers["HX-Location"]
    assert r.headers["HX-Trigger"] == "arvore-mudou"
    dup = client.post("/nova", data={"titulo": "Limites"}, headers=HX_CENTRO)
    assert dup.status_code == 200 and "Já existe" in dup.text and 'id="explorador"' not in dup.text


def test_static_assets_are_versioned(client):
    login(client)
    page = client.get("/").text
    m = re.search(r'href="(/static/css/app\.css\?v=[0-9a-f]{12})"', page)
    assert m, "app.css sem versão na URL"
    assert re.search(r'src="/static/js/shell\.js\?v=[0-9a-f]{12}"', page)
    assert re.search(r'src="/static/js/rolagem\.js\?v=[0-9a-f]{12}"', page)
    assert "immutable" in client.get(m.group(1)).headers["Cache-Control"]
    assert client.get("/static/css/app.css").headers["Cache-Control"] == "no-cache"
    assert re.search(r"/static/css/app\.css\?v=", client.get("/login").text)


def test_visual_fonte_e_icones(client):
    login(client)
    page = client.get("/").text
    m = re.search(r'href="(/static/fonts/InterVariable\.woff2\?v=[0-9a-f]{12})"', page)
    assert m, "fonte sem preload versionado"
    r = client.get(m.group(1))
    assert r.status_code == 200 and r.headers["content-type"] == "font/woff2"
    assert "immutable" in r.headers["Cache-Control"]
    # o sprite vem uma vez na página e todo <use> aponta para um símbolo que existe
    assert page.count('class="sprite"') == 1
    simbolos = set(re.findall(r'<symbol id="([^"]+)"', page))
    usados = set(re.findall(r'<use href="#([^"]+)"', page))
    assert usados and usados <= simbolos
    assert client.get("/static/fonts/Inter.LICENSE.txt").status_code == 200


def test_dev_mode_live_reload(settings):
    settings.dev = True
    settings.host = "0.0.0.0"
    with pytest.raises(ValueError):
        create_app(settings)  # recarga automática só local
    settings.host = "127.0.0.1"
    settings.auth = False
    with TestClient(create_app(settings)) as c:
        v = c.get("/dev/versao")
        assert v.status_code == 200 and v.text and v.headers["Cache-Control"] == "no-store"
        assert "/static/js/dev.js?v=" in c.get("/").text


def test_no_dev_endpoints_in_production(client):
    login(client)
    assert client.get("/dev/versao").status_code == 404
    assert "dev.js" not in client.get("/").text


# --------------------------------------------------------------------------- categorias e explorador
def test_explorador_categorias_e_organizacao(client, vault_dir):
    login(client)
    page = client.get("/").text
    assert 'data-pasta="notas"' not in page and 'data-path="notas/Cálculo.md"' in page  # notas/ não aparece
    v0 = re.search(r'id="arvore-v" value="([^"]+)"', page).group(1)
    r = client.post("/org/pasta", data={"pai": "", "nome": "Matemática"})
    assert r.json() == {"ok": True, "categoria": "Matemática"} and r.headers["HX-Trigger"] == "arvore-mudou"
    assert client.post("/org/pasta", data={"pai": "Matemática", "nome": "Cálculo"}).json()["ok"]
    assert client.post("/org/pasta", data={"pai": "", "nome": "Matemática"}).status_code == 400
    # pasta vazia já muda a versão da árvore (o poll não pode responder 204)
    assert client.get(f"/p/explorador?poll=1&v={v0}").status_code == 200
    arv = client.get("/p/explorador").text
    assert 'data-categoria="Matemática/Cálculo"' in arv and "i-pasta-aberta" in arv
    # mover por arrastar e filtrar por @categoria (inclui subcategorias)
    assert client.post("/org/mover", data={"origem": "notas/Cálculo.md", "destino": "Matemática/Cálculo"}).json()["ok"]
    res = client.get("/p/explorador", params={"q": "@matematica"}).text
    assert "Cálculo" in res and "Farinha" not in res
    assert "Cálculo" in client.get("/p/explorador", params={"q": "#mat @calculo"}).text
    assert client.get("/p/grafo-dados", params={"q": "@calculo"}).json()["nodes"][0]["title"] == "Cálculo"
    assert "O que é uma derivada" in client.get("/cards/todos", params={"q": "@matematica"}).text
    # aproximado: @caclulo acha Cálculo; termo sem nada parecido não vira "tudo"
    assert client.get("/p/grafo-dados", params={"q": "@caclulo"}).json()["nodes"][0]["title"] == "Cálculo"
    assert "O que é uma derivada" in client.get("/cards/todos", params={"q": "@caclulo"}).text
    assert "O que é uma derivada" not in client.get("/cards/todos", params={"q": "#zzzz"}).text
    assert "Cálculo" in client.get("/cards", params={"cat": "Matemática"}).text
    # nova nota na categoria; nome repetido em outra pasta é recusado
    r = client.post("/nova", data={"titulo": "Limites", "categoria": "Matemática/Cálculo"}, follow_redirects=False)
    assert r.status_code == 303 and (vault_dir / "notas/Matemática/Cálculo/Limites.md").exists()
    r = client.post("/nova", data={"titulo": "Farinha", "categoria": "Matemática"})
    assert r.status_code == 400 and "Já existe" in r.text
    assert 'value="Matemática/Cálculo" selected' in client.get("/nova", params={"categoria": "Matemática/Cálculo"}).text
    assert 'name="pai"' not in client.get("/nova").text
    # renomear nota devolve as URLs para as abas; apagar devolve as abas a fechar
    r = client.post("/org/renomear-nota", data={"path": "notas/Farinha.md", "nome": "Trigo"}).json()
    assert r["ok"] and r["de"] == "/nota/Farinha" and r["para"] == "/nota/Trigo" and r["reescritas"] == 1
    assert "[[Trigo]]" in (vault_dir / "notas/Receitas.md").read_text(encoding="utf-8")
    r = client.post("/org/apagar", data={"origem": "notas/Matemática"}).json()
    assert r["ok"] and "/nota/C%C3%A1lculo" in r["fechar"] and (vault_dir / ".trash/Matemática").is_dir()
    assert client.post("/org/apagar", data={"origem": "notas/../config.yml"}).status_code == 400


@pytest.fixture
def com_cliente(settings, tmp_path):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<!doctype html><div id=raiz></div>")
    (dist / "assets" / "app-123.js").write_text("console.log(1)")
    settings.cliente = dist
    with TestClient(create_app(settings)) as c:
        yield c


def test_cliente_react_serve_as_telas(com_cliente):
    c = com_cliente
    for url in ("/", "/nota/Cálculo", "/cards/todos", "/grafo"):
        r = c.get(url, follow_redirects=False)  # sem login: o app mostra a tela de entrar
        assert r.status_code == 200 and "raiz" in r.text and "Content-Security-Policy" in r.headers, url
    r = c.get("/assets/app-123.js")
    assert r.status_code == 200 and "immutable" in r.headers["cache-control"]
    assert c.get("/api/notas").status_code == 401
    assert c.get("/p/explorador", follow_redirects=False).status_code == 303  # rotas antigas pedem login


def test_cliente_antigo_pelo_cookie(com_cliente):
    c = com_cliente
    login(c)
    r = c.get("/legado", follow_redirects=False)
    assert r.status_code == 303 and "anko_cliente=legado" in r.headers["set-cookie"]
    c.cookies.set("anko_cliente", "legado")
    assert "links quebrados" in c.get("/").text  # início do cliente antigo
    c.get("/legado/sair")
    c.cookies.delete("anko_cliente")
    assert "raiz" in c.get("/").text
