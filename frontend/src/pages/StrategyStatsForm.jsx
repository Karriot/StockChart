import { useEffect, useState } from "react";
import { Box, Stack, TextField, Button, Typography, Alert } from "@mui/material";
import api from "../api";

/**
 * props:
 *  - context: { ticker, interval, side, entries, exits, initial_cash, fee_bps }
 *  - stats:   { start_equity, end_equity, return_pct, num_trades, win_rate_pct }
 *  - onSaved?: (id) => void
 */
export default function StrategyStatsForm({ context, stats, onSaved }) {
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [tags, setTags] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState(null);

  useEffect(() => {
    // Nombre sugerido: TICKER-interval-fast/slow-return%
    try {
      const fast = (context?.entries?.[0]?.left || "").match(/SMA\((\d+)\)/)?.[1];
      const slow = (context?.entries?.[0]?.right || "").match(/SMA\((\d+)\)/)?.[1];
      const ret  = stats?.return_pct != null ? `${stats.return_pct.toFixed(1)}%` : "";
      const base = `${(context?.ticker||"").toUpperCase()}-${context?.interval||""}`;
      const sug  = fast && slow ? `${base}-SMA${fast}/${slow}-${ret}` : `${base}-${ret}`;
      setName(sug);
      setTags(`${context?.ticker?.toUpperCase()},${context?.interval},sma,crossover`.replaceAll(",,",","));
    } catch {}
  }, [context, stats]);

  const save = async () => {
    setError("");
    if (!name?.trim()) { setError("Pon un nombre para identificar este resultado."); return; }
    if (!context || !stats) { setError("Falta contexto o estadísticas."); return; }

    setSaving(true);
    try {
      const payload = {
        name,
        notes,
        tags,

        ticker: context.ticker?.toUpperCase(),
        interval: context.interval,
        side: context.side || "long",
        entries: context.entries || [],
        exits: context.exits || [],
        initial_cash: context.initial_cash ?? 10000,
        fee_bps: context.fee_bps ?? 10,

        stats: {
          start_equity: stats.start_equity,
          end_equity: stats.end_equity,
          return_pct: stats.return_pct,
          num_trades: stats.num_trades,
          win_rate_pct: stats.win_rate_pct,
        }
      };
      const { data } = await api.post("/api/strategy/results", payload);
      if (data?.ok) {
        setSavedId(data.id);
        onSaved?.(data.id);
      } else {
        setError(data?.error || "No se pudo guardar");
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box sx={{ display:"grid", gap: 1 }}>
      <Typography variant="subtitle2">Registrar estadísticas</Typography>
      {error && <Alert severity="error">{error}</Alert>}

      <TextField label="Nombre" size="small" value={name} onChange={e=>setName(e.target.value)} />
      <TextField label="Etiquetas (coma separadas)" size="small" value={tags} onChange={e=>setTags(e.target.value)} />
      <TextField
        label="Notas"
        size="small"
        value={notes}
        onChange={e=>setNotes(e.target.value)}
        multiline minRows={2}
      />

      <Stack direction="row" spacing={2} sx={{ mt: .5 }}>
        <TextField label="Retorno (%)" size="small" value={stats?.return_pct?.toFixed(2) ?? ""} InputProps={{ readOnly:true }} />
        <TextField label="Trades" size="small" value={stats?.num_trades ?? ""} InputProps={{ readOnly:true }} />
        <TextField label="Win rate (%)" size="small" value={stats?.win_rate_pct?.toFixed(1) ?? ""} InputProps={{ readOnly:true }} />
      </Stack>

      <Button variant="contained" onClick={save} disabled={saving || !stats}>
        {saving ? "Guardando…" : "Guardar resultado"}
      </Button>

      {savedId && (
        <Typography variant="caption" sx={{ color:"success.main" }}>
          Guardado ✓ (id: {savedId})
        </Typography>
      )}
    </Box>
  );
}