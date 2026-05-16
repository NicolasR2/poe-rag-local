from __future__ import annotations

import asyncio
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from src.api.routers.chat import router as chat_router
from src.api.routers.documents import router as documents_router
from src.api.routers.notebooks import router as notebooks_router
from src.api.services.jobs import bus

load_dotenv()

WEB_DIST_DIR = Path(os.getenv("WEB_DIST_DIR", "web/dist"))


def create_app() -> FastAPI:
    app = FastAPI(title="POE-RAG Local", version="0.2.0")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:8000",
            "http://127.0.0.1:8000",
        ],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.on_event("startup")
    async def _bind_loop():
        bus.bind_loop(asyncio.get_running_loop())

    app.include_router(chat_router)
    app.include_router(documents_router)
    app.include_router(notebooks_router)

    @app.get("/api/health")
    async def health():
        return {"status": "ok"}

    # Servir el build de Vite si existe (modo prod local).
    if WEB_DIST_DIR.exists() and (WEB_DIST_DIR / "index.html").exists():
        assets_dir = WEB_DIST_DIR / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/")
        async def root():
            return FileResponse(str(WEB_DIST_DIR / "index.html"))

        @app.get("/{full_path:path}")
        async def spa_fallback(full_path: str):
            # No interceptar la API.
            if full_path.startswith("api/"):
                return {"detail": "Not Found"}
            candidate = WEB_DIST_DIR / full_path
            if candidate.is_file():
                return FileResponse(str(candidate))
            return FileResponse(str(WEB_DIST_DIR / "index.html"))

    return app


app = create_app()
