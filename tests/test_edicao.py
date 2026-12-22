"""Editor: ler e gravar o corpo da nota (notas/edicao.py) e o frontmatter (core/frontmatter.py)."""

from datetime import datetime

import pytest

from anko.core import frontmatter
from anko.notas.edicao import Conflito, ler_fonte, salvar_fonte

AGORA = datetime(2026, 12, 22, 10, 0).astimezone()


def test_ler_fonte_separa_frontmatter(index, vault):
    f = ler_fonte(index, vault, "Cálculo")
    assert f.corpo.startswith("\n# Cálculo") and "titulo:" not in f.corpo
    assert f.tags_yaml == ["mat/calculo", "estudo"] and len(f.versao) == 16
    assert ler_fonte(index, vault, "Nada") is None


def test_salvar_corpo_preserva_yaml(index, vault):
    f = ler_fonte(index, vault, "Cálculo")
    novo = f.corpo + "\nLinha nova.\n"
    g = salvar_fonte(index, vault, "Cálculo", novo, f.versao, agora=AGORA)
    texto = (vault.root / "notas/Cálculo.md").read_text(encoding="utf-8")
    assert texto.endswith("Linha nova.\n") and "estudo # comentário preservado" in texto
    assert g.versao != f.versao and g.corpo == novo
    assert index.fts("linha nova")  # reindexada


def test_atualizado_muda_so_se_existir(index, vault):
    p = vault.root / "notas/Isolada.md"
    p.write_text("---\ntitulo: Isolada\natualizado: 2020-01-01\n---\ncorpo\n", encoding="utf-8")
    index.full_sync()
    f = ler_fonte(index, vault, "Isolada")
    salvar_fonte(index, vault, "Isolada", "corpo 2\n", f.versao, agora=AGORA)
    texto = p.read_text(encoding="utf-8")
    assert "atualizado: 2026-12-22\n" in texto and "'" not in texto  # data sem aspas
    f = ler_fonte(index, vault, "Cálculo")  # sem 'atualizado': não acrescenta
    salvar_fonte(index, vault, "Cálculo", f.corpo + "x", f.versao, agora=AGORA)
    assert "atualizado" not in (vault.root / "notas/Cálculo.md").read_text(encoding="utf-8")


def test_tags_adicionar_e_remover(index, vault):
    f = ler_fonte(index, vault, "Cálculo")
    g = salvar_fonte(index, vault, "Cálculo", f.corpo, f.versao, tags=["estudo", "#Novo"], agora=AGORA)
    texto = (vault.root / "notas/Cálculo.md").read_text(encoding="utf-8")
    assert g.tags_yaml == ["estudo", "novo"]
    assert "mat/calculo" not in texto and "estudo # comentário preservado" in texto and "- novo" in texto
    assert ("novo", 1) in index.tag_counts()


def test_nota_sem_frontmatter_ganha_um_so_com_tags(index, vault):
    p = vault.root / "notas/Isolada.md"
    p.write_text("# Isolada\nsem cabeçalho\n", encoding="utf-8")
    index.full_sync()
    f = ler_fonte(index, vault, "Isolada")
    f = salvar_fonte(index, vault, "Isolada", f.corpo + "mais\n", f.versao, tags=[], agora=AGORA)
    assert not p.read_text(encoding="utf-8").startswith("---")
    salvar_fonte(index, vault, "Isolada", f.corpo, f.versao, tags=["a"], agora=AGORA)
    assert p.read_text(encoding="utf-8").startswith("---\ntags:\n- a\n---\n# Isolada")


def test_conflito_quando_mudou_no_disco(index, vault):
    f = ler_fonte(index, vault, "Cálculo")
    p = vault.root / "notas/Cálculo.md"
    p.write_text(p.read_text(encoding="utf-8") + "\nDo Syncthing.\n", encoding="utf-8")
    with pytest.raises(Conflito) as exc:
        salvar_fonte(index, vault, "Cálculo", "perdido", f.versao)
    assert "Do Syncthing." in exc.value.atual.corpo
    assert "perdido" not in p.read_text(encoding="utf-8")


def test_sem_mudanca_nao_grava(index, vault):
    p = vault.root / "notas/Cálculo.md"
    antes = p.stat().st_mtime_ns
    f = ler_fonte(index, vault, "Cálculo")
    g = salvar_fonte(index, vault, "Cálculo", f.corpo, f.versao, tags=list(f.tags_yaml))
    assert g.versao == f.versao and p.stat().st_mtime_ns == antes


def test_frontmatter_definir_tags_em_texto():
    assert frontmatter.definir("tags: a, b\n", tags=["b", "c"]) == "tags: b, c\n"
    assert frontmatter.definir("titulo: X\n", tags=["x"]) == "titulo: X\ntags:\n- x\n"
    assert frontmatter.definir("tags: [a]\n", tags=[]) == "tags: []\n"
