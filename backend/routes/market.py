# backend/routes/market.py
from flask import Blueprint, request, jsonify, current_app as app
import yfinance as yf
import pandas as pd
import math
from datetime import timezone

# 👉 El prefijo lo ponemos una sola vez aquí
market_bp = Blueprint("market_bp", __name__, url_prefix="/api/market")

# -------------------------------------------------------------------
# Helper
# -------------------------------------------------------------------
def _to_float(x):
    """Convierte Series/ndarray/escalar a float seguro (None si NaN)."""
    try:
        if hasattr(x, "item"):  # numpy scalar
            val = x.item()
        elif hasattr(x, "iloc"):  # pandas Series
            val = x.iloc[-1]
        else:
            val = x
        if val is None:
            return None
        f = float(val)
        return None if math.isnan(f) else f
    except Exception:
        return None


# -------------------------------------------------------------------
# Endpoint: /api/market/quotes
# -------------------------------------------------------------------
@market_bp.get("/quotes")
def quotes():
    tickers = (request.args.get("tickers") or "").upper().replace(" ", "")
    if not tickers:
        return jsonify({"error": "tickers=MSFT,AAPL"}), 400

    syms = [t for t in tickers.split(",") if t]
    data = {}

    for t in syms:
        try:
            df = yf.download(t, period="5d", interval="1d", auto_adjust=True, progress=False)
            if df.empty:
                data[t] = {"price": None, "currency": None, "time": None}
                continue

            price = float(df["Close"].iloc[-1])
            ts = df.index[-1]
            time_str = ts.strftime("%Y-%m-%d")

            data[t] = {"price": price, "currency": "USD", "time": time_str}
        except Exception as e:
            data[t] = {"price": None, "currency": None, "time": None, "error": str(e)}

    return jsonify(data)


# -------------------------------------------------------------------
# Endpoint: /api/market/quotes2
# -------------------------------------------------------------------
@market_bp.get("/quotes2")
def quotes2():
    tickers = (request.args.get("tickers") or "").upper().replace(" ", "")
    if not tickers:
        return jsonify({})

    out = {}
    for t in tickers.split(","):
        try:
            df = yf.download(t, period="5d", interval="1d", progress=False, auto_adjust=True)
            if df is None or df.empty:
                out[t] = None
                continue

            if len(df) == 1:
                last_close = _to_float(df["Close"].iloc[-1])
                prev_close = None
            else:
                last_close = _to_float(df["Close"].iloc[-1])
                prev_close = _to_float(df["Close"].iloc[-2])

            if last_close is None:
                out[t] = None
                continue

            if prev_close is not None and prev_close != 0:
                chg = last_close - prev_close
                chg_pct = (chg / prev_close) * 100.0
            else:
                chg = 0.0
                chg_pct = 0.0

            ts = df.index[-1]
            if hasattr(ts, "to_pydatetime"):
                ts = ts.to_pydatetime().astimezone(timezone.utc).isoformat()

            out[t] = {
                "price": round(last_close, 4),
                "change": round(chg, 4),
                "change_pct": round(chg_pct, 4),
                "time": ts,
            }

        except Exception as e:
            app.logger.warning(f"quotes2 yfinance error for {t}: {e}")
            out[t] = None

    return jsonify(out)


# -------------------------------------------------------------------
# Endpoint: /api/market/ohlc (para Chart: soporta 4h, 1d, 1wk, 1mo)
# -------------------------------------------------------------------
@market_bp.get("/ohlc")
def ohlc():
    ticker = (request.args.get("ticker") or "").upper().strip()
    interval = (request.args.get("interval") or "1d").strip()
    date_from = request.args.get("from")

    if not ticker:
        return jsonify({"ok": False, "error": "ticker requerido"}), 400

    try:
        if interval == "4h":
            # Descargar 60 días de datos de 1h y reagrupar en 4h
            base = yf.download(ticker, period="60d", interval="60m", progress=False, auto_adjust=True)
            if base is None or base.empty:
                return jsonify({"ok": True, "bars": []})
            df = base.resample("240min").agg({
                "Open": "first",
                "High": "max",
                "Low": "min",
                "Close": "last",
                "Volume": "sum"
            }).dropna()

        elif interval in ("1wk", "1mo"):
            daily = yf.download(ticker, period="max", interval="1d", progress=False, auto_adjust=True)
            if daily is None or daily.empty:
                return jsonify({"ok": True, "bars": []})
            rule = "W-MON" if interval == "1wk" else "M"
            df = daily.resample(rule).agg({
                "Open": "first",
                "High": "max",
                "Low": "min",
                "Close": "last",
                "Volume": "sum"
            }).dropna()

        else:  # 1d por defecto
            if date_from:
                df = yf.download(ticker, start=date_from, interval="1d", progress=False, auto_adjust=True)
            else:
                df = yf.download(ticker, period="max", interval="1d", progress=False, auto_adjust=True)

        if df is None or df.empty:
            return jsonify({"ok": True, "bars": []})

        bars = []
        intraday = (interval == "4h")

        for ts, r in df.iterrows():
            o = _to_float(r["Open"]); h = _to_float(r["High"])
            l = _to_float(r["Low"]);  c = _to_float(r["Close"])
            v = r.get("Volume", 0)
            try:
                v = int(v) if not pd.isna(v) else 0
            except Exception:
                v = int(float(v) if v else 0)

            if intraday:
                # epoch seconds
                if hasattr(ts, "tz_localize") and ts.tzinfo is None:
                    ts = ts.tz_localize("UTC")
                bars.append({
                    "time": int(ts.timestamp()),
                    "open": o, "high": h, "low": l, "close": c, "volume": v
                })
            else:
                bars.append({
                    "time": {"year": ts.year, "month": ts.month, "day": ts.day},
                    "open": o, "high": h, "low": l, "close": c, "volume": v
                })

        return jsonify({"ok": True, "bars": bars})

    except Exception as e:
        app.logger.exception(f"ohlc error {ticker}/{interval}: {e}")
        return jsonify({"ok": False, "error": str(e)}), 500