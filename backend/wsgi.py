"""Entrada WSGI para o gunicorn: `gunicorn wsgi:app`."""
from app import create_app

app = create_app()

if __name__ == "__main__":
    # Modo dev local sem gunicorn: `python wsgi.py`
    app.run(host="0.0.0.0", port=5000, debug=True)
