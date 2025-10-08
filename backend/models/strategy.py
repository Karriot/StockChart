from flask import Blueprint, request, jsonify
import yfinance as yf
import pandas as pd
import numpy as np

strategy_bp = Blueprint("strategy_bp", __name__)

# ─────────── util: carga OHLC por timeframe ───────────
def load_ohlc(ticker: str, interval: str) -> pd.DataFrame:
    if interval == "4h":
        df = yf.download(ticker, period="60d", interval="60m", progress=False, auto_adjust=True)
        if df.empty: return df
        df = df.resample("240min").agg({"Open":"first","High":"max","Low":"min","Close":"last","Volume":"sum"}).dropna()
    elif interval in ("1wk","1mo"):
        base = yf.download(ticker, period="max", interval="1d", progress=False, auto_adjust=True)
        if base.empty: return base
        rule = "W-MON" if interval=="1wk" else "M"
        df = base.resample(rule).agg({"Open":"first","High":"max","Low":"min","Close":"last","Volume":"sum"}).dropna()
    else:
        df = yf.download(ticker, period="max", interval="1d", progress=False, auto_adjust=True)
    return df

# ─────────── indicadores básicos ───────────
def add_sma(df: pd.DataFrame, n: int):
    col = f"SMA_{n}"
    if col not in df:
        df[col] = df["Close"].rolling(n, min_periods=n).mean()

def add_ema(df: pd.DataFrame, n: int):
    col = f"EMA_{n}"
    if col not in df:
        df[col] = df["Close"].ewm(span=n, adjust=False).mean()

def add_rsi(df: pd.DataFrame, n: int):
    col = f"RSI_{n}"
    if col in df: return
    delta = df["Close"].diff()
    gain = delta.clip(lower=0)
    loss = -delta.clip(upper=0)
    avg_gain = gain.ewm(alpha=1/n, adjust=False).mean()
    avg_loss = loss.ewm(alpha=1/n, adjust=False).mean()
    rs = avg_gain / (avg_loss.replace(0, np.nan))
    df[col] = 100 - (100 / (1 + rs))
    df[col] = df[col].fillna(method="bfill")

# ─────────── parse helpers ───────────
def parse_series_token(token: str, df: pd.DataFrame) -> str:
    """Devuelve el nombre de columna en df para 'SMA(20)', 'EMA(50)', 'Close', etc."""
    token = token.upper().strip()
    if token == "CLOSE": return "Close"
    if token.startswith("SMA("):
        n = int(token[token.find("(")+1:token.find(")")])
        add_sma(df, n);  return f"SMA_{n}"
    if token.startswith("EMA("):
        n = int(token[token.find("(")+1:token.find(")")])
        add_ema(df, n);  return f"EMA_{n}"
    raise ValueError(f"Indicador no soportado: {token}")

# ─────────── condiciones ───────────
def cond_crossover(df, left_col, right_col, i):
    if i == 0: return False
    return (df[left_col].iat[i-1] <= df[right_col].iat[i-1]) and (df[left_col].iat[i] > df[right_col].iat[i])

def cond_crossunder(df, left_col, right_col, i):
    if i == 0: return False
    return (df[left_col].iat[i-1] >= df[right_col].iat[i-1]) and (df[left_col].iat[i] < df[right_col].iat[i])

def cond_rsi_lt(df, period, level, i):
    add_rsi(df, period); col = f"RSI_{period}"
    return df[col].iat[i] < float(level)

def cond_rsi_gt(df, period, level, i):
    add_rsi(df, period); col = f"RSI_{period}"
    return df[col].iat[i] > float(level)

