FROM python:3.11-slim

WORKDIR /app

# Install system dependencies for docling and other packages
RUN apt-get update && apt-get install -y \
    build-essential \
    libgl1-mesa-glx \
    libglib2.0-0 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Copy and install dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY . .

# Expose Gradio port
EXPOSE 7860

# Run the Gradio app
CMD ["python", "-m", "gradio", "src/frontend/gradio_app.py", "--server-name", "0.0.0.0", "--server-port", "7860"]
