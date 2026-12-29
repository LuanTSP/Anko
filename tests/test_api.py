"""API JSON (/api/*): status, formato das respostas e erros. A regra é testada nos serviços."""

import asyncio

import pytest
from fastapi.testclient import TestClient

from anko.app import create_app
from anko.eventos import fluxo


@pytest.fixture
def api(settings):
    with TestClient(create_app(settings)) as c:
        r = c.post("/api/auth/entrar", json={"senha": "senha-de-teste"})
        assert r.status_code == 204
        yield c


@pytest.fixture
def anonimo(settings):
    with TestClient(create_app(settings)) as c:
        yield c


def test_sem_login_responde_401_em_json(anonimo):
    r = anonimo.get("/api/notas")
    assert r.status_code == 401 and r.json() == {"detail": "Não autenticado."}
    assert anonimo.post("/api/auth/entrar", json={"senha": "errada"}).status_code == 401
    assert anonimo.get("/api/openapi.json").status_code == 401


def test_entrar_limite_de_tentativas(anonimo):
    for _ in range(5):
        assert anonimo.post("/api/auth/entrar", json={"senha": "errada"}).status_code == 401
    r = anonimo.post("/api/auth/entrar", json={"senha": "senha-de-teste"})
    assert r.status_code == 429 and "Aguarde" in r.json()["detail"]


def test_sessao_e_sair(api):
    assert api.get("/api/sessao").json() == {"login": True, "dispositivo": "teste", "dev": False}
    assert api.post("/api/auth/sair").status_code == 204
    assert api.get("/api/sessao").status_code == 401


def test_openapi_so_tem_a_api(api):
    caminhos = api.get("/api/openapi.json").json()["paths"]
    assert "/api/notas/{slug}" in caminhos and "/api/cards/fila" in caminhos
    assert all(p.startswith("/api/") for p in caminhos)


def test_notas_listar_abrir(api):
    notas = api.get("/api/notas").json()
    assert len(notas) == 7 and {"slug", "titulo", "tags", "categoria"} <= set(notas[0])
    d = api.get("/api/notas/Cálculo").json()
    assert d["titulo"] == "Cálculo" and "<h" in d["html"] and len(d["versao"]) == 16
    alvos = {link["alvo"]: link["nota"] for link in d["links"]}
    assert alvos["Limites"] is None  # quebrado
    assert alvos["Transformada de Fourier"]["slug"] == "Transformada de Fourier"
    # os flashcards ficam fora da leitura (a nota mostra a contagem e a seção própria)
    assert d["cards"] == 2 and "::" not in d["html"] and "derivada" not in d["html"] and "Teorema" not in d["html"]
    assert api.get("/api/notas/Nada").status_code == 404


def test_data_linha_aponta_para_o_corpo_do_editor(api):
    """A leitura edita o texto pela linha: data-linha conta no corpo sem frontmatter e com os cards."""
    import re

    html = api.get("/api/notas/Cálculo").json()["html"]
    corpo = api.get("/api/notas/Cálculo/fonte").json()["corpo"].split("\n")
    marcas = re.findall(r'<(h1|p) [^>]*data-linha="(\d+)"[^>]*>([^<]{3,})', html)
    assert marcas
    for tag, n, texto in marcas:
        linha = corpo[int(n)]
        assert texto.strip()[:3] in linha, (tag, n, linha)


def test_notas_backlinks(api):
    d = api.get("/api/notas/Transformada de Fourier").json()
    assert "Cálculo" in {n["slug"] for n in d["backlinks"]}


def test_notas_criar(api):
    r = api.post("/api/notas", json={"titulo": "Nova Ideia", "tags": ["mat"], "categoria": ""})
    assert r.status_code == 201 and r.json()["slug"] == "Nova Ideia"
    assert api.get("/api/notas/Nova Ideia").status_code == 200
    assert api.post("/api/notas", json={"titulo": "Cálculo"}).status_code == 400
    assert api.post("/api/notas", json={"titulo": ""}).status_code == 422


