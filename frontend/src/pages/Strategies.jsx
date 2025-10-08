import { useState } from "react";
import { Box, Stack, TextField, MenuItem, Button, Typography, Alert } from "@mui/material";
import { useNavigate } from "react-router-dom";
import api from "../api";

const DEFAULT_JSON = `{
  "side": "long",
  "entries": [
    { "type": "crossover", "left": "SMA(20)", "right": "SMA(50)" }
  ],
  "exits": [
    { "type": "crossunder", "left": "SMA(20)", "right": "SMA(50)" },
    { "type": "stop", "percent": -0.05 },
    { "type": "take", "percent":  0.10 },
    { "type": "time", "bars": 30 }
  ],
  "initial_cash": 10000,
  "fee_bps": 10
}`;

export default function Strategies() {
  const [ticker, setTicker] = useState("MSFT");
  const [interval, setInterval] = useState("1d");
  const [json, setJson] = useState(DEFAULT_JSON);
  const [error, setError] = useState("");
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const run = async () => {
    setError("");
    setStats(null);
    let cfg;
    try {
      cfg = JSON.parse(json);
    } catch (e) {
      setError("JSON inválido: " + e.message);
      return;
    }
    setLoading(true);
    try {
      const payload = {
        ticker: ticker.toUpperCase(),
        interval,
        side: cfg.side || "long",
        entries: cfg.entries || [],
        exits: cfg.exits || [],
        initial_cash: cfg.initial_cash ?? 10000,
        fee_bps: cfg.fee_bps ?? 10,
      };
      const { data } = await api.post("/api/strategy/run", payload);
      if (data?.ok) {
        setStats(data.result?.stats || null);
        // Guarda marcadores temporalmente para el Chart (opcional)
        try { localStorage.setItem("lastStrategyMarkers", JSON.stringify(data.result?.markers || [])); } catch {}
      } else {
        setError(data?.error || "Error en backtest");
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const openChart = () => {
    navigate(`/chart?ticker=${encodeURIComponent(ticker.toUpperCase())}&interval=${encodeURIComponent(interval)}`);
  };

  return (
    <Box sx={{ display: "grid", gap: 2, maxWidth: 980 }}>
      <Typography variant="h6">Editor de Estrategias</Typography>

      <Stack direction="row" spacing={2}>
        <TextField
          label="Ticker"
          value={ticker}
          onChange={(e)=>setTicker(e.target.value.toUpperCase())}
          size="small"
        />
        <TextField
          select
          label="Timeframe"
          value={interval}
          onChange={(e)=>setInterval(e.target.value)}
          size="small"
        >
          <MenuItem value="4h">4h</MenuItem>
          <MenuItem value="1d">Día</MenuItem>
          <MenuItem value="1wk">Semana</MenuItem>
          <MenuItem value="1mo">Mes</MenuItem>
        </TextField>
        <Button variant="outlined" onClick={openChart}>Abrir gráfico</Button>
      </Stack>

      <TextField
        label="Estrategia (JSON)"
        value={json}
        onChange={(e)=>setJson(e.target.value)}
        multiline minRows={12}
        inputProps={{ spellCheck:false, style:{ fontFamily:"ui-monospace, SFMono-Regular, Menlo, monospace", fontSize:13 } }}
      />

      <Stack direction="row" spacing={2}>
        <Button variant="contained" onClick={run} disabled={loading}>
          {loading ? "Calculando…" : "Validar & Backtest"}
        </Button>
        <Button variant="text" onClick={()=>setJson(DEFAULT_JSON)}>Reset JSON</Button>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}

      {stats && (
        <Box sx={{ p:2, border:"1px solid", borderColor:"divider", borderRadius:1 }}>
          <Typography variant="subtitle1" sx={{ mb:1 }}>Resultados</Typography>
          <div><b>Capital inicial:</b> {stats.start_equity.toFixed(2)}</div>
          <div><b>Capital final:</b> {stats.end_equity.toFixed(2)}</div>
          <div><b>Retorno:</b> {stats.return_pct.toFixed(2)}%</div>
          <div><b>Trades:</b> {stats.num_trades}</div>
          <div><b>Win rate:</b> {stats.win_rate_pct.toFixed(1)}%</div>
          <Typography variant="caption" sx={{ color:"text.secondary", display:"block", mt:1 }}>
            Tip: se guardaron los marcadores en localStorage para que puedas abrir el gráfico y verlas.
          </Typography>
        </Box>
      )}
    </Box>
  );
}