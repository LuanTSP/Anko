"""Categorias (pastas de notas/), busca #tag @categoria e organização pelo explorador."""

import pytest

from anko.busca.servico import search_notes
from anko.cards.lista import list_cards
from anko.cards.revisoes import ReviewStore
from anko.categorias.servico import (
    casa_texto,
    categoria_de,
    categorias_aprox,
    ler_consulta,
    na_categoria,
    tags_aprox,
    tem_tag,
)
from anko.grafo.servico import build_graph, filtrar
from anko.organizar.servico import (
    OrgError,
    criar_categoria,
    listar_categorias,
    mover,
    para_lixeira,
    reescrever_links,
    renomear_categoria,
    renomear_nota,
)


def _mover_para(vault, index, nome, cat):
    criar_categoria(vault, "", cat.split("/")[0]) if not (vault.root / "notas" / cat.split("/")[0]).exists() else None
    novo, mudadas = mover(vault, f"notas/{nome}.md", cat)
    index.update_paths(mudadas)
    return novo


def test_categoria_de_e_filtro():
    assert categoria_de("notas/Matemática/Cálculo/Limites.md") == "Matemática/Cálculo"
    assert categoria_de("notas/Solta.md") == ""
    assert categoria_de("outra/x.md") is None
    p = "notas/Matemática/Cálculo/Limites.md"
    assert na_categoria(p, "calculo") and na_categoria(p, "@Matematica")  # sem acento/maiúscula
    assert na_categoria(p, "matematica/calculo") and not na_categoria(p, "calculo/matematica")
    assert not na_categoria(p, "limites") and not na_categoria("notas/Solta.md", "x")
    assert na_categoria("notas/Álgebra Linear/x.md", "algebra-linear")  # espaço = hífen


def test_busca_aproximada_de_categoria_e_tag():
    p = "notas/Matemática/Cálculo/Limites.md"
    for digitado in ("calculi", "caclulo", "calc", "Calculo", "matematica/caclulo", "matmatica"):
        assert na_categoria(p, digitado), digitado
    for digitado in ("fisica", "ca", "limites", "caclulo/matematica"):
        assert not na_categoria(p, digitado), digitado
    assert not na_categoria(p, "calc", aprox=False) and na_categoria(p, "calculo", aprox=False)
    tags = ["mat/calculo", "estudo"]
    assert tem_tag(tags, "mat") and tem_tag(tags, "calculi") and tem_tag(tags, "mat/calclo")
    assert tem_tag(tags, "estdo") and not tem_tag(tags, "sinais")
    assert tags_aprox("calculi", ["mat", "mat/calculo", "sinais"]) == ["mat/calculo"]
    assert categorias_aprox("caclulo", ["Matemática", "Matemática/Cálculo", "Física"]) == ["Matemática/Cálculo"]


def test_texto_aproximado():
    nome = "Transformada de Fourier"
    for digitado in ("fourier", "Fourir", "transfromada", "trans four", "urie", "TRANSFORMADA"):
        assert casa_texto(digitado, nome), digitado
    for digitado in ("laplace", "fourier laplace", "xq", ""):
        assert not casa_texto(digitado, nome), digitado
    assert casa_texto("calculo", "Cálculo diferencial")  # sem acento
    assert casa_texto("algebra-linear", "Álgebra Linear")


def test_ler_consulta():
    c = ler_consulta("#Math MAMAMIA @calculo mia @mat/alg")
    assert c.tags == ["math"] and c.categorias == ["calculo", "mat/alg"] and c.texto == "MAMAMIA mia"
    assert ler_consulta("  ").vazia and not ler_consulta("@x").vazia


def test_criar_renomear_listar_categorias(vault):
    assert criar_categoria(vault, "", "Matemática") == "Matemática"
    assert criar_categoria(vault, "Matemática", "Cálculo") == "Matemática/Cálculo"
    with pytest.raises(OrgError):
        criar_categoria(vault, "Matemática", "Cálculo")  # já existe
    with pytest.raises(OrgError):
        criar_categoria(vault, "Nada", "x")  # pai inexistente
    with pytest.raises(OrgError):
        criar_categoria(vault, "../..", "x")  # fora de notas/
    assert listar_categorias(vault) == ["Matemática", "Matemática/Cálculo"]
    nova, _ = renomear_categoria(vault, "Matemática", "Mat")
    assert nova == "Mat" and listar_categorias(vault) == ["Mat", "Mat/Cálculo"]
    with pytest.raises(OrgError):
        renomear_categoria(vault, "", "x")  # raiz não


