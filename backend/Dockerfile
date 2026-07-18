FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# psycopg[binary] e argon2-cffi trazem wheels — não precisamos de toolchain C.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 5000

# `sh entrypoint.sh` tolera ausência do bit de execução (útil vindo do Windows).
CMD ["sh", "entrypoint.sh"]
