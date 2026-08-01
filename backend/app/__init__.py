"""Application factory do backend Flask (a API "burra" zero-knowledge)."""
from flask import Flask, jsonify
from flask_cors import CORS

from . import db
from .blueprints.audit import bp as audit_bp
from .blueprints.auth import bp as auth_bp
from .blueprints.shares import bp as shares_bp
from .blueprints.vault import bp as vault_bp
from .config import Config


def _register_error_handlers(app: Flask) -> None:
    @app.errorhandler(404)
    def not_found(_e):
        return jsonify(error="not_found", message="Recurso não encontrado."), 404

    @app.errorhandler(405)
    def method_not_allowed(_e):
        return jsonify(error="method_not_allowed", message="Método não permitido."), 405

    @app.errorhandler(500)
    def server_error(_e):
        # Nunca vaza stack trace para o cliente.
        return jsonify(error="server_error", message="Erro interno."), 500


def create_app(overrides: dict | None = None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    if overrides:
        app.config.update(overrides)

    origins = [o.strip() for o in app.config["CORS_ORIGINS"].split(",") if o.strip()]
    CORS(app, resources={r"/api/*": {"origins": origins}})

    db.init_app(app)

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(vault_bp, url_prefix="/api")
    app.register_blueprint(audit_bp, url_prefix="/api/audit")
    app.register_blueprint(shares_bp, url_prefix="/api")

    @app.get("/api/health")
    def health():
        return jsonify(status="ok")

    _register_error_handlers(app)
    return app
