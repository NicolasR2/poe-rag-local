# Poe-RAG :: local

Sistema RAG local con **FastAPI + React** sobre **LM Studio** y **ChromaDB**.
Sube PDFs desde la UI y el pipeline corre en tu máquina (extracción → chunk → enriquecimiento → indexado) con progreso por SSE en tiempo real.

---

## Stack

| Componente | Tecnología |
|---|---|
| Extracción de texto | Docling |
| Chunking | `RecursiveCharacterTextSplitter` |
| Enriquecimiento (summary/keywords/entities) | LM Studio local (`LocalEnricher`) |
| Embeddings | LM Studio (`text-embedding-nomic-embed-text-v1.5`) |
| Vector store | ChromaDB (HTTP, `:8001`) |
| Chat LLM | LM Studio (`gemma-4-e4b-it` via OpenAI-compatible API) |
| Backend | FastAPI + uvicorn |
| Frontend | React + Vite (SPA, estética dark terminal) |

Todo 100% offline: una sola dependencia externa = LM Studio en localhost.

---

## Pipeline de ingesta

```
PDF (data/bronze/)
   ↓  Docling                        src/ingest/loaders.py
data/silver/<stem>.jsonl
   ↓  chunker                         src/ingest/spliter.py
data/silver/chunked/<stem>.jsonl
   ↓  LM Studio (LocalEnricher)       src/ingest/enrich.py
data/gold/<stem>.jsonl
   ↓  embeddings + Chroma             src/backend/vectorstore.py
colección vectorial lista
```

El orquestador `src/ingest/pipeline.py::process_single_pdf` ejecuta las cuatro etapas para un solo archivo y emite eventos por etapa al `JobBus` que FastAPI expone como SSE.

---

## Pre-requisitos

- Python **3.12** y un venv.
- **Node 20+** (para `web/`).
- [LM Studio](https://lmstudio.ai/) corriendo en `localhost:1234` con:
  - Chat: `gemma-4-e4b-it`
  - Embeddings: `text-embedding-nomic-embed-text-v1.5`
- ChromaDB en `localhost:8001` (proceso local o Docker — ver abajo).

---

## Arranque rápido (dev: dos procesos)

```bash
# 1) instalar deps backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env

# 2) ChromaDB
.venv\Scripts\chroma run --host 0.0.0.0 --port 8001 --path ./chroma_data

# 3) backend (otra terminal)
.venv\Scripts\python -m uvicorn src.api.main:app --reload --host 0.0.0.0 --port 8000

# 4) frontend (otra terminal)
cd web
npm install
npm run dev
```

Abre `http://localhost:5173`. El proxy de Vite reenvía `/api/*` al backend.

## Arranque "prod local" (un solo proceso)

```bash
cd web && npm run build && cd ..
python run_app.py
```

FastAPI sirve `web/dist/` y la API en el mismo origen: `http://localhost:8000`.

---

## Agregar documentos

**Desde la UI**: botón `+ add document (.pdf)` en el rail izquierdo. El monitor muestra las etapas:

```
[PARSING]   [████████████████] OK
[CHUNKING]  [████████████████] OK   42 chunks
[ENRICHING] [████████░░░░░░░░]  50%  chunk 21/42
[INDEXING]  [████████████████] OK   42 added
```

**Desde CLI** (los módulos originales siguen funcionando):

```bash
.venv\Scripts\python -m src.ingest.loaders
.venv\Scripts\python -m src.ingest.spliter
.venv\Scripts\python -c "from src.ingest.enrich import enrich_directory_local; enrich_directory_local()"
.venv\Scripts\python -c "from src.backend.vectorstore import build_or_load_vectorstore; build_or_load_vectorstore()"
```

Nomenclatura `Titulo-Autor.pdf` se infiere automáticamente; cualquier otro nombre también es válido (el stem se usa como `title`).

---

## API

| Método | Endpoint | Descripción |
|---|---|---|
| `POST` | `/api/chat` | Body `{question, k, k_candidates, show_context}` → `{answer, sources, context_chunks}` |
| `GET` | `/api/documents` | Lista PDFs en `data/bronze/` + estado por etapa |
| `POST` | `/api/documents` | `multipart/form-data` con `file=<pdf>` → `{job_id, filename}` |
| `GET` | `/api/documents/jobs/{job_id}/stream` | SSE con eventos `{stage, status, progress, message}` |
| `GET` | `/api/health` | Health check |

---

## Docker

```bash
docker-compose up --build
```

Levanta ChromaDB + la app (FastAPI sirviendo el build de React). Abre `http://localhost:8000`. LM Studio se accede vía `host.docker.internal:1234`.

---

## Estructura

```
poe_rag/
├── data/
│   ├── bronze/                # PDFs originales
│   ├── silver/                # texto extraído (.jsonl)
│   ├── silver/chunked/        # chunks (.jsonl)
│   └── gold/                  # chunks enriquecidos (.jsonl)
├── src/
│   ├── api/
│   │   ├── main.py            # FastAPI app + static SPA
│   │   ├── routers/{chat,documents}.py
│   │   ├── services/jobs.py   # JobBus (SSE)
│   │   ├── schemas.py
│   │   └── utils/format.py
│   ├── backend/
│   │   ├── generator.py
│   │   ├── retriever.py
│   │   └── vectorstore.py     # + index_single_gold()
│   └── ingest/
│       ├── loaders.py         # + load_single_pdf()
│       ├── spliter.py         # + chunk_single_silver()
│       ├── enrich.py          # + enrich_single_file()
│       ├── pipeline.py        # process_single_pdf(): orchestrator
│       ├── normalize.py
│       └── utils.py
├── web/                       # Vite + React (SPA dark terminal)
│   ├── package.json
│   ├── vite.config.ts
│   ├── index.html
│   └── src/
│       ├── App.tsx
│       ├── main.tsx
│       ├── api/client.ts
│       ├── components/        # HeaderBar, DocumentRail, UploadButton, JobMonitor, StageRow, Chat, ContextRail
│       └── styles/            # tokens.css + terminal.css
├── run_app.py                 # entry uvicorn
├── Dockerfile                 # multi-stage (node build + python runtime)
├── docker-compose.yml
├── requirements.txt
└── .env.example
```