def test_notas_fonte_ler_e_gravar(api):
    f = api.get("/api/notas/Cálculo/fonte").json()
    assert f["path"] == "notas/Cálculo.md" and f["tags_yaml"] == ["mat/calculo", "estudo"]
    assert "titulo:" not in f["corpo"]
    assert api.get("/api/notas/Cálculo").json()["tags_yaml"] == ["mat/calculo", "estudo"]
    r = api.put(
        "/api/notas/Cálculo/fonte", json={"corpo": f["corpo"] + "\nfim\n", "versao": f["versao"], "tags": ["estudo"]}
    )
    g = r.json()
    assert r.status_code == 200 and g["tags_yaml"] == ["estudo"] and g["versao"] != f["versao"]
    assert "fim" in api.get("/api/notas/Cálculo").json()["html"]
    r = api.put("/api/notas/Cálculo/fonte", json={"corpo": "velho", "versao": f["versao"]})  # versão antiga
    assert r.status_code == 409 and r.json()["atual"]["versao"] == g["versao"] and r.json()["detail"]
    assert api.get("/api/notas/Nada/fonte").status_code == 404
    assert api.put("/api/notas/Nada/fonte", json={"corpo": "", "versao": "x"}).status_code == 404
    assert api.put("/api/notas/Cálculo/fonte", json={"corpo": ""}).status_code == 422


def test_anexos_api(api):
    assert api.get("/api/anexos").json() == ["espectro.png"]
    r = api.post(
        "/api/anexos", params={"nome": "foto.png"}, content=b"\x89PNG...", headers={"Content-Type": "image/png"}
    )
    assert r.status_code == 201 and r.json() == {"nome": "foto.png"}
    assert api.get("/arquivo/foto.png").content == b"\x89PNG..."
    r = api.post("/api/anexos", params={"nome": "x.exe"}, content=b"1", headers={"Content-Type": "image/png"})
    assert r.status_code == 400 and r.json()["detail"]
    assert api.post("/api/anexos", params={"nome": "x.png"}, content=b"").status_code == 400


def test_explorador_e_categorias(api):
    a = api.get("/api/explorador").json()
    assert a["versao"] and len(a["itens"]) == 7 and a["itens"][0]["tipo"] == "nota"
    api.post("/api/organizar/pasta", json={"nome": "Mat"})
    a2 = api.get("/api/explorador").json()
    assert a2["versao"] != a["versao"]
    assert any(i["tipo"] == "pasta" and i["path"] == "Mat" for i in a2["itens"])
    assert api.get("/api/categorias").json() == ["Mat"]
    # @categoria inclui as subcategorias
    api.post("/api/organizar/pasta", json={"pai": "Mat", "nome": "Cálculo"})
    api.post("/api/organizar/mover", json={"origem": "notas/Cálculo.md", "destino": "Mat/Cálculo"})
    res = api.get("/api/busca", params={"q": "@mat"}).json()["resultados"]
    assert [r["nota"]["slug"] for r in res] == ["Cálculo"]


def test_busca(api):
    r = api.get("/api/busca", params={"q": "fourir #sinais"}).json()
    assert r["consulta"]["tags"] == ["sinais"] and r["consulta"]["texto"] == "fourir"
    assert r["resultados"][0]["nota"]["slug"] == "Transformada de Fourier"


def test_organizar(api):
    assert api.post("/api/organizar/pasta", json={"nome": "Mat"}).json() == {"categoria": "Mat"}
    r = api.post("/api/organizar/mover", json={"origem": "notas/Cálculo.md", "destino": "Mat"})
    assert r.json() == {"path": "notas/Mat/Cálculo.md"}
    r = api.post("/api/organizar/renomear-nota", json={"path": "notas/Mat/Cálculo.md", "nome": "Cálculo I"})
    assert r.json()["slug"] == "Cálculo I" and r.json()["reescritas"] >= 1
    assert api.post("/api/organizar/apagar", json={"origem": "notas/Mat"}).json() == {"slugs": ["Cálculo I"]}
    r = api.post("/api/organizar/mover", json={"origem": "notas/Nada.md", "destino": ""})
    assert r.status_code == 400 and r.json()["detail"]


