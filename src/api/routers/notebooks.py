from __future__ import annotations

from typing import List

from fastapi import APIRouter, HTTPException, Response

from src.api.schemas import NotebookCreate, NotebookInfo
from src.api.services.notebooks import get_registry

router = APIRouter(prefix="/api/notebooks", tags=["notebooks"])


def _to_info(nb) -> NotebookInfo:
    return NotebookInfo(
        id=nb.id,
        name=nb.name,
        collection_name=nb.collection_name,
        documents=list(nb.documents),
        created_at=nb.created_at,
    )


@router.get("", response_model=List[NotebookInfo])
async def list_notebooks(response: Response) -> List[NotebookInfo]:
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    return [_to_info(nb) for nb in get_registry().list()]


@router.post("", response_model=NotebookInfo)
async def create_notebook(payload: NotebookCreate) -> NotebookInfo:
    name = (payload.name or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="el nombre no puede estar vacío")
    try:
        nb = get_registry().create(name)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return _to_info(nb)


@router.delete("/{notebook_id}", response_model=NotebookInfo)
async def delete_notebook(notebook_id: str) -> NotebookInfo:
    reg = get_registry()
    try:
        nb = reg.require(notebook_id)
    except KeyError:
        raise HTTPException(status_code=404, detail=f"notebook desconocido: {notebook_id}")

    # Mejor esfuerzo: borrar la colección Chroma del notebook.
    try:
        import chromadb

        from src.backend.vectorstore import CHROMA_HOST, CHROMA_PORT

        client = chromadb.HttpClient(host=CHROMA_HOST, port=CHROMA_PORT)
        try:
            client.delete_collection(nb.collection_name)
        except Exception:
            pass
    except Exception:
        pass

    reg.delete(notebook_id)
    return _to_info(nb)
