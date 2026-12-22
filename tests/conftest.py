import shutil
from pathlib import Path

import pytest

from anko.config import Settings
from anko.core.index import Index
from anko.core.vault import Vault

FIXTURE = Path(__file__).parent / "fixtures" / "vault"


@pytest.fixture
def vault_dir(tmp_path: Path) -> Path:
    dst = tmp_path / "vault"
    shutil.copytree(FIXTURE, dst)
    return dst


@pytest.fixture
def vault(vault_dir: Path) -> Vault:
    v = Vault(vault_dir)
    v.ensure_layout()
    return v


@pytest.fixture
def index(vault: Vault, tmp_path: Path) -> Index:
    idx = Index(tmp_path / "data" / "cache.db", vault)
    idx.full_sync()
    yield idx
    idx.close()


@pytest.fixture
def settings(vault_dir: Path, tmp_path: Path) -> Settings:
    from anko.auth.servico import hash_password

    return Settings(
        vault=vault_dir,
        data=tmp_path / "data",
        device="teste",
        password_hash=hash_password("senha-de-teste"),
        watch=False,
    )