def test_tags(api):
    tags = {t["tag"]: t["n"] for t in api.get("/api/tags").json()}
    assert "sinais" in tags
    afetadas = api.get("/api/tags/afetadas", params={"tag": "sinais"}).json()
    assert [n["slug"] for n in afetadas] == ["Transformada de Fourier"]
    assert api.post("/api/tags/renomear", json={"tag": "sinais", "novo": "fourier"}).json() == {"alteradas": 1}
    assert api.post("/api/tags/apagar", json={"tag": "fourier"}).json() == {"alteradas": 1}
    assert api.get("/api/tags/afetadas", params={"tag": "x", "acao": "outra"}).status_code == 422


def test_grafo(api):
    g = api.get("/api/grafo").json()
    # com direção: Matemática -> Álgebra Linear e Álgebra Linear -> Matemática são duas arestas
    assert g["visao"] == "notas" and len(g["nos"]) == 7 and len(g["arestas"]) == 5
    pares = {(a["origem"], a["destino"]) for a in g["arestas"]}
    assert ("notas/Cálculo.md", "notas/Transformada de Fourier.md") in pares
    assert ("notas/Transformada de Fourier.md", "notas/Cálculo.md") not in pares
    assert {"origem", "destino", "tipo"} <= set(g["arestas"][0])
    so_ligadas = api.get("/api/grafo", params={"isoladas": "false"}).json()
    assert "Isolada" not in {n["rotulo"] for n in so_ligadas["nos"]}
    assert api.get("/api/grafo", params={"q": "@caclulo"}).status_code == 200
    assert api.get("/api/grafo", params={"visao": "xyz"}).status_code == 400


@pytest.fixture
def com_categorias(vault_dir):
    """Física/Ondas com uma nota e Química vazia, criadas antes do app indexar o vault."""
    (vault_dir / "notas" / "Física" / "Ondas").mkdir(parents=True)
    (vault_dir / "notas" / "Física" / "Ondas" / "Som.md").write_text("# Som\n[[Cálculo]]\n", encoding="utf-8")
    (vault_dir / "notas" / "Química").mkdir()


def test_grafo_categorias(com_categorias, api):
    g = api.get("/api/grafo", params={"visao": "categorias"}).json()
    assert g["visao"] == "categorias"
    cats = {n["id"]: n for n in g["nos"] if n["tipo"] == "categoria"}
    assert set(cats) == {"cat:Física", "cat:Física/Ondas", "cat:Química"}
    assert cats["cat:Física/Ondas"]["rotulo"] == "Ondas"
    assert cats["cat:Física"]["grupo"] == cats["cat:Física/Ondas"]["grupo"] == 0  # mesmo ramo, o com mais notas
    arestas = {(a["origem"], a["destino"], a["tipo"]) for a in g["arestas"]}
    assert ("cat:Física/Ondas", "cat:Física", "subcategoria") in arestas
    assert ("notas/Física/Ondas/Som.md", "cat:Física/Ondas", "contem") in arestas  # só a mais próxima
    assert not any(o == "notas/Física/Ondas/Som.md" and d == "cat:Física" for o, d, _ in arestas)
    assert not any(t == "link" for *_, t in arestas)
    notas = {n["id"] for n in g["nos"] if n["tipo"] == "nota"}
    assert "notas/Cálculo.md" in notas  # raiz de notas/: solta
    sem_soltas = api.get("/api/grafo", params={"visao": "categorias", "isoladas": "false"}).json()
    assert {n["id"] for n in sem_soltas["nos"] if n["tipo"] == "nota"} == {"notas/Física/Ondas/Som.md"}
    filtrado = api.get("/api/grafo", params={"visao": "categorias", "q": "@ondas"}).json()
    assert {n["id"] for n in filtrado["nos"]} == {"cat:Física", "cat:Física/Ondas", "notas/Física/Ondas/Som.md"}


