# app.py (extracto)
import os
from flask import Flask, jsonify
from flask_cors import CORS
from models.watchlist import db
from routes.watchlists import watchlists_bp
from routes.market import market_bp
from routes.strategy_definitions import strategy_def_bp
from routes.backtesting import backtest_bp
from routes.strategy_results import strategy_results_bp

def create_app():
    app = Flask(__name__, instance_relative_config=True)

    # Asegura que la carpeta instance exista
    os.makedirs(app.instance_path, exist_ok=True)

    # Usa la BD dentro de instance_path
    db_path = os.path.join(app.instance_path, "ams.db")
    app.config["SQLALCHEMY_DATABASE_URI"] = f"sqlite:///{db_path}"
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    app.config["JSON_SORT_KEYS"] = False

    

    CORS(app)
    db.init_app(app)

    app.register_blueprint(watchlists_bp)
    app.register_blueprint(market_bp)
    app.register_blueprint(strategy_def_bp)
    app.register_blueprint(backtest_bp)
    app.register_blueprint(strategy_results_bp)



    @app.route("/")
    def home():
        return jsonify({"msg": "AMS Backend funcionando ✅"})

    return app

if __name__ == "__main__":
    app = create_app()
    with app.app_context():
        db.create_all()
    app.run(host="0.0.0.0", port=5003, debug=True)