# ─────────── backtest genérico (long only) ───────────
def run_strategy(df: pd.DataFrame, cfg: dict):
    df = df.copy()
    df = df.dropna().copy()

    side = (cfg.get("side") or "long").lower()
    if side != "long":
        # para empezar, solo long; se puede extender a short
        side = "long"

    entries = cfg.get("entries") or []
    exits   = cfg.get("exits")   or []
    initial_cash = float(cfg.get("initial_cash", 10000.0))
    fee_bps = float(cfg.get("fee_bps", 10.0))
    fee = fee_bps / 10000.0

    # Prepara columnas necesarias (SMA/EMA…) detectando en entries/exits
    needed = []
    for c in entries + exits:
        if c["type"] in ("crossover","crossunder"):
            needed += [c["left"], c["right"]]
    for tok in needed:
        if tok.upper().startswith("SMA("): add_sma(df, int(tok[tok.find("(")+1:tok.find(")")]))
        if tok.upper().startswith("EMA("): add_ema(df, int(tok[tok.find("(")+1:tok.find(")")]))
    df.dropna(inplace=True)

    position = 0
    entry_px = None
    entry_i  = None
    cash = initial_cash
    shares = 0.0
    trades = []
    markers = []
    equity = []

    for i, (ts, row) in enumerate(df.iterrows()):
        px = float(row["Close"])

        # salida si en posición
        if position == 1:
            exit_now = False

            # 1) reglas técnicas
            for ex in exits:
                t = ex["type"]
                if t == "crossunder":
                    l = parse_series_token(ex["left"], df)
                    r = parse_series_token(ex["right"], df)
                    if cond_crossunder(df, l, r, i): exit_now = True; break
                elif t == "crossover":
                    l = parse_series_token(ex["left"], df)
                    r = parse_series_token(ex["right"], df)
                    if cond_crossover(df, l, r, i): exit_now = True; break
                elif t == "rsi_lt":
                    if cond_rsi_lt(df, int(ex.get("period",14)), float(ex.get("level",30)), i): exit_now = True; break
                elif t == "rsi_gt":
                    if cond_rsi_gt(df, int(ex.get("period",14)), float(ex.get("level",70)), i): exit_now = True; break

            # 2) stop/take/time
            if not exit_now and entry_px is not None:
                chg = (px / entry_px) - 1.0
                for ex in exits:
                    if ex["type"] == "stop" and chg <= float(ex["percent"]):
                        exit_now = True; break
                    if ex["type"] == "take" and chg >= float(ex["percent"]):
                        exit_now = True; break
                    if ex["type"] == "time" and (i - entry_i) >= int(ex["bars"]):
                        exit_now = True; break

            if exit_now:
                proceeds = shares * px * (1 - fee)
                cash += proceeds
                trades.append({"time": ts.isoformat(), "side": "SELL", "price": px, "size": shares})
                markers.append({
                    "time": ts.isoformat(), "position":"aboveBar", "shape":"arrowDown",
                    "color":"#c62828", "text":"SELL"
                })
                shares = 0.0
                position = 0
                entry_px = None
                entry_i  = None

        # entrada si fuera de mercado
        if position == 0:
            ok = True
            for en in entries:
                t = en["type"]
                if t == "crossover":
                    l = parse_series_token(en["left"], df)
                    r = parse_series_token(en["right"], df)
                    if not cond_crossover(df, l, r, i): ok = False; break
                elif t == "crossunder":
                    l = parse_series_token(en["left"], df)
                    r = parse_series_token(en["right"], df)
                    if not cond_crossunder(df, l, r, i): ok = False; break
                elif t == "rsi_lt":
                    if not cond_rsi_lt(df, int(en.get("period",14)), float(en.get("level",30)), i): ok = False; break
                elif t == "rsi_gt":
                    if not cond_rsi_gt(df, int(en.get("period",14)), float(en.get("level",70)), i): ok = False; break
                else:
                    ok = False; break
            if ok:
                size = cash / px
                cost = size * px * (1 + fee)
                if cost <= cash:
                    cash -= cost
                    shares += size
                    position = 1
                    entry_px = px
                    entry_i  = i
                    trades.append({"time": ts.isoformat(), "side": "BUY", "price": px, "size": size})
                    markers.append({
                        "time": ts.isoformat(), "position":"belowBar", "shape":"arrowUp",
                        "color":"#2e7d32", "text":"BUY"
                    })

        # equity
        equity.append({"time": ts.isoformat(), "equity": cash + shares * px})

    # cierre si queda posición
    if position == 1 and len(df):
        px = float(df["Close"].iloc[-1])
        cash += shares * px * (1 - fee)
        trades.append({"time": df.index[-1].isoformat(), "side":"SELL", "price":px, "size":shares})
        markers.append({
            "time": df.index[-1].isoformat(), "position":"aboveBar", "shape":"arrowDown",
            "color":"#c62828", "text":"SELL"
        })
        equity[-1]["equity"] = cash
        shares = 0

    start_equity = float(cfg.get("initial_cash", 10000.0))
    end_equity   = equity[-1]["equity"] if equity else start_equity
    ret = (end_equity / start_equity - 1) if start_equity else 0.0

    # winrate por BUY->SELL
    wins=loss=0; entry=None
    for tr in trades:
        if tr["side"]=="BUY": entry = tr["price"]
        elif tr["side"]=="SELL" and entry is not None:
            if tr["price"] > entry: wins += 1
            else: loss += 1
            entry=None

    stats = {
        "start_equity": start_equity,
        "end_equity": end_equity,
        "return_pct": ret*100,
        "num_trades": sum(1 for t in trades if t["side"]=="SELL"),
        "win_rate_pct": (wins / max(1, wins+loss)) * 100.0
    }

    return {"trades":trades, "markers":markers, "equity":equity, "stats":stats}

