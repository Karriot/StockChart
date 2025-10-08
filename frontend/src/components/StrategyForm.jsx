import { useState } from "react";
import { Box, Stack, TextField, MenuItem, Button, Typography, FormControlLabel, Switch } from "@mui/material";
import api from "../api";

export default function StrategyForm({ ticker, interval, onResult }) {
  // Entrada: SMA crossover
  const [fast, setFast] = useState(20);
  const [slow, setSlow] = useState(50);

  // Salidas
  const [useCrossExit, setUseCrossExit] = useState(true);
  const [stopPct, setStopPct] = useState(5);   // 5% stop
  const [takePct, setTakePct] = useState(10);  // 10% take
  const [timeBars, setTimeBars] = useState(30);

  // Capital/costes
  const [initialCash, setInitialCash] = useState(10000);
  const [feeBps, setFeeBps] = useState(10);

  const [loading, setLoading] = useState(false);

  const run = async () => {
    setLoading(true);
    try {
      const entries = [
        { type: "crossover", left: `SMA(${fast})`, right: `SMA(${slow})` }
      ];

      const exits = [];
      if (useCrossExit) exits.push({ type: "crossunder", left: `SMA(${fast})`, right: `SMA(${slow})` });
      if (stopPct > 0)  exits.push({ type: "stop", percent: -Math.abs(stopPct)/100 });
      if (takePct > 0)  exits.push({ type: "take", percent:  Math.abs(takePct)/100 });
      if (timeBars > 0) exits.push({ type: "time", bars: parseInt(timeBars) });

      const payload = {
        ticker, interval,
        side: "long",
        entries, exits,
        initial_cash: initialCash,
        fee_bps: feeBps
      };

      const { data } = await api.post("/api/strategy/run", payload);
      if (data?.ok) onResult?.(data.result);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ display:"grid", gap: 1 }}>
      <Typography variant="subtitle2">Estrategia</Typography>

      <Stack direction="row" spacing={1}>
        <TextField label="SMA rápida" size="small" type="number" value={fast} onChange={e=>setFast(+e.target.value)} />
        <TextField label="SMA lenta"  size="small" type="number" value={slow} onChange={e=>setSlow(+e.target.value)} />
      </Stack>

      <Typography variant="subtitle2" sx={{ mt: 1 }}>Salidas</Typography>
      <FormControlLabel control={<Switch checked={useCrossExit} onChange={(_,v)=>setUseCrossExit(v)} />} label="Cruce inverso (salida)" />

      <Stack direction="row" spacing={1}>
        <TextField label="Stop (%)" size="small" type="number" value={stopPct} onChange={e=>setStopPct(+e.target.value)} />
        <TextField label="Take (%)" size="small" type="number" value={takePct} onChange={e=>setTakePct(+e.target.value)} />
        <TextField label="Tiempo (barras)" size="small" type="number" value={timeBars} onChange={e=>setTimeBars(+e.target.value)} />
      </Stack>

      <Typography variant="subtitle2" sx={{ mt: 1 }}>Capital</Typography>
      <Stack direction="row" spacing={1}>
        <TextField label="Capital inicial" size="small" type="number" value={initialCash} onChange={e=>setInitialCash(+e.target.value)} />
        <TextField label="Fee (bps)" size="small" type="number" value={feeBps} onChange={e=>setFeeBps(+e.target.value)} />
      </Stack>

      <Button variant="contained" onClick={run} disabled={loading}>
        {loading ? "Calculando…" : "Aplicar al gráfico"}
      </Button>
    </Box>
  );
}