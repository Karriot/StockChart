import { useEffect, useState } from "react";
import { Box, IconButton, Typography, Table, TableHead, TableRow, TableCell, TableBody, Tooltip } from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import api from "../api";

export default function StrategyResults() {
  const [items, setItems] = useState([]);

  const load = async () => {
    const { data } = await api.get("/api/strategy/results");
    setItems(data?.items || []);
  };
  useEffect(() => { load(); }, []);

  const remove = async (id) => {
    await api.delete(`/api/strategy/results/${id}`);
    load();
  };

  return (
    <Box sx={{ maxWidth: 1100 }}>
      <Typography variant="h6" sx={{ mb: 2 }}>Resultados guardados</Typography>

      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Fecha</TableCell>
            <TableCell>Nombre</TableCell>
            <TableCell>Ticker</TableCell>
            <TableCell>Intervalo</TableCell>
            <TableCell align="right">Retorno %</TableCell>
            <TableCell align="right">Trades</TableCell>
            <TableCell align="right">Win %</TableCell>
            <TableCell />
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map(r => (
            <TableRow key={r.id} hover>
              <TableCell>{new Date(r.created_at).toLocaleString()}</TableCell>
              <TableCell>{r.name}</TableCell>
              <TableCell>{r.ticker}</TableCell>
              <TableCell>{r.interval}</TableCell>
              <TableCell align="right">{r.return_pct?.toFixed(2)}</TableCell>
              <TableCell align="right">{r.num_trades}</TableCell>
              <TableCell align="right">{r.win_rate_pct?.toFixed(1)}</TableCell>
              <TableCell align="right">
                <Tooltip title="Eliminar">
                  <IconButton size="small" onClick={()=>remove(r.id)}>
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}