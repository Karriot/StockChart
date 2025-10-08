# backend/routes/strategy_results.py
from flask import Blueprint, request, jsonify
from models import db, StrategyResult

strategy_results_bp = Blueprint("strategy_results_bp", __name__)

@strategy_results_bp.post("/api/strategy/results")
def create_result():
    body = request.get_json(force=True) or {}
    try:
        r = StrategyResult(
            strategy_id = body.get("strategy_id"),
            ticker = body["ticker"].upper(),
            interval = body["interval"],
            start_equity = float(body["stats"]["start_equity"]),
            end_equity   = float(body["stats"]["end_equity"]),
            return_pct   = float(body["stats"]["return_pct"]),
            num_trades   = int(body["stats"]["num_trades"]),
            win_rate_pct = float(body["stats"]["win_rate_pct"]),
            sharpe       = float(body["stats"].get("sharpe", 0.0)),
            max_drawdown = float(body["stats"].get("max_drawdown", 0.0)),
        )
        db.session.add(r)
        db.session.commit()
        return jsonify({"ok":True, "id": r.id})
    except Exception as e:
        db.session.rollback()
        return jsonify({"ok":False,"error":str(e)}), 400

@strategy_results_bp.get("/api/strategy/results")
def list_results():
    q = StrategyResult.query.order_by(StrategyResult.created_at.desc()).limit(200).all()
    def row(x: StrategyResult):
        return {
            "id": x.id, "strategy_id": x.strategy_id, "ticker": x.ticker, "interval": x.interval,
            "start_equity": x.start_equity, "end_equity": x.end_equity, "return_pct": x.return_pct,
            "num_trades": x.num_trades, "win_rate_pct": x.win_rate_pct, "sharpe": x.sharpe,
            "max_drawdown": x.max_drawdown, "created_at": x.created_at.isoformat()
        }
    return jsonify({"ok":True,"items":[row(i) for i in q]})

@strategy_results_bp.delete("/api/strategy/results/<int:id>")
def delete_result(id):
    r = StrategyResult.query.get_or_404(id)
    db.session.delete(r)
    db.session.commit()
    return jsonify({"ok":True})