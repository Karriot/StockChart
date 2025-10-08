// src/components/TickerPill.jsx
import { useState, useEffect } from "react";
import { Box, Avatar, Typography, IconButton, Menu, MenuItem } from "@mui/material";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import ShowChartIcon from "@mui/icons-material/ShowChart"; // NEW
import { useNavigate } from "react-router-dom";            // NEW
import api from "../api";

export default function TickerPill({ item, lists, currentListId, onMoved }) {
  const [anchor, setAnchor] = useState(null);
  const [q, setQ] = useState(null); // { price, change, change_pct, logo_url, time }
  const nav = useNavigate(); // NEW

  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await api.get(`/api/market/quotes2?tickers=${item.ticker}`);
        setQ(data[item.ticker]);
      } catch {}
    };
    load();
  }, [item.ticker]);

  const moveTo = async (targetId) => {
    await api.patch(`/api/watchlists/${currentListId}/items/${item.id}/move`, {
      target_watchlist_id: targetId,
    });
    setAnchor(null);
    onMoved?.();
  };

  const remove = async () => {
    await api.delete(`/api/watchlists/${currentListId}/items/${item.id}`);
    onMoved?.();
  };

  const up = (q?.change ?? 0) > 0;
  const down = (q?.change ?? 0) < 0;

  return (
    <Box sx={{
      px: 1, py: .5, border: "1px solid", borderColor: "divider", borderRadius: 1,
      display: "flex", alignItems: "center", gap: .75
    }}>
      <Avatar
        src={q?.logo_url || undefined}
        alt={item.ticker}
        sx={{ width: 24, height: 24, fontSize: 12 }}
      >
        {(item.ticker || "?")[0]}
      </Avatar>

      <Typography variant="body2" sx={{ fontWeight: 600 }}>{item.ticker}</Typography>

      {q?.price != null && (
        <>
          <Typography variant="body2">{q.price.toFixed(2)}</Typography>
          {q.change != null && (
            <Typography
              variant="body2"
              sx={{ color: up ? "success.main" : down ? "error.main" : "text.secondary" }}
            >
              {q.change > 0 ? "+" : ""}{q.change.toFixed(2)} ({q.change_pct?.toFixed(2) ?? "0.00"}%)
            </Typography>
          )}
        </>
      )}

      {/* NEW: botón para abrir el graficador */}
      <IconButton
        size="small"
        onClick={() => nav(`/chart?ticker=${item.ticker}&from=2024-01-01&interval=1d`)}
        title="Ver gráfico"
      >
        <ShowChartIcon fontSize="small" />
      </IconButton>

      <IconButton size="small" onClick={(e) => setAnchor(e.currentTarget)} title="Mover">
        <SwapHorizIcon fontSize="small" />
      </IconButton>
      <IconButton size="small" onClick={remove} title="Eliminar">
        <DeleteOutlineIcon fontSize="small" />
      </IconButton>

      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        {lists.filter(l => l.id !== currentListId).map(l => (
          <MenuItem key={l.id} onClick={() => moveTo(l.id)}>Mover a {l.name}</MenuItem>
        ))}
      </Menu>
    </Box>
  );
}