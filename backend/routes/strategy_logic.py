# backend/routes/strategy_logic.py
import json
import yfinance as yf
import pandas as pd
import numpy as np
from datetime import datetime

# ---------- Data helpers ----------
def load_ohlc(ticker: str, interval: str) -> pd.DataFrame:
    if interval == "4h":
        base = yf.download(ticker, period="60d", interval="60m", progress=False, auto_adjust=True)
        if base.empty: return base
        return base.resample("240min").agg({"Open":"first","High":"max","Low":"min","Close":"last","Volume":"sum"}).dropna()
    elif interval in ("1wk","1mo"):
        base = yf.download(ticker, period="max", interval="1d", progress=False, auto_adjust=True)
        if base.empty: return base
        rule = "W-MON" if interval=="1wk" else "M"
        return base.resample(rule).agg({"Open":"first","High":"max","Low":"min","Close":"last","Volume":"sum"}).dropna()
    else:
        return yf.download(ticker, period="max", interval="1d", progress=False, auto_adjust=True)

def SMA(s, n): return s.rolling(n, min_periods=n).mean()
def EMA(s, n): return s.ewm(span=n, adjust=False).mean()
def ATR(df, n=14):
    tr = pd.concat([
        (df["High"]-df["Low"]).abs(),
        (df["High"]-df["Close"].shift()).abs(),
        (df["Low"] -df["Close"].shift()).abs()
    ], axis=1).max(axis=1)
    return tr.rolling(n, min_periods=n).mean()

# ---------- Prefiltros (sentimiento / liquidez) ----------
def sentiment_ok() -> bool:
    """
    Stub simple. Amplía con tus fuentes reales (AAII, CNN Fear&Greed, VIX, breadth, etc.)
    Aquí: SPY por encima de SMA200 y VIX aproximado bajo (usando ^VIX si está disponible).
    """
    try:
        spy = yf.download("SPY", period="300d", interval="1d", progress=False, auto_adjust=True)
        if spy.empty: return True
        sma200 = SMA(spy["Close"], 200).iloc[-1]
        ok_trend = float(spy["Close"].iloc[-1]) >= float(sma200) if not np.isnan(sma200) else True

        vix = yf.download("^VIX", period="60d", interval="1d", progress=False)
        ok_vix = True
        if not vix.empty:
            ok_vix = float(vix["Close"].iloc[-1]) < 22.0
        return ok_trend and ok_vix
    except:
        return True

def liquidity_ok(ticker: str, df: pd.DataFrame) -> bool:
    """
    Liquidez simple: media del volumen en $ de las últimas 20 velas >= 20M$.
    Ajusta con market cap u otros inputs si quieres.
    """
    try:
        if df.empty: return False
        px = df["Close"].tail(20).mean()
        vol = df["Volume"].tail(20).mean()
        dollar_vol = float(px) * float(vol)
        return dollar_vol >= 2e7
    except:
        return True

# ---------- Evaluador de reglas ----------
def ensure_indicator(df: pd.DataFrame, token: str):
    token = token.upper()
    if token == "CLOSE": return "Close"
    if token.startswith("SMA("):
        n = int(token[token.find("(")+1:token.find(")")])
        col = f"SMA_{n}"
        if col not in df: df[col] = SMA(df["Close"], n)
        return col
    if token.startswith("EMA("):
        n = int(token[token.find("(")+1:token.find(")")])
        col = f"EMA_{n}"
        if col not in df: df[col] = EMA(df["Close"], n)
        return col
    if token == "EMA20":
        if "EMA_20" not in df: df["EMA_20"] = EMA(df["Close"], 20)
        return "EMA_20"
    raise ValueError(f"Indicador no soportado: {token}")