def test_grafo_tags(api):
    g = api.get("/api/grafo", params={"visao": "tags"}).json()
    assert g["visao"] == "tags"
    tags = {n["id"]: n for n in g["nos"] if n["tipo"] == "tag"}
    assert {"tag:mat", "tag:mat/calculo", "tag:sinais"} <= set(tags)
    assert tags["tag:mat"]["rotulo"] == "#mat"
    arestas = {(a["origem"], a["destino"], a["tipo"]) for a in g["arestas"]}
    assert all(t == "marcada" and o.startswith("notas/") and d.startswith("tag:") for o, d, t in arestas)
    # sem hierarquia: mat/calculo não se liga a mat; o Cálculo liga a cada tag dele
    calc = {d for o, d, _ in arestas if o == "notas/Cálculo.md"}
    assert {"tag:mat/calculo", "tag:estudo"} <= calc and "tag:mat" not in calc
    notas = {n["rotulo"] for n in g["nos"] if n["tipo"] == "nota"}
    assert "Farinha" in notas  # sem tag: solta
    sem_soltas = api.get("/api/grafo", params={"visao": "tags", "isoladas": "false"}).json()
    assert "Farinha" not in {n["rotulo"] for n in sem_soltas["nos"]}
    assert api.get("/api/grafo", params={"visao": "xyz"}).status_code == 400


def test_cards_fila_e_responder(api):
    f = api.get("/api/cards/fila").json()
    assert f["resumo"]["total"] == 3 and f["carta"]["frente_html"]
    assert set(f["carta"]["intervalos"]) == {"1", "2", "3", "4"}
    cid = f["carta"]["id"]
    assert api.post("/api/cards/responder", json={"card_id": cid, "nota": 3, "ms": 1200}).status_code == 204
    assert api.get("/api/cards/fila").json()["resumo"]["revisados_hoje"] == 1
    assert api.post("/api/cards/responder", json={"card_id": "x", "nota": 3}).status_code == 404
    assert api.post("/api/cards/responder", json={"card_id": cid, "nota": 5}).status_code == 422
    so_sinais = api.get("/api/cards/fila", params={"tag": "sinais"}).json()
    assert so_sinais["resumo"]["total"] == 1


def test_cards_lista_e_previsao(api):
    r = api.get("/api/cards").json()
    assert len(r["cards"]) == 3 and r["contagem"]["todos"] == 3
    assert r["cards"][0]["estado"] == "novo"
    assert len(api.get("/api/cards", params={"q": "#sinais"}).json()["cards"]) == 1
    assert api.get("/api/cards", params={"q": "#zzzz"}).json()["cards"] == []  # sem parecido não vira "tudo"
    da_nota = api.get("/api/cards", params={"nota": "Cálculo"}).json()["cards"]
    assert [c["frente"] for c in da_nota] == ["O que é uma derivada?", "Teorema fundamental do cálculo"]
    assert da_nota[0]["verso"] == "Taxa de variação instantânea."
    assert api.get("/api/cards", params={"estado": "xyz"}).status_code == 400
    prev = api.get("/api/cards/previsao").json()
    assert prev and {"rotulo", "n"} == set(prev[0])


def test_inicio_e_reindexar(api):
    i = api.get("/api/inicio").json()
    e = i["estatisticas"]
    assert e["notas"] == 7 and e["links"] == 4
    assert [q["alvo"] for q in e["quebrados"]] == ["Limites"]
    assert "Isolada" in {n["slug"] for n in e["isoladas"]}
    assert i["fila"]["total"] == 3 and i["recentes"]
    assert api.post("/api/reindexar").json()["alteracoes"] >= 0


def test_eventos_fluxo(settings):
    """O gerador do SSE: manda a versão logo e de novo quando o vault muda."""
    with TestClient(create_app(settings)) as c:
        st = c.app.state.anko

        async def nunca():
            return False

        async def rodar():
            eventos = []
            async for ev in fluxo(st, nunca, intervalo=0.01, limite=2):
                eventos.append(ev)
                if len(eventos) == 1:
                    st.vault.abs("notas/Nova").mkdir()
            return eventos

        eventos = asyncio.run(rodar())
    assert all(e.startswith("event: vault\ndata: {") for e in eventos)
    assert eventos[0] != eventos[1]


def test_eventos_fluxo_encerra_pela_duracao(settings):
    with TestClient(create_app(settings)) as c:
        st = c.app.state.anko

        async def nunca():
            return False

        async def rodar():
            return [ev async for ev in fluxo(st, nunca, intervalo=0.01, duracao=0.05)]

        eventos = asyncio.run(rodar())
    assert len(eventos) == 1 and eventos[0].startswith("event: vault")
