from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field
from typing import Any, AsyncIterator, Dict, Optional


@dataclass
class JobState:
    job_id: str
    filename: str
    created_at: float = field(default_factory=time.time)
    finished: bool = False
    error: Optional[str] = None
    queue: asyncio.Queue = field(default_factory=asyncio.Queue)
    last_event: Optional[Dict[str, Any]] = None


class JobBus:
    """Registro en memoria de jobs y sus colas de eventos.

    Cada job tiene una asyncio.Queue. El pipeline llama emit() tras cada etapa;
    el endpoint SSE consume con stream() y emite a la red."""

    def __init__(self) -> None:
        self._jobs: Dict[str, JobState] = {}
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    def bind_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    def create(self, job_id: str, filename: str) -> JobState:
        state = JobState(job_id=job_id, filename=filename)
        self._jobs[job_id] = state
        return state

    def get(self, job_id: str) -> Optional[JobState]:
        return self._jobs.get(job_id)

    def emit(self, job_id: str, event: Dict[str, Any]) -> None:
        """Thread-safe: puede llamarse desde un hilo worker."""
        state = self._jobs.get(job_id)
        if state is None:
            return
        state.last_event = event
        if event.get("stage") == "complete" or event.get("status") == "error":
            state.finished = True
            if event.get("status") == "error":
                state.error = event.get("message", "error")

        loop = self._loop
        if loop is None:
            state.queue.put_nowait(event)
            return
        try:
            asyncio.run_coroutine_threadsafe(state.queue.put(event), loop)
        except RuntimeError:
            state.queue.put_nowait(event)

    async def stream(self, job_id: str) -> AsyncIterator[Dict[str, Any]]:
        state = self._jobs.get(job_id)
        if state is None:
            return
        while True:
            event = await state.queue.get()
            yield event
            if event.get("stage") == "complete" or event.get("status") == "error":
                return


bus = JobBus()