@strategy_bp.post("/api/strategy/run")
def run():
    body = request.get_json(force=True) or {}
    ticker   = (body.get("ticker") or "MSFT").upper()
    interval = body.get("interval") or "1d"
    cfg = {
        "side": body.get("side","long"),
        "entries": body.get("entries", []),
        "exits": body.get("exits", []),
        "initial_cash": body.get("initial_cash", 10000.0),
        "fee_bps": body.get("fee_bps", 10.0),
    }
    df = load_ohlc(ticker, interval)
    if df is None or df.empty:
        return jsonify({"ok": True, "result": {"trades":[], "markers":[], "equity":[], "stats":{}}})
    result = run_strategy(df, cfg)
    return jsonify({"ok": True, "result": result})

#==================================================
# ─────────── STRATEGY DEFINICIO ───────────---
f# backend/models.py
from flask_sqlalchemy import SQLAlchemy
from datetime import datetime

db = SQLAlchemy()

class StrategyDefinition(db.Model):
    __tablename__ = "strategies"
    id = db.Column(db.Integer, primary_key=True)

    name = db.Column(db.String(120), nullable=False)
    description = db.Column(db.Text)

    # clasificación
    category = db.Column(db.String(50), default="swing")   # 'largo_plazo' | 'swing' | 'scalping'
    timeframe = db.Column(db.String(10), default="1d")     # '4h' | '1d' | '1wk' | '1mo'

    # prefiltros (JSON en texto)
    sentiment_filter = db.Column(db.Text)  # p.ej: {"sp500_above_sma200": true, "vix_max": 20}
    liquidity_filter = db.Column(db.Text)  # p.ej: {"avg_dollar_vol_min": 2e7, "market_cap_min": 1e9}

    # reglas (JSON en texto)
    entry_conditions = db.Column(db.Text)  # array de reglas
    exit_conditions = db.Column(db.Text)   # array de reglas
    stop_logic = db.Column(db.Text)        # {"type":"atr","atr_mult":0.5}
    targets_logic = db.Column(db.Text)     # {"t1_r":1,"t2_r":2,"t3_r":3,"tp2_pct":0.5,"tp3_pct":0.25,"runner":"ema20"}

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