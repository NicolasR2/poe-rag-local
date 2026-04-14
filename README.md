# Poe-RAG

Sistema de **Recuperación Aumentada por Generación (RAG)** extensible.  
Originalmente basado en cuentos de Edgar Allan Poe, ahora soporta cualquier corpus de PDFs — incluyendo documentos de jurisprudencia u otro dominio.

---

## Stack tecnológico

| Componente | Tecnología |
|---|---|
| Extracción de texto | Docling |
| Embeddings | LM Studio (nomic-embed-text) via OpenAI-compatible API |
| Generación de respuestas | LM Studio (gemma-4-e4b-it) via OpenAI-compatible API |
| Vector store | ChromaDB (HTTP server local) |
| Enriquecimiento de chunks | LM Studio local (sin necesidad de Google API) |
| Frontend | Gradio |

---

## Arquitectura del pipeline de ingesta

```
PDFs (data/bronze/)
      ↓  src/ingest/loaders.py   — Docling extrae texto
data/silver/                     — documentos normalizados (.jsonl)
      ↓  src/ingest/spliter.py   — divide en chunks ~1000 chars
data/silver/chunked/             — chunks (.jsonl)
      ↓  src/ingest/enrich.py    — LLM añade resumen, keywords, entidades
data/gold/                       — chunks enriquecidos (.jsonl)
      ↓  src/backend/vectorstore.py — embeddings + indexación
ChromaDB                         — colección vectorial lista para consulta
```

---

## Ejecución local (sin Docker)

### Prerequisitos

- Python 3.12
- [LM Studio](https://lmstudio.ai/) corriendo con:
  - Modelo de chat: `gemma-4-e4b-it` (o similar)
  - Modelo de embeddings: `text-embedding-nomic-embed-text-v1.5`
  - Servidor habilitado en `localhost:1234`

### 1. Instalar dependencias

```bash
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
```

### 2. Configurar variables de entorno

Copia `.env.example` a `.env` y ajusta:

```env
LM_STUDIO_BASE_URL=http://localhost:1234/v1
LM_STUDIO_MODEL=gemma-4-e4b-it
LM_STUDIO_EMBED_MODEL=text-embedding-nomic-embed-text-v1.5
LM_STUDIO_RERANK_MODEL=gemma-4-e4b-it

OLLAMA_EMBED_BASE_URL=http://localhost:1234/v1
OLLAMA_EMBED_MODEL=text-embedding-nomic-embed-text-v1.5
OLLAMA_RERANK_BASE_URL=http://localhost:1234/v1
OLLAMA_RERANK_MODEL=gemma-4-e4b-it

CHROMA_HOST=localhost
CHROMA_PORT=8001
CHROMA_COLLECTION_NAME=poe_collection
```

### 3. Iniciar ChromaDB

```bash
.venv\Scripts\chroma run --host 0.0.0.0 --port 8001 --path ./chroma_data
```

### 4. Iniciar la app

```bash
python run_app.py
```

Abre `http://localhost:7860` en el navegador.

---

## Añadir nuevos PDFs al corpus

### Convención de nombres (para Poe u obras literarias)

```
Titulo_del_libro-Apellido_Nombre.pdf
```

El pipeline extrae automáticamente `title` y `author` del nombre del archivo.

### Convención para documentos legales / técnicos

Cualquier nombre es válido — el título se toma del nombre del archivo completo.

### Pasos

```bash
# 1. Coloca el PDF en data/bronze/

# 2. Extrae texto (Docling)
.venv\Scripts\python -m src.ingest.loaders

# 3. Divide en chunks
.venv\Scripts\python -m src.ingest.spliter

# 4. Enriquece con LM Studio (local, sin Google API)
.venv\Scripts\python -c "
from src.ingest.enrich import enrich_directory_local
enrich_directory_local()
"

# 5. Indexa en ChromaDB
.venv\Scripts\python -c "
from src.backend.vectorstore import build_or_load_vectorstore
build_or_load_vectorstore()
"
```

> **Nota:** El paso 4 es opcional. Si lo omites, copia los archivos de `data/silver/chunked/` directamente a `data/gold/` y pasa al paso 5. El RAG funciona igual, sin metadatos de enriquecimiento.

---

## Ejecución con Docker

```bash
docker-compose up --build
```

Requiere `GOOGLE_API_KEY` en `.env` para el paso de enriquecimiento con Gemini.

---

## Estructura del proyecto

```
poe_rag/
├── data/
│   ├── bronze/          # PDFs originales (no versionado)
│   ├── silver/          # Texto extraído y normalizado (no versionado)
│   └── gold/            # Chunks enriquecidos listos para indexar (no versionado)
├── src/
│   ├── backend/
│   │   ├── generator.py     # Chain RAG: retriever + prompt + LLM
│   │   ├── retriever.py     # Retriever híbrido BM25 + vectorial (RRF)
│   │   └── vectorstore.py   # Ingesta y carga de ChromaDB
│   ├── frontend/
│   │   └── gradio_app.py    # Interfaz de chat
│   └── ingest/
│       ├── loaders.py       # Extracción de PDFs con Docling
│       ├── normalize.py     # Limpieza de texto y metadatos
│       ├── spliter.py       # Chunking con RecursiveCharacterTextSplitter
│       ├── enrich.py        # Enriquecimiento con Gemini o LM Studio local
│       └── utils.py         # Utilidades de I/O
├── run_app.py           # Entry point local
├── docker-compose.yml   # Stack completo con Docker
├── Dockerfile
├── requirements.txt
└── .env.example
```

---

## Cambios realizados respecto al proyecto original

### Soporte de ejecución local sin Docker
- `run_app.py`: script de arranque que resuelve imports relativos correctamente.
- ChromaDB se ejecuta como proceso local (`chroma run`) en lugar de contenedor.

### Migración de Ollama a LM Studio
- `src/backend/vectorstore.py`: adaptado el endpoint de embeddings al formato OpenAI-compatible (`/v1/embeddings`) que usa LM Studio.
- `src/backend/retriever.py`: idem para queries.
- `.env`: actualizados los nombres de modelo (`gemma-4-e4b-it`, `text-embedding-nomic-embed-text-v1.5`).

### Optimización de ingesta con batching GPU
- `src/backend/vectorstore.py`: la función de embeddings ahora envía batches de 64 textos por llamada en lugar de uno por uno — **10-20x más rápido** al aprovechar paralelismo GPU de LM Studio.

### Enriquecimiento local sin Google API
- `src/ingest/enrich.py`: añadido `LocalEnricher` y `enrich_directory_local()` que usan el modelo de chat de LM Studio en lugar de Gemini. No requiere `GOOGLE_API_KEY`. El import de `google.genai` es ahora lazy (no falla si no está instalado).

### Corrección de metadatos para ChromaDB 1.x
- `src/backend/vectorstore.py`: `sanitize_metadata` convierte `None` a `""` — ChromaDB 1.x no acepta `None` como valor de metadata.

### Soporte para corpus de jurisprudencia
- Pipeline probado y funcional con 10 PDFs de sentencias y autos del TAM (DIMAR, Corpamag, playas).
- Nomenclatura de archivos sin patrón `Titulo-Autor` soportada correctamente.
