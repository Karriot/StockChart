# backend/models/__init__.py
from flask_sqlalchemy import SQLAlchemy
from datetime import datetime

db = SQLAlchemy()

class StrategyDefinition(db.Model):
    __tablename__ = "strategies"
    id = db.Column(db.Integer, primary_key=True)

    name = db.Column(db.String(120), nullable=False)
    description = db.Column(db.Text)

    category = db.Column(db.String(50), default="swing")   # 'largo_plazo' | 'swing' | 'scalping'
    timeframe = db.Column(db.String(10), default="1d")     # '4h' | '1d' | '1wk' | '1mo'

    sentiment_filter = db.Column(db.Text)   # JSON (str)
    liquidity_filter = db.Column(db.Text)   # JSON (str)

    entry_conditions = db.Column(db.Text)   # JSON (str)
    exit_conditions  = db.Column(db.Text)   # JSON (str)
    stop_logic       = db.Column(db.Text)   # JSON (str)
    targets_logic    = db.Column(db.Text)   # JSON (str)

    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class StrategyResult(db.Model):
    __tablename__ = "strategy_results"
    id = db.Column(db.Integer, primary_key=True)
    strategy_id = db.Column(db.Integer, db.ForeignKey("strategies.id"))

    ticker = db.Column(db.String(20))
    interval = db.Column(db.String(10))

    start_equity = db.Column(db.Float)
    end_equity   = db.Column(db.Float)
    return_pct   = db.Column(db.Float)
    num_trades   = db.Column(db.Integer)
    win_rate_pct = db.Column(db.Float)
    sharpe       = db.Column(db.Float)
    max_drawdown = db.Column(db.Float)

    created_at = db.Column(db.DateTime, default=datetime.utcnow)