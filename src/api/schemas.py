from __future__ import annotations

from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    question: str
    k: int = Field(default=4, ge=1, le=16)
    k_candidates: int = Field(default=8, ge=1, le=32)
    show_context: bool = True
    notebook_id: Optional[str] = None


class ContextChunk(BaseModel):
    index: int
    text: str
    metadata: Dict[str, Any] = {}


class ChatResponse(BaseModel):
    answer: str
    sources: List[str] = []
    context_chunks: List[ContextChunk] = []


class DocumentInfo(BaseModel):
    filename: str
    stem: str
    has_silver: bool
    has_chunked: bool
    has_gold: bool
    size_bytes: int


class UploadResponse(BaseModel):
    job_id: str
    filename: str


class DeleteResponse(BaseModel):
    filename: str
    removed: Dict[str, Any] = {}
    chroma_deleted: int = 0
    chroma_error: Optional[str] = None


class JobEvent(BaseModel):
    stage: str
    status: Optional[str] = None
    progress: Optional[float] = None
    message: Optional[str] = None
    total_chunks: Optional[int] = None
    added: Optional[int] = None


class NotebookInfo(BaseModel):
    id: str
    name: str
    collection_name: str
    documents: List[str] = []
    created_at: float


class NotebookCreate(BaseModel):
    name: str
