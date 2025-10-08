# backend/routes/backtesting.py
from flask import Blueprint, request, jsonify
from models import StrategyDefinition
from .strategy_logic import run_backtest_with_context

backtest_bp = Blueprint("backtest_bp", __name__)

@backtest_bp.post("/api/backtest")
def backtest():
    body = request.get_json(force=True) or {}
    strategy_id = body.get("strategy_id")
    ticker = (body.get("ticker") or "MSFT").upper()
    interval = body.get("interval")

    s = StrategyDefinition.query.get(strategy_id)
    if not s:
        return jsonify({"ok":False,"error":"Estrategia no encontrada"}), 404

    result = run_backtest_with_context(
        ticker=ticker,
        interval=interval or s.timeframe,
        category=s.category,
        sentiment_filter_json=s.sentiment_filter,
        liquidity_filter_json=s.liquidity_filter,
        entry_conditions_json=s.entry_conditions,
        exit_conditions_json=s.exit_conditions,
        stop_logic_json=s.stop_logic,
        targets_logic_json=s.targets_logic
    )
    return jsonify({"ok":True,"result":result})