from __future__ import annotations

import json
import os
import re
import threading
import time
import uuid
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Dict, List, Optional

DEFAULT_NOTEBOOK_ID = "default"
DEFAULT_COLLECTION_FALLBACK = "poe_rag"


@dataclass
class Notebook:
    id: str
    name: str
    collection_name: str
    documents: List[str] = field(default_factory=list)
    created_at: float = field(default_factory=time.time)


def _slugify(name: str) -> str:
    s = name.strip().lower()
    s = re.sub(r"[^a-z0-9]+", "_", s)
    s = s.strip("_")
    return s or "nb"


class NotebookRegistry:
    """JSON-backed registry of notebooks.

    Each notebook owns a Chroma collection (`nb_<id>` for new ones; the
    legacy `poe_rag` collection is reused by the `default` notebook so
    the existing corpus stays addressable without reindexing).
    """

    def __init__(self, path: Path, bronze_dir: Path, default_collection: str) -> None:
        self.path = Path(path)
        self.bronze_dir = Path(bronze_dir)
        self.default_collection = default_collection or DEFAULT_COLLECTION_FALLBACK
        self._lock = threading.RLock()
        self._cache: Optional[Dict[str, Notebook]] = None

    # ----- low-level I/O -----

    def _read_raw(self) -> Dict[str, Notebook]:
        if not self.path.exists():
            return {}
        with self.path.open("r", encoding="utf-8") as f:
            raw = json.load(f)
        items: Dict[str, Notebook] = {}
        for nb in raw.get("notebooks", []):
            try:
                items[nb["id"]] = Notebook(
                    id=nb["id"],
                    name=nb["name"],
                    collection_name=nb["collection_name"],
                    documents=list(nb.get("documents", [])),
                    created_at=float(nb.get("created_at", time.time())),
                )
            except Exception:
                continue
        return items

    def _write_raw(self, items: Dict[str, Notebook]) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        payload = {"notebooks": [asdict(nb) for nb in items.values()]}
        tmp = self.path.with_suffix(self.path.suffix + ".tmp")
        with tmp.open("w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
        os.replace(tmp, self.path)

    def _bootstrap(self) -> Dict[str, Notebook]:
        """Initialise a 'default' notebook with whatever PDFs already exist
        in data/bronze/, pointing at the legacy Chroma collection."""
        self.bronze_dir.mkdir(parents=True, exist_ok=True)
        docs = sorted(p.name for p in self.bronze_dir.glob("*.pdf"))
        nb = Notebook(
            id=DEFAULT_NOTEBOOK_ID,
            name="default",
            collection_name=self.default_collection,
            documents=docs,
        )
        items = {nb.id: nb}
        self._write_raw(items)
        return items

    def _load(self) -> Dict[str, Notebook]:
        with self._lock:
            if self._cache is not None:
                return self._cache
            items = self._read_raw()
            if not items:
                items = self._bootstrap()
            self._cache = items
            return items

    def _save(self, items: Dict[str, Notebook]) -> None:
        with self._lock:
            self._write_raw(items)
            self._cache = items

    # ----- public API -----

    def list(self) -> List[Notebook]:
        items = self._load()
        return sorted(items.values(), key=lambda n: n.created_at)

    def get(self, notebook_id: str) -> Optional[Notebook]:
        return self._load().get(notebook_id)

    def require(self, notebook_id: str) -> Notebook:
        nb = self.get(notebook_id)
        if nb is None:
            raise KeyError(f"notebook desconocido: {notebook_id}")
        return nb

    def create(self, name: str) -> Notebook:
        name = (name or "").strip()
        if not name:
            raise ValueError("nombre vacío")
        with self._lock:
            items = self._load()
            slug = _slugify(name)
            base = slug
            i = 1
            while slug in items:
                i += 1
                slug = f"{base}_{i}"
            nb = Notebook(
                id=slug,
                name=name,
                collection_name=f"nb_{slug}_{uuid.uuid4().hex[:6]}",
                documents=[],
            )
            items = dict(items)
            items[nb.id] = nb
            self._save(items)
            return nb

    def delete(self, notebook_id: str) -> Notebook:
        with self._lock:
            items = dict(self._load())
            nb = items.pop(notebook_id, None)
            if nb is None:
                raise KeyError(notebook_id)
            self._save(items)
            return nb

    def attach_document(self, notebook_id: str, filename: str) -> Notebook:
        with self._lock:
            items = dict(self._load())
            nb = items.get(notebook_id)
            if nb is None:
                raise KeyError(notebook_id)
            if filename not in nb.documents:
                nb = Notebook(**{**asdict(nb), "documents": [*nb.documents, filename]})
                items[notebook_id] = nb
                self._save(items)
            return nb

    def detach_document(self, notebook_id: str, filename: str) -> Notebook:
        with self._lock:
            items = dict(self._load())
            nb = items.get(notebook_id)
            if nb is None:
                raise KeyError(notebook_id)
            if filename in nb.documents:
                nb = Notebook(
                    **{**asdict(nb), "documents": [d for d in nb.documents if d != filename]}
                )
                items[notebook_id] = nb
                self._save(items)
            return nb

    def notebooks_with_document(self, filename: str) -> List[Notebook]:
        return [nb for nb in self._load().values() if filename in nb.documents]


# ---- module-level singleton -------------------------------------------------

_REGISTRY: Optional[NotebookRegistry] = None


def get_registry() -> NotebookRegistry:
    global _REGISTRY
    if _REGISTRY is None:
        _REGISTRY = NotebookRegistry(
            path=Path("data/notebooks.json"),
            bronze_dir=Path("data/bronze"),
            default_collection=os.getenv("CHROMA_COLLECTION_NAME", DEFAULT_COLLECTION_FALLBACK),
        )
    return _REGISTRY
