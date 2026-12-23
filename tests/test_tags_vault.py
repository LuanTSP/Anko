from datetime import datetime

import pytest

from anko.core.vault import VaultError
from anko.tags.servico import TagError, delete_tag, rename_tag


def test_rename_tag_frontmatter_inline_sem_filhas(index, vault):
    changed = rename_tag(index, "mat", "matematica")
    # tags não têm hierarquia: mat/calculo (Cálculo) é outra tag e fica como está
    assert sorted(changed) == sorted(
        ["notas/Matemática.md", "notas/Transformada de Fourier.md", "notas/Álgebra Linear.md"]
    )
    tags = dict(index.tag_counts())
    assert "mat" not in tags and tags["matematica"] == 3 and tags["mat/calculo"] == 1

    calc = vault.read_text("notas/Cálculo.md")
    assert "  - mat/calculo\n" in calc
    assert "estudo # comentário preservado" in calc  # comentários YAML preservados

    rename_tag(index, "mat/calculo", "calculo")  # e ela se renomeia sozinha
    calc = vault.read_text("notas/Cálculo.md")
    assert "  - calculo\n" in calc and "estudo # comentário preservado" in calc
    assert "O que é uma derivada? :: Taxa de variação instantânea." in calc

    assert "tags: sinais, matematica\n" in vault.read_text("notas/Transformada de Fourier.md")
    assert "Volta para [[Matemática]]. #matematica" in vault.read_text("notas/Álgebra Linear.md")
    assert "# [[NaoLink]] #naotag" in vault.read_text("notas/Transformada de Fourier.md")


def test_rename_into_existing_tag_dedupes(index, vault):
    rename_tag(index, "sinais", "mat")
    assert "tags: mat\n" in vault.read_text("notas/Transformada de Fourier.md")


def test_delete_tag(index, vault):
    changed = delete_tag(index, "mat")
    assert len(changed) == 3
    assert "mat" not in dict(index.tag_counts())
    assert "mat/calculo" in dict(index.tag_counts())  # só a tag exata
    assert vault.read_text("notas/Álgebra Linear.md") == "# Álgebra Linear\n\nVolta para [[Matemática]].\n"
    assert "tags: [mat]" not in vault.read_text("notas/Matemática.md")


def test_invalid_tag_names(index):
    with pytest.raises(TagError):
        rename_tag(index, "mat", "com espaço")
    with pytest.raises(TagError):
        rename_tag(index, "mat", "mat")


def test_create_note_from_template(index, vault):
    now = datetime(2026, 12, 21, 14, 30)
    antes = vault.read_text("notas/Cálculo.md")
    rel = vault.create_note('Série: "de" Taylor', ["Mat", "#calc"], now=now)
    assert rel == "notas/Série de Taylor.md"
    text = vault.read_text(rel)
    assert text.startswith('---\nid: 20261221-143000\ntitulo: "Série: \\"de\\" Taylor"\ncriado: 2026-12-21\n')
    assert "tags: [mat, calc]" in text
    assert vault.read_text("notas/Cálculo.md") == antes  # nenhuma outra nota é tocada (sem nota pai)
    index.update_paths({rel})
    note = index.resolve("Série de Taylor")
    assert note.title == 'Série: "de" Taylor' and note.tags == ["mat", "calc"]
    assert index.incoming(rel) == []


def test_create_note_rejects_duplicates_and_bad_input(vault):
    with pytest.raises(VaultError):
        vault.create_note("Cálculo")
    with pytest.raises(VaultError):
        vault.create_note("   ")
    with pytest.raises(VaultError):
        vault.create_note("Ok", ["tag inválida!"])


def test_path_traversal_blocked(vault):
    with pytest.raises(VaultError):
        vault.abs("../fora.md")
    assert vault.find_attachment("../../etc/passwd") is None


def test_layout_created(vault):
    for d in ("notas", "anexos", "templates", ".anko/reviews"):
        assert (vault.root / d).is_dir()
    assert (vault.root / "templates" / "nota.md").exists()
    assert "*.anko-tmp" in (vault.root / ".stignore").read_text()