def test_mover_nota_e_pasta(vault, index):
    criar_categoria(vault, "", "Mat")
    criar_categoria(vault, "Mat", "Calc")
    novo = _mover_para(vault, index, "Cálculo", "Mat/Calc")
    assert novo == "notas/Mat/Calc/Cálculo.md" and index.get_by_path(novo) is not None
    assert index.get_by_path("notas/Cálculo.md") is None
    assert index.resolve("Cálculo").path == novo  # links continuam resolvendo
    with pytest.raises(OrgError):
        mover(vault, "notas/Mat", "Mat/Calc")  # pasta dentro dela mesma
    criar_categoria(vault, "", "Ciências")
    novo_pasta, mudadas = mover(vault, "notas/Mat", "Ciências")
    index.update_paths(mudadas)
    assert novo_pasta == "notas/Ciências/Mat"
    assert index.get_by_path("notas/Ciências/Mat/Calc/Cálculo.md") is not None
    with pytest.raises(OrgError):
        mover(vault, "anexos/espectro.png", "")  # só dentro de notas/


def test_lixeira(vault, index):
    afetadas = para_lixeira(vault, "notas/Isolada.md")
    index.update_paths(afetadas)
    assert (vault.root / ".trash" / "Isolada.md").exists() and index.resolve("Isolada") is None
    (vault.root / "notas" / "Isolada.md").write_text("de novo\n", encoding="utf-8")
    para_lixeira(vault, "notas/Isolada.md")
    assert (vault.root / ".trash" / "Isolada 1.md").exists()  # não sobrescreve
    criar_categoria(vault, "", "P")
    _mover_para(vault, index, "Farinha", "P")
    afetadas = para_lixeira(vault, "notas/P")
    assert afetadas == {"notas/P/Farinha.md"} and (vault.root / ".trash" / "P" / "Farinha.md").exists()


def test_reescrever_links():
    texto = (
        "---\ntitulo: X\n---\n[[Velha]] [[velha|apelido]] [[pasta/Velha#Seção]] ![[Velha]]\n"
        "[[Velhaca]] `[[Velha]]`\n```\n[[Velha]]\n```\n"
    )
    novo = reescrever_links(texto, "Velha", "Nova")
    assert novo.startswith("---\ntitulo: X\n---\n")
    assert "[[Nova]] [[Nova|apelido]] [[pasta/Nova#Seção]] ![[Nova]]" in novo
    assert "[[Velhaca]]" in novo and "`[[Velha]]`" in novo and "```\n[[Velha]]\n```" in novo


def test_renomear_nota_reescreve_links(vault, index):
    novo_rel, mudadas = renomear_nota(index, "notas/Cálculo.md", "Cálculo I")
    index.update_paths(mudadas)
    assert novo_rel == "notas/Cálculo I.md"
    assert "[[Cálculo I]]" in vault.read_text("notas/Matemática.md")  # quem citava foi atualizado
    assert "notas/Matemática.md" in mudadas
    pais = [n.slug for n in index.incoming(novo_rel)]
    assert pais == ["Matemática"]
    with pytest.raises(OrgError):
        renomear_nota(index, novo_rel, "Matemática")  # nome já usado
    # titulo do frontmatter e "# título" só mudam se eram o nome antigo
    rel, m = renomear_nota(index, "notas/Matemática.md", "Mat")
    index.update_paths(m)
    texto = vault.read_text(rel)
    assert "titulo: Mat" in texto and "# Mat\n" in texto


def test_busca_e_filtros_por_categoria(vault, index, tmp_path):
    criar_categoria(vault, "", "Matemática")
    criar_categoria(vault, "Matemática", "Cálculo")
    _mover_para(vault, index, "Cálculo", "Matemática/Cálculo")
    _mover_para(vault, index, "Álgebra Linear", "Matemática")

    def slugs(rs):
        return sorted(r.note.slug for r in rs)

    assert slugs(search_notes(index, categorias=["matematica"])) == ["Cálculo", "Álgebra Linear"]
    assert slugs(search_notes(index, categorias=["calculo"])) == ["Cálculo"]
    assert slugs(search_notes(index, tags=["mat"], categorias=["matematica"])) == ["Cálculo", "Álgebra Linear"]
    paths, _ = filtrar(build_graph(index), categorias=["calculo"])
    assert paths == ["notas/Matemática/Cálculo/Cálculo.md"]  # categoria Matemática/Cálculo
    store = ReviewStore(vault, "teste")
    cards, _ = list_cards(index, store, categorias=["matematica"])
    assert {c.title for c in cards} == {"Cálculo"}
    assert slugs(search_notes(index, categorias=["calculi"])) == ["Cálculo"]  # aproximado
    assert slugs(search_notes(index, tags=["sinias"])) == ["Transformada de Fourier"]
