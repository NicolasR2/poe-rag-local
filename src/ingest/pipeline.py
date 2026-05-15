from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Any, Callable, Dict

from src.api.services.jobs import JobBus
from src.backend.vectorstore import index_single_gold
from src.ingest.enrich import _count_jsonl_lines, enrich_single_file
from src.ingest.loaders import load_single_pdf
from src.ingest.spliter import chunk_single_silver


def _emit(bus: JobBus, job_id: str, event: Dict[str, Any]) -> None:
    bus.emit(job_id, event)


async def process_single_pdf(pdf_path: Path, job_id: str, bus: JobBus) -> None:
    """
    Pipeline end-to-end para un solo PDF:
      1) load (Docling)        -> data/silver/<stem>.jsonl
      2) chunk                  -> data/silver/chunked/<stem>.jsonl
      3) enrich (LM Studio)    -> data/gold/<stem>.jsonl
      4) index (Chroma)        -> colección
    Emite eventos al bus tras cada etapa para feed SSE.
    """
    pdf_path = Path(pdf_path)
    try:
        _emit(bus, job_id, {"stage": "parsing", "status": "running",
                            "message": "Extrayendo texto con Docling..."})
        silver = await asyncio.to_thread(load_single_pdf, pdf_path)
        _emit(bus, job_id, {"stage": "parsing", "status": "done",
                            "message": f"silver: {silver.name}"})

        _emit(bus, job_id, {"stage": "chunking", "status": "running",
                            "message": "Generando chunks..."})
        chunked = await asyncio.to_thread(chunk_single_silver, silver)
        total_chunks = _count_jsonl_lines(chunked)
        _emit(bus, job_id, {"stage": "chunking", "status": "done",
                            "total_chunks": total_chunks,
                            "message": f"{total_chunks} chunks"})

        _emit(bus, job_id, {"stage": "enriching", "status": "running",
                            "progress": 0.0,
                            "message": f"Enriqueciendo 0/{total_chunks}..."})

        def on_chunk(done: int, total: int) -> None:
            bus.emit(job_id, {
                "stage": "enriching",
                "status": "running",
                "progress": done / total if total else 0.0,
                "message": f"chunk {done}/{total}",
            })

        gold = await asyncio.to_thread(enrich_single_file, chunked, "data/gold",
                                       None, None, on_chunk)
        _emit(bus, job_id, {"stage": "enriching", "status": "done",
                            "progress": 1.0,
                            "message": f"{total_chunks} chunks enriquecidos"})

        _emit(bus, job_id, {"stage": "indexing", "status": "running",
                            "message": "Calculando embeddings e insertando en Chroma..."})
        added = await asyncio.to_thread(index_single_gold, gold)
        _emit(bus, job_id, {"stage": "indexing", "status": "done",
                            "added": added,
                            "message": f"{added} chunks añadidos al índice"})

        _emit(bus, job_id, {"stage": "complete", "status": "done",
                            "message": "Pipeline completo."})
    except Exception as e:
        _emit(bus, job_id, {"stage": "error", "status": "error",
                            "message": f"{type(e).__name__}: {e}"})
