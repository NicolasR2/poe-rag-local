from __future__ import annotations

import asyncio

from fastapi import APIRouter, HTTPException

from src.api.schemas import ChatRequest, ChatResponse, ContextChunk
from src.api.services.notebooks import DEFAULT_NOTEBOOK_ID, get_registry
from src.api.utils.format import clean_answer, format_context_chunks, format_sources
from src.backend.generator import generate_answer

router = APIRouter(prefix="/api", tags=["chat"])


@router.post("/chat", response_model=ChatResponse)
async def chat(payload: ChatRequest) -> ChatResponse:
    question = (payload.question or "").strip()
    if not question:
        raise HTTPException(status_code=400, detail="Pregunta vacía.")

    reg = get_registry()
    nb_id = payload.notebook_id or DEFAULT_NOTEBOOK_ID
    try:
        nb = reg.require(nb_id)
    except KeyError:
        raise HTTPException(status_code=404, detail=f"notebook desconocido: {nb_id}")

    try:
        answer_raw, docs = await asyncio.to_thread(
            generate_answer,
            question,
            payload.k,
            payload.k_candidates,
            nb.collection_name,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"{type(e).__name__}: {e}")

    answer = clean_answer(answer_raw)
    sources = format_sources(docs)
    chunks = (
        [ContextChunk(**c) for c in format_context_chunks(docs)]
        if payload.show_context
        else []
    )

    return ChatResponse(answer=answer, sources=sources, context_chunks=chunks)