def check_condition(df, cond, i) -> bool:
    t = cond["type"]
    if t in ("greater","less_equal","crossover","crossunder"):
        left = ensure_indicator(df, cond["left"])
        right = ensure_indicator(df, cond["right"])
        if i == 0: return False
        if t == "greater":
            return df[left].iat[i] > df[right].iat[i]
        if t == "less_equal":
            return df[left].iat[i] <= df[right].iat[i]
        if t == "crossover":
            return (df[left].iat[i-1] <= df[right].iat[i-1]) and (df[left].iat[i] > df[right].iat[i])
        if t == "crossunder":
            return (df[left].iat[i-1] >= df[right].iat[i-1]) and (df[left].iat[i] < df[right].iat[i])
    if t == "vol_spike":
        mult = float(cond.get("mult", 2.0))
        n = int(cond.get("ma", 20))
        ma = f"VOL_MA_{n}"
        if ma not in df: df[ma] = SMA(df["Volume"], n)
        return df["Volume"].iat[i-1] >= mult * df[ma].iat[i-1]
    if t == "test_bar_low_vol":
        atr_n = int(cond.get("atr_n",14))
        test_range_mult = float(cond.get("range_mult", 0.6))
        test_vol_frac = float(cond.get("vol_frac", 0.6))
        if "ATR" not in df: df["ATR"] = ATR(df, atr_n)
        rng = float(df["High"].iat[i] - df["Low"].iat[i])
        is_short = rng <= test_range_mult * float(df["ATR"].iat[i])
        prev3 = df["Volume"].iloc[i-3:i].min()
        low_vol = df["Volume"].iat[i] < prev3 * test_vol_frac
        return is_short and low_vol
    return False

