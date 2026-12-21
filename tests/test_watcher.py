import time

from anko.core.watcher import VaultWatcher


def wait_for(cond, timeout=8.0):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        if cond():
            return True
        time.sleep(0.1)
    return False


def test_watcher_reindexes_created_modified_and_deleted(index, vault):
    w = VaultWatcher(index, debounce=0.2, rescan_seconds=3600)
    w.start()
    try:
        p = vault.root / "notas" / "Nova do Obsidian.md"
        p.write_text("# Nova do Obsidian\nLink para [[Cálculo]] #sync\n", encoding="utf-8")
        assert wait_for(lambda: index.resolve("Nova do Obsidian") is not None)
        assert ("sync", 1) in index.tag_counts()

        p.write_text("# Nova do Obsidian\n#outra\n", encoding="utf-8")
        assert wait_for(lambda: ("outra", 1) in index.tag_counts())

        p.unlink()
        assert wait_for(lambda: index.resolve("Nova do Obsidian") is None)
    finally:
        w.stop()
