"""Reindexação incremental: watchdog + varredura periódica de segurança."""

from __future__ import annotations

import logging
import threading
import time

from watchdog.events import FileSystemEvent, FileSystemEventHandler
from watchdog.observers import Observer

from .index import Index

log = logging.getLogger("anko.watcher")


class _Handler(FileSystemEventHandler):
    def __init__(self, watcher: "VaultWatcher"):
        self.watcher = watcher

    def on_any_event(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            # pastas movidas/apagadas: uma varredura completa resolve
            if event.event_type in ("moved", "deleted"):
                self.watcher.request_full_sync()
            return
        for attr in ("src_path", "dest_path"):
            path = getattr(event, attr, None)
            if path:
                self.watcher.touch(str(path))


class VaultWatcher:
    def __init__(self, index: Index, debounce: float = 1.0, rescan_seconds: int = 300, on_change=None):
        self.index = index
        self.vault = index.vault
        self.debounce = debounce
        self.rescan_seconds = rescan_seconds
        self.on_change = on_change
        self._pending: set[str] = set()
        self._full = False
        self._lock = threading.Lock()
        self._event = threading.Event()
        self._stop = threading.Event()
        self._observer: Observer | None = None
        self._thread: threading.Thread | None = None

    def touch(self, abs_path: str) -> None:
        try:
            rel = self.vault.rel(abs_path)
        except ValueError:
            return
        if rel.startswith(".anko/reviews/") and rel.endswith(".jsonl"):
            if self.on_change:
                self.on_change("reviews")
            return
        if not rel.lower().endswith(".md"):
            return
        with self._lock:
            self._pending.add(rel)
        self._event.set()

    def request_full_sync(self) -> None:
        with self._lock:
            self._full = True
        self._event.set()

    def start(self) -> None:
        self._observer = Observer()
        self._observer.schedule(_Handler(self), str(self.vault.root), recursive=True)
        self._observer.daemon = True
        self._observer.start()
        self._thread = threading.Thread(target=self._loop, name="anko-watcher", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        self._event.set()
        if self._observer:
            self._observer.stop()
            self._observer.join(timeout=5)
        if self._thread:
            self._thread.join(timeout=5)

    def _loop(self) -> None:
        last_scan = time.monotonic()
        while not self._stop.is_set():
            timeout = max(1.0, self.rescan_seconds - (time.monotonic() - last_scan))
            triggered = self._event.wait(timeout=timeout)
            if self._stop.is_set():
                break
            if triggered:
                time.sleep(self.debounce)  # agrupa rajadas de eventos (Syncthing)
            with self._lock:
                pending, self._pending = self._pending, set()
                full, self._full = self._full, False
                self._event.clear()
            try:
                if full or not triggered:
                    changes = self.index.full_sync()
                    last_scan = time.monotonic()
                    if changes and self.on_change:
                        self.on_change("notes")
                elif pending:
                    self.index.update_paths(pending)
                    if self.on_change:
                        self.on_change("notes")
            except Exception:  # nunca derrubar a thread
                log.exception("Falha ao reindexar")
