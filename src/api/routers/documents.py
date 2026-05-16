from __future__ import annotations

import asyncio
import json
import re
import uuid
from pathlib import Path
from typing import AsyncIterator, List, Optional

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Query, Response, UploadFile
from fastapi.responses import StreamingResponse

from src.api.schemas import DeleteResponse, DocumentInfo, UploadResponse
from src.api.services.jobs import bus
from src.api.services.notebooks import DEFAULT_NOTEBOOK_ID, get_registry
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
async def list_documents(
    response: Response,
    notebook_id: Optional[str] = Query(None),
) -> List[DocumentInfo]:
    BRONZE_DIR.mkdir(parents=True, exist_ok=True)
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"

    allowed: Optional[set[str]] = None
    if notebook_id:
        try:
            nb = get_registry().require(notebook_id)
        except KeyError:
            raise HTTPException(status_code=404, detail=f"notebook desconocido: {notebook_id}")
        allowed = set(nb.documents)

    out: List[DocumentInfo] = []
    for pdf in sorted(BRONZE_DIR.glob("*.pdf")):
        if allowed is not None and pdf.name not in allowed:
            continue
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
    notebook_ids: List[str] = Form(default_factory=list),
) -> UploadResponse:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Archivo sin nombre.")
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Solo se aceptan archivos .pdf")

    reg = get_registry()
    if not notebook_ids:
        notebook_ids = [DEFAULT_NOTEBOOK_ID]

    # Validar notebooks y resolver colecciones.
    resolved: List[tuple[str, str]] = []  # (notebook_id, collection_name)
    for nb_id in notebook_ids:
        try:
            nb = reg.require(nb_id)
        except KeyError:
            raise HTTPException(status_code=404, detail=f"notebook desconocido: {nb_id}")
        resolved.append((nb.id, nb.collection_name))

    BRONZE_DIR.mkdir(parents=True, exist_ok=True)
    safe = _safe_filename(file.filename)
    target = BRONZE_DIR / safe

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Archivo vacío.")
    target.write_bytes(content)

    job_id = uuid.uuid4().hex
    bus.create(job_id, filename=safe)

    notebook_targets = [{"id": nb_id, "collection_name": coll} for nb_id, coll in resolved]

    async def _runner():
        await process_single_pdf(target, job_id, bus, notebook_targets)

    background.add_task(_runner)
    return UploadResponse(job_id=job_id, filename=safe)


@router.delete("/{filename}", response_model=DeleteResponse)
async def delete_document(
    filename: str,
    notebook_id: Optional[str] = Query(None),
    purge: bool = Query(False),
) -> DeleteResponse:
    """
    Si se da `notebook_id`, el doc se desvincula de ese notebook y se borran
    sus chunks de la colección de ese notebook. Si tras la operación el doc
    no pertenece a ningún notebook (o si `purge=true`), se borran también
    los archivos en bronze/silver/chunked/gold.
    """
    name = Path(filename).name
    if not name:
        raise HTTPException(status_code=400, detail="nombre inválido")
    stem = Path(name).stem

    reg = get_registry()
    collections_to_clean: List[str] = []

    if notebook_id:
        try:
            nb = reg.require(notebook_id)
        except KeyError:
            raise HTTPException(status_code=404, detail=f"notebook desconocido: {notebook_id}")
        collections_to_clean.append(nb.collection_name)
        reg.detach_document(notebook_id, name)
    else:
        # Sin notebook_id: quitar de todos los notebooks que lo tengan.
        for nb in list(reg.notebooks_with_document(name)):
            collections_to_clean.append(nb.collection_name)
            reg.detach_document(nb.id, name)

    chroma_deleted = 0
    chroma_error: Optional[str] = None
    try:
        import chromadb

        from src.backend.vectorstore import CHROMA_HOST, CHROMA_PORT

        client = chromadb.HttpClient(host=CHROMA_HOST, port=CHROMA_PORT)
        for coll_name in collections_to_clean:
            try:
                collection = client.get_or_create_collection(name=coll_name)
                existing = collection.get(where={"source": name}, include=[])
                ids = existing.get("ids", []) or []
                if ids:
                    collection.delete(ids=ids)
                    chroma_deleted += len(ids)
            except Exception as e:
                chroma_error = f"{type(e).__name__}: {e}"
    except Exception as e:
        chroma_error = f"{type(e).__name__}: {e}"

    # Purgar archivos del FS si: explícito (purge=True) o el doc ya no está en ningún notebook.
    still_attached = len(reg.notebooks_with_document(name)) > 0
    removed: dict[str, bool] = {}
    if purge or not still_attached:
        bronze_file = BRONZE_DIR / name
        silver_file = SILVER_DIR / f"{stem}.jsonl"
        chunked_file = SILVER_CHUNKED_DIR / f"{stem}.jsonl"
        gold_file = GOLD_DIR / f"{stem}.jsonl"
        for p, key in zip(
            [bronze_file, silver_file, chunked_file, gold_file],
            ["bronze", "silver", "chunked", "gold"],
        ):
            if p.exists():
                try:
                    p.unlink()
                    removed[key] = True
                except Exception as e:
                    removed[key] = False
                    removed[f"{key}_error"] = f"{type(e).__name__}: {e}"

    return DeleteResponse(
        filename=name,
        removed=removed,
        chroma_deleted=chroma_deleted,
        chroma_error=chroma_error,
    )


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
