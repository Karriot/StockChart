// src/pages/Backtesting.jsx
import { useEffect, useState } from "react";
import { Box, Stack, TextField, MenuItem, Button, Typography, Alert } from "@mui/material";
import api from "../api";
import { useNavigate } from "react-router-dom";

export default function Backtesting() {
  const [strategies, setStrategies] = useState([]);
  const [strategyId, setStrategyId] = useState("");
  const [ticker, setTicker] = useState("MSFT");
  const [interval, setInterval] = useState("1d");
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const navigate = useNavigate();

  const load = async () => {
    const { data } = await api.get("/api/strategies");
    setStrategies(data?.items || []);
    if ((data?.items || []).length && !strategyId) setStrategyId(data.items[0].id);
  };
  useEffect(()=>{ load(); }, []);

  const run = async () => {
    setError(""); setOk(""); setStats(null);
    if (!strategyId) { setError("Selecciona una estrategia"); return; }
    const { data } = await api.post("/api/backtest", {
      strategy_id: strategyId,
      ticker: ticker.toUpperCase(),
      interval
    });
    if (!data?.ok) { setError(data?.error || "Error backtest"); return; }
    setStats(data.result?.stats || null);

    // Guarda markers en localStorage para el Chart
    try { localStorage.setItem("lastStrategyMarkers", JSON.stringify(data.result?.markers || [])); } catch {}
    setOk("Backtest OK. Abre el gráfico para ver las señales.");
  };

  const openChart = () => {
    navigate(`/chart?ticker=${encodeURIComponent(ticker.toUpperCase())}&interval=${encodeURIComponent(interval)}`);
  };

  const saveResult = async () => {
    if (!stats) return;
    const { data } = await api.post("/api/strategy/results", {
      strategy_id: strategyId,
      ticker: ticker.toUpperCase(),
      interval,
      stats
    });
    if (data?.ok) setOk(`Resultado guardado (id ${data.id})`);
  };

  return (
    <Box sx={{ maxWidth: 1000, mx: "auto", display: "grid", gap: 2 }}>
      <Typography variant="h5">Backtesting</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {ok && <Alert severity="success">{ok}</Alert>}

      <Stack direction="row" spacing={2}>
        <TextField select label="Estrategia" value={strategyId} onChange={e=>setStrategyId(e.target.value)} sx={{ minWidth: 380 }}>
          {strategies.map(s => <MenuItem key={s.id} value={s.id}>{s.name} — [{s.category}] ({s.timeframe})</MenuItem>)}
        </TextField>

        <TextField label="Ticker" value={ticker} onChange={e=>setTicker(e.target.value.toUpperCase())} />
        <TextField select label="Timeframe" value={interval} onChange={e=>setInterval(e.target.value)} sx={{ minWidth: 140 }}>
          <MenuItem value="4h">4h</MenuItem>
          <MenuItem value="1d">1d</MenuItem>
          <MenuItem value="1wk">1wk</MenuItem>
          <MenuItem value="1mo">1mo</MenuItem>
        </TextField>
      </Stack>

      <Stack direction="row" spacing={2}>
        <Button variant="contained" onClick={run}>Ejecutar backtest</Button>
        <Button variant="outlined" onClick={openChart}>Abrir gráfico</Button>
        <Button variant="text" disabled={!stats} onClick={saveResult}>Guardar resultado</Button>
      </Stack>

      {stats && (
        <Box sx={{ p:2, border:"1px solid", borderColor:"divider", borderRadius:1 }}>
          <Typography variant="subtitle1">Resultados</Typography>
          <div><b>Retorno:</b> {stats.return_pct?.toFixed(2)}%</div>
          <div><b>Trades:</b> {stats.num_trades}</div>
          <div><b>Win rate:</b> {stats.win_rate_pct?.toFixed(1)}%</div>
          <div><b>Sharpe:</b> {stats.sharpe?.toFixed(2)}</div>
          <div><b>Max Drawdown:</b> {stats.max_drawdown?.toFixed(2)}%</div>
        </Box>
      )}
    </Box>
  );
}