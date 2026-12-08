# syntax=docker/dockerfile:1.7
FROM python:3.11-slim

WORKDIR /app

# Install system dependencies (curl for healthcheck, build-essential for compiling extensions)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    wget \
    build-essential \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .

# Install Python requirements
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install -r requirements.txt

COPY . .

# Unpack scripture database if needed (from committed .gz)
RUN python -c "import gzip, shutil, os; os.path.exists('sacred_texts.db') or (os.path.exists('sacred_texts.db.gz') and shutil.copyfileobj(gzip.open('sacred_texts.db.gz', 'rb'), open('sacred_texts.db', 'wb')))"

ARG AMANAH_MODERATION_SOURCE_SHA
LABEL org.amanah.source-sha="${AMANAH_MODERATION_SOURCE_SHA}"


ENV HOST=0.0.0.0 PORT=8000 PYTHONUNBUFFERED=1
EXPOSE 8000

HEALTHCHECK --interval=20s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -f http://localhost:8000/v1/health || exit 1

CMD ["python", "main.py"]
