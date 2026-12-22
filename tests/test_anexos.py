"""Anexos: listar e receber imagens (anexos/servico.py)."""

import pytest

from anko.anexos.servico import LIMITE_BYTES, AnexoError, listar_imagens, nome_seguro, salvar_imagem

PNG = b"\x89PNG\r\n\x1a\nfalso"


def test_listar_imagens(vault):
    (vault.root / "anexos/sub").mkdir()
    (vault.root / "anexos/sub/b.JPG").write_bytes(PNG)
    (vault.root / "anexos/nota.txt").write_text("x")
    (vault.root / "anexos/.oculta.png").write_bytes(PNG)
    assert listar_imagens(vault) == ["espectro.png", "sub/b.JPG"]


def test_nome_seguro():
    assert nome_seguro("../../etc/foto.PNG") == "foto.png"
    assert nome_seguro("C:\\x\\a b#c.png") == "a bc.png"
    assert nome_seguro(".png") == "imagem.png"
    with pytest.raises(AnexoError):
        nome_seguro("script.html")


def test_salvar_imagem_nome_unico(vault):
    assert salvar_imagem(vault, "espectro.png", PNG) == "espectro-1.png"
    assert salvar_imagem(vault, "espectro.png", PNG) == "espectro-2.png"
    assert (vault.root / "anexos/espectro-2.png").read_bytes() == PNG
    assert not list((vault.root / "anexos").glob("*.anko-tmp"))


def test_salvar_imagem_recusa(vault):
    with pytest.raises(AnexoError):
        salvar_imagem(vault, "x.png", b"")
    with pytest.raises(AnexoError):
        salvar_imagem(vault, "x.png", b"0" * (LIMITE_BYTES + 1))
