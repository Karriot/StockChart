# backend/routes/strategy_definitions.py
from flask import Blueprint, request, jsonify
from models import db, StrategyDefinition
import json

strategy_def_bp = Blueprint("strategy_def_bp", __name__)

@strategy_def_bp.post("/api/strategies")
def create_strategy():
    body = request.get_json(force=True) or {}
    s = StrategyDefinition(
        name = body["name"],
        description = body.get("description",""),
        category = body.get("category","swing"),
        timeframe = body.get("timeframe","1d"),
        sentiment_filter = json.dumps(body.get("sentiment_filter",{}), ensure_ascii=False),
        liquidity_filter = json.dumps(body.get("liquidity_filter",{}), ensure_ascii=False),
        entry_conditions = json.dumps(body.get("entry_conditions",[]), ensure_ascii=False),
        exit_conditions = json.dumps(body.get("exit_conditions",[]), ensure_ascii=False),
        stop_logic = json.dumps(body.get("stop_logic",{}), ensure_ascii=False),
        targets_logic = json.dumps(body.get("targets_logic",{}), ensure_ascii=False),
    )
    db.session.add(s)
    db.session.commit()
    return jsonify({"ok":True,"id":s.id})

@strategy_def_bp.get("/api/strategies")
def list_strategies():
    q = StrategyDefinition.query.order_by(StrategyDefinition.created_at.desc()).all()
    def row(x: StrategyDefinition):
        return {
            "id": x.id,
            "name": x.name,
            "description": x.description,
            "category": x.category,
            "timeframe": x.timeframe,
            "sentiment_filter": x.sentiment_filter,
            "liquidity_filter": x.liquidity_filter,
            "entry_conditions": x.entry_conditions,
            "exit_conditions": x.exit_conditions,
            "stop_logic": x.stop_logic,
            "targets_logic": x.targets_logic,
            "created_at": x.created_at.isoformat(),
        }
    return jsonify({"ok":True,"items":[row(s) for s in q]})