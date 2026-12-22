"""Serviços das fatias novas (notas, explorador, início), testados direto, sem HTTP."""

import pytest

from anko.cards.revisoes import ReviewStore
from anko.core.render import Renderer
from anko.core.vault import VaultError
from anko.explorador.servico import arvore, montar_arvore, versao_arvore
from anko.grafo.servico import build_graph
from anko.inicio.servico import resumo
from anko.notas.servico import abrir_nota, criar_nota, separar_tags
from anko.organizar.servico import criar_categoria


def _resolver(index):
    smap = index.slug_map()
    return lambda nome: (smap.get(nome.lower()) or "")[6:-3] or None


def test_abrir_nota(index, vault):
    aberta = abrir_nota(index, vault, Renderer(), _resolver(index), "cálculo")
    assert aberta and aberta.nota.path == "notas/Cálculo.md" and aberta.tem_titulo
    assert 'href="/nota/Transformada%20de%20Fourier"' in aberta.corpo and aberta.nivel_min == 1
    assert abrir_nota(index, vault, Renderer(), _resolver(index), "NaoExiste") is None


def test_criar_nota_unica_e_na_categoria(index, vault):
    assert separar_tags("Mat, #calc  x") == ["mat", "calc", "x"]
    criar_categoria(vault, "", "Física")
    rel = criar_nota(index, vault, "Ondas", ["fisica"], "Física")
    assert rel == "notas/Física/Ondas.md" and index.resolve("Ondas").path == rel  # já reindexada
    with pytest.raises(VaultError, match="Já existe"):
        criar_nota(index, vault, "Farinha", [], "Física")  # nome repetido em outra pasta


def test_arvore_e_versao(index, vault):
    tree, v0 = arvore(index, vault)
    assert [i["nota"].slug for i in tree if i["tipo"] == "nota"][:2] == ["Cálculo", "Farinha"]
    criar_categoria(vault, "", "Vazia")
    assert versao_arvore(index, vault) != v0  # pasta vazia muda a versão
    assert montar_arvore([], ["A/B"]) == [
        {
            "tipo": "pasta",
            "nome": "A",
            "path": "A",
            "filhos": [{"tipo": "pasta", "nome": "B", "path": "A/B", "filhos": []}],
        }
    ]


def test_resumo_inicio(index, vault):
    r = resumo(index, vault, ReviewStore(vault, "teste"), build_graph(index), 20)
    assert r.estatisticas.notas == 7 and r.fila.total == 3 and len(r.recentes) == 7
    assert r.conflitos == [] and r.com_erro == []
    assert [q.alvo for q in r.estatisticas.quebrados] == ["Limites"]
    assert [n.slug for n in r.estatisticas.isoladas] == ["Isolada"]
