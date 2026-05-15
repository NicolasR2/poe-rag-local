#!/usr/bin/env python
"""Entry point for POE-RAG local: launches FastAPI via uvicorn.

In dev you typically run uvicorn directly with --reload. This script is the
single-command launcher for "prod local": it serves the built React SPA from
web/dist (if present) and exposes /api/* in the same origin.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

from dotenv import load_dotenv

load_dotenv()

import uvicorn

if __name__ == "__main__":
    uvicorn.run(
        "src.api.main:app",
        host=os.getenv("API_HOST", "0.0.0.0"),
        port=int(os.getenv("API_PORT", "8000")),
        reload=False,
    )