# ---------- Motor de backtest (long, con stop/targets/runner) ----------
def run_backtest_with_context(
    ticker, interval, category,
    sentiment_filter_json, liquidity_filter_json,
    entry_conditions_json, exit_conditions_json,
    stop_logic_json, targets_logic_json
):
    entry_conds = json.loads(entry_conditions_json or "[]")
    exit_conds  = json.loads(exit_conditions_json  or "[]")
    stop_logic  = json.loads(stop_logic_json  or "{}")
    targets     = json.loads(targets_logic_json or "{}")

    df = load_ohlc(ticker, interval)
    if df.empty:
        return {"trades": [], "markers": [], "equity": [], "stats": {}}

    # Prefiltros (si están activos; aquí usamos stubs sencillos)
    if not sentiment_ok():
        return {"trades": [], "markers": [], "equity": [], "stats": {"note":"sentiment_blocked"}}
    if not liquidity_ok(ticker, df):
        return {"trades": [], "markers": [], "equity": [], "stats": {"note":"liquidity_blocked"}}

    # Indicadores base
    if any("SMA(200)" in (c.get("left","")+c.get("right","")) for c in entry_conds+exit_conds):
        ensure_indicator(df, "SMA(200)")
    ensure_indicator(df, "EMA20")

    df.dropna(inplace=True)
    trades, markers, equity = [], [], []
    cash = 10000.0
    fee = 0.0000
    position = 0
    shares = 0.0
    entry_px = None
    stop = None
    be_moved = False
    t2_done = False
    t3_done = False

    # Targets config
    t1_r = float(targets.get("t1_r", 1.0))
    t2_r = float(targets.get("t2_r", 2.0))
    t3_r = float(targets.get("t3_r", 3.0))
    tp2_pct = float(targets.get("tp2_pct", 0.5))
    tp3_pct = float(targets.get("tp3_pct", 0.25))
    runner_mode = targets.get("runner","ema20")  # "ema20" | "none"

    # Stop config
    stype = stop_logic.get("type","atr")  # "atr" | "fixed"
    atr_mult = float(stop_logic.get("atr_mult", 0.5))
    fixed_pct = float(stop_logic.get("fixed_pct", 0.05))

    # ATR
    if "ATR" not in df: df["ATR"] = ATR(df, 14)

    for i, (ts, row) in enumerate(df.iterrows()):
        px = float(row["Close"]); high = float(row["High"]); low = float(row["Low"])

        # ---- gestionar posición abierta ----
        if position == 1:
            R = entry_px - stop if (entry_px is not None and stop is not None) else None

            # mover a BE si toca T1
            if not be_moved and R and high >= (entry_px + t1_r*R):
                stop = entry_px
                be_moved = True
                markers.append({"time": ts.isoformat(),"position":"belowBar","shape":"arrowUp","color":"#2e7d32","text":"BE"})

            # T2
            if not t2_done and R and high >= (entry_px + t2_r*R):
                take = shares * tp2_pct
                if take > 0:
                    cash += take * px * (1 - fee)
                    shares -= take
                    t2_done = True
                    trades.append({"time": ts.isoformat(),"side":"SELL","price":px,"size":take,"tag":"T2"})
                    markers.append({"time": ts.isoformat(),"position":"aboveBar","shape":"arrowDown","color":"#1565c0","text":"T2"})

            # T3
            if not t3_done and R and high >= (entry_px + t3_r*R):
                take = shares * tp3_pct
                if take > 0:
                    cash += take * px * (1 - fee)
                    shares -= take
                    t3_done = True
                    trades.append({"time": ts.isoformat(),"side":"SELL","price":px,"size":take,"tag":"T3"})
                    markers.append({"time": ts.isoformat(),"position":"aboveBar","shape":"arrowDown","color":"#6a1b9a","text":"T3"})

            # runner
            if runner_mode == "ema20" and shares > 0 and px < float(row["EMA_20"]):
                cash += shares * px * (1 - fee)
                trades.append({"time": ts.isoformat(),"side":"SELL","price":px,"size":shares,"tag":"Runner"})
                markers.append({"time": ts.isoformat(),"position":"aboveBar","shape":"arrowDown","color":"#c62828","text":"Runner"})
                shares = 0.0; position = 0; entry_px=None; stop=None; be_moved=t2_done=t3_done=False

            # stop (BE o inicial)
            if position == 1 and stop is not None and low <= stop:
                cash += shares * stop * (1 - fee)
                trades.append({"time": ts.isoformat(),"side":"SELL","price":stop,"size":shares,"tag":"STOP"})
                markers.append({"time": ts.isoformat(),"position":"aboveBar","shape":"arrowDown","color":"#c62828","text":"STOP"})
                shares = 0.0; position = 0; entry_px=None; stop=None; be_moved=t2_done=t3_done=False

        # ---- buscar entrada si no hay posición ----
        if position == 0 and i >= 3:
            ok = True
            for cond in json.loads(entry_conditions_json or "[]"):
                if not check_condition(df, cond, i):
                    ok = False; break
            if ok:
                # calcular stop inicial
                if stype == "atr":
                    stop_candidate = float(row["Low"]) - atr_mult * float(df["ATR"].iat[i])
                else:  # fixed %
                    stop_candidate = px * (1 - fixed_pct)
                if px <= stop_candidate: stop_candidate = px * 0.98

                # abrir
                size = cash / px
                cost = size * px * (1 + fee)
                if cost <= cash:
                    cash -= cost
                    shares = size
                    position = 1
                    entry_px = px
                    stop = stop_candidate
                    be_moved = t2_done = t3_done = False
                    trades.append({"time": ts.isoformat(),"side":"BUY","price":px,"size":size,"tag":"Entry"})
                    markers.append({"time": ts.isoformat(),"position":"belowBar","shape":"arrowUp","color":"#2e7d32","text":"BUY"})

        # equity curva
        equity.append({"time": ts.isoformat(), "equity": cash + shares * px})

        # salidas por condiciones técnicas globales (OR)
        if position == 1:
            exs = json.loads(exit_conditions_json or "[]")
            for cond in exs:
                if check_condition(df, cond, i):
                    cash += shares * px * (1 - fee)
                    trades.append({"time": ts.isoformat(),"side":"SELL","price":px,"size":shares,"tag":"ExitCond"})
                    markers.append({"time": ts.isoformat(),"position":"aboveBar","shape":"arrowDown","color":"#c62828","text":"EXIT"})
                    shares=0.0; position=0; entry_px=None; stop=None; be_moved=t2_done=t3_done=False
                    break

    # cierre final
    if position == 1 and len(df):
        px = float(df["Close"].iloc[-1])
        cash += shares * px * (1 - fee)
        trades.append({"time": df.index[-1].isoformat(),"side":"SELL","price":px,"size":shares,"tag":"EOD"})
        markers.append({"time": df.index[-1].isoformat(),"position":"aboveBar","shape":"arrowDown","color":"#c62828","text":"EOD"})
        equity[-1]["equity"] = cash
        position=0; shares=0.0

    start_equity = 10000.0
    end_equity = equity[-1]["equity"] if equity else start_equity
    ret = (end_equity / start_equity - 1.0) * 100.0

    # winrate por pares BUY->SELL
    wins=loss=0; epx=None
    for t in trades:
        if t["side"]=="BUY": epx = t["price"]
        elif t["side"]=="SELL" and epx is not None:
            if t["price"] > epx: wins += 1
            else: loss += 1
            epx=None

    stats = {
        "start_equity": start_equity,
        "end_equity": end_equity,
        "return_pct": ret,
        "num_trades": sum(1 for t in trades if t["side"]=="SELL"),
        "win_rate_pct": (wins / max(1,wins+loss)) * 100.0,
        # (simple stubs; puedes calcularlos bien con numpy si quieres)
        "sharpe": 0.0,
        "max_drawdown": 0.0
    }
    return {"trades":trades,"markers":markers,"equity":equity,"stats":stats}