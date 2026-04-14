#!/usr/bin/env python
"""Script simple para ejecutar la app POE-RAG sin problemas de imports."""

import sys
import os

# Asegurar que el directorio actual esté en el path
sys.path.insert(0, os.path.dirname(__file__))

# Cargar variables de entorno
from dotenv import load_dotenv
load_dotenv()

# Importar y ejecutar la app
from src.frontend.gradio_app import build_app

if __name__ == "__main__":
    app = build_app()
    app.launch(server_name="0.0.0.0", server_port=7860, show_error=True)
