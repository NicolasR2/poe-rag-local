from __future__ import annotations

import re
from pathlib import Path
from typing import List

from langchain_core.documents import Document


def format_context_chunks(docs: List[Document], max_chars: int = 500) -> List[dict]:
    """Devuelve los chunks recuperados como dicts serializables (page_content + metadata)."""
    out: List[dict] = []
    for i, d in enumerate(docs, start=1):
        text = (d.page_content or "").strip().replace("\n", " ")
        if len(text) > max_chars:
            text = text[:max_chars] + "..."
        out.append({
            "index": i,
            "text": text,
            "metadata": d.metadata or {},
        })
    return out


def format_sources(docs: List[Document]) -> List[str]:
    """Lista única de títulos a partir de los metadatos de los docs."""
    seen: List[str] = []
    for d in docs:
        meta = d.metadata or {}
        title = meta.get("title") or meta.get("book_title")
        if not title:
            source = meta.get("source", "")
            if source:
                title = Path(source).stem.replace("_", " ")
        if title and title not in seen:
            seen.append(title)
    return seen


def clean_answer(answer: str) -> str:
    """Elimina sufijos tipo '(fuente: ...)' o '(doc2, doc3, ...)' al final."""
    if not answer:
        return answer
    patterns = [
        r"\s*\(fuente:[^)]+\)\s*$",
        r"\s*\((?:doc|chunk)[^)]*\)\s*$",
    ]
    for p in patterns:
        answer = re.sub(p, "", answer)
    return answer.strip()
