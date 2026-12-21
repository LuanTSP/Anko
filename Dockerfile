FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    ANKO_VAULT=/vault \
    ANKO_DATA=/data \
    ANKO_HOST=0.0.0.0 \
    ANKO_PORT=8080

WORKDIR /app
COPY pyproject.toml README.md ./
COPY anko ./anko
RUN pip install . \
    && mkdir -p /vault /data

# O usuário real vem do compose (user: PUID:PGID), para bater com o Syncthing.
USER 1000:1000
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD python -c "import os,urllib.request; urllib.request.urlopen('http://127.0.0.1:%s/health' % os.environ.get('ANKO_PORT','8080'), timeout=4)"

CMD ["python", "-m", "anko"]
