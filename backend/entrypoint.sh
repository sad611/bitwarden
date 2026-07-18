#!/bin/sh
# Espera o Postgres subir e então lança o gunicorn.
set -e

python -c "import os; from app.db import wait_for_db; wait_for_db(os.environ['DATABASE_URL'])"

exec gunicorn --workers "${GUNICORN_WORKERS:-2}" \
              --bind 0.0.0.0:5000 \
              --timeout 120 \
              --access-logfile - \
              wsgi:app
