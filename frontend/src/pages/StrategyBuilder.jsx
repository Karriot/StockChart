// src/pages/StrategyBuilder.jsx
import { useState } from "react";
import { Box, Stack, TextField, MenuItem, Button, Typography, Alert } from "@mui/material";
import api from "../api";

const DEFAULT_ENTRY = [
  { "type": "less_equal", "left": "Close",   "right": "SMA(200)" },
  { "type": "greater",    "left": "SMA(10)", "right": "SMA(20)" },
  { "type": "vol_spike",  "mult": 2.0, "ma": 20 },
  { "type": "test_bar_low_vol", "atr_n": 14, "range_mult": 0.6, "vol_frac": 0.6 }
];

const DEFAULT_EXIT = [
  { "type": "crossunder", "left": "Close", "right": "EMA(20)" }
];

const DEFAULT_STOP = { "type": "atr", "atr_mult": 0.5 };
const DEFAULT_TARGETS = { "t1_r": 1, "t2_r": 2, "t3_r": 3, "tp2_pct": 0.5, "tp3_pct": 0.25, "runner": "ema20" };

export default function StrategyBuilder() {
  const [name, setName] = useState("Parada + Test (Long)");
  const [description, setDescription] = useState("Precio ≤ SMA200, SMA10>SMA20, vol spike, test bar bajo volumen. T1/BE, T2, T3 y runner EMA20.");
  const [category, setCategory] = useState("swing");
  const [timeframe, setTimeframe] = useState("1d");
  const [sentiment, setSentiment] = useState(`{"sp500_above_sma200": true, "vix_max": 22}`);
  const [liquidity, setLiquidity] = useState(`{"avg_dollar_vol_min": 20000000}`);
  const [entry, setEntry] = useState(JSON.stringify(DEFAULT_ENTRY, null, 2));
  const [exit, setExit] = useState(JSON.stringify(DEFAULT_EXIT, null, 2));
  const [stop, setStop] = useState(JSON.stringify(DEFAULT_STOP, null, 2));
  const [targets, setTargets] = useState(JSON.stringify(DEFAULT_TARGETS, null, 2));
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  const save = async () => {
    setError(""); setOk("");
    try {
      const payload = {
        name, description, category, timeframe,
        sentiment_filter: JSON.parse(sentiment),
        liquidity_filter: JSON.parse(liquidity),
        entry_conditions: JSON.parse(entry),
        exit_conditions: JSON.parse(exit),
        stop_logic: JSON.parse(stop),
        targets_logic: JSON.parse(targets),
      };
      const { data } = await api.post("/api/strategies", payload);
      if (data?.ok) setOk(`Estrategia guardada (id ${data.id})`);
      else setError("Error al guardar");
    } catch(e) {
      setError(String(e.message || e));
    }
  };

  return (
    <Box sx={{ maxWidth: 1000, mx: "auto", display: "grid", gap: 2 }}>
      <Typography variant="h5">Crear Estrategia</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {ok && <Alert severity="success">{ok}</Alert>}

      <TextField label="Nombre" value={name} onChange={(e)=>setName(e.target.value)} />
      <TextField label="Descripción" value={description} onChange={(e)=>setDescription(e.target.value)} multiline minRows={2} />

      <Stack direction="row" spacing={2}>
        <TextField select label="Categoría" value={category} onChange={e=>setCategory(e.target.value)} sx={{ minWidth: 200 }}>
          <MenuItem value="largo_plazo">Largo Plazo</MenuItem>
          <MenuItem value="swing">Swing</MenuItem>
          <MenuItem value="scalping">Scalping</MenuItem>
        </TextField>
        <TextField select label="Timeframe" value={timeframe} onChange={e=>setTimeframe(e.target.value)} sx={{ minWidth: 200 }}>
          <MenuItem value="4h">4h</MenuItem>
          <MenuItem value="1d">Día</MenuItem>
          <MenuItem value="1wk">Semana</MenuItem>
          <MenuItem value="1mo">Mes</MenuItem>
        </TextField>
      </Stack>

      <TextField label="Prefiltro Sentimiento (JSON)" value={sentiment} onChange={e=>setSentiment(e.target.value)} multiline minRows={3}
        inputProps={{ spellCheck:false, style:{ fontFamily:"ui-monospace,monospace" }}} />
      <TextField label="Prefiltro Liquidez (JSON)" value={liquidity} onChange={e=>setLiquidity(e.target.value)} multiline minRows={3}
        inputProps={{ spellCheck:false, style:{ fontFamily:"ui-monospace,monospace" }}} />

      <TextField label="Condiciones de ENTRADA (JSON)" value={entry} onChange={e=>setEntry(e.target.value)} multiline minRows={6}
        inputProps={{ spellCheck:false, style:{ fontFamily:"ui-monospace,monospace" }}} />
      <TextField label="Condiciones de SALIDA (JSON)" value={exit} onChange={e=>setExit(e.target.value)} multiline minRows={4}
        inputProps={{ spellCheck:false, style:{ fontFamily:"ui-monospace,monospace" }}} />

      <Stack direction="row" spacing={2}>
        <TextField label="Stop (JSON)" value={stop} onChange={e=>setStop(e.target.value)} multiline minRows={3} fullWidth
          inputProps={{ spellCheck:false, style:{ fontFamily:"ui-monospace,monospace" }}} />
        <TextField label="Targets (JSON)" value={targets} onChange={e=>setTargets(e.target.value)} multiline minRows={3} fullWidth
          inputProps={{ spellCheck:false, style:{ fontFamily:"ui-monospace,monospace" }}} />
      </Stack>

      <Button variant="contained" onClick={save}>Guardar</Button>
    </Box>
  );
}