from __future__ import annotations

import asyncio
import json
import re
import uuid
from pathlib import Path
from typing import AsyncIterator, List

from fastapi import APIRouter, BackgroundTasks, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse

from src.api.schemas import DocumentInfo, UploadResponse
from src.api.services.jobs import bus
from src.ingest.pipeline import process_single_pdf

router = APIRouter(prefix="/api/documents", tags=["documents"])

BRONZE_DIR = Path("data/bronze")
SILVER_DIR = Path("data/silver")
SILVER_CHUNKED_DIR = SILVER_DIR / "chunked"
GOLD_DIR = Path("data/gold")

_SAFE_NAME = re.compile(r"[^A-Za-z0-9._\- ]+")


def _safe_filename(name: str) -> str:
    name = Path(name).name  # strip any directory part
    name = _SAFE_NAME.sub("_", name).strip()
    if not name.lower().endswith(".pdf"):
        name = name + ".pdf"
    return name


@router.get("", response_model=List[DocumentInfo])
async def list_documents() -> List[DocumentInfo]:
    BRONZE_DIR.mkdir(parents=True, exist_ok=True)
    out: List[DocumentInfo] = []
    for pdf in sorted(BRONZE_DIR.glob("*.pdf")):
        stem = pdf.stem
        out.append(DocumentInfo(
            filename=pdf.name,
            stem=stem,
            has_silver=(SILVER_DIR / f"{stem}.jsonl").exists(),
            has_chunked=(SILVER_CHUNKED_DIR / f"{stem}.jsonl").exists(),
            has_gold=(GOLD_DIR / f"{stem}.jsonl").exists(),
            size_bytes=pdf.stat().st_size,
        ))
    return out


@router.post("", response_model=UploadResponse)
async def upload_document(
    background: BackgroundTasks,
    file: UploadFile = File(...),
) -> UploadResponse:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Archivo sin nombre.")
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Solo se aceptan archivos .pdf")

    BRONZE_DIR.mkdir(parents=True, exist_ok=True)
    safe = _safe_filename(file.filename)
    target = BRONZE_DIR / safe

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Archivo vacío.")
    target.write_bytes(content)

    job_id = uuid.uuid4().hex
    bus.create(job_id, filename=safe)

    async def _runner():
        await process_single_pdf(target, job_id, bus)

    background.add_task(_runner)
    return UploadResponse(job_id=job_id, filename=safe)


@router.get("/jobs/{job_id}/stream")
async def stream_job(job_id: str):
    state = bus.get(job_id)
    if state is None:
        raise HTTPException(status_code=404, detail="job_id desconocido")

    async def event_source() -> AsyncIterator[bytes]:
        # Si ya hay un último evento (caso reconexión), reenvíalo primero.
        if state.last_event is not None:
            yield f"data: {json.dumps(state.last_event, ensure_ascii=False)}\n\n".encode()
            if state.finished:
                return
        async for event in bus.stream(job_id):
            yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n".encode()

    return StreamingResponse(
        event_source(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )
