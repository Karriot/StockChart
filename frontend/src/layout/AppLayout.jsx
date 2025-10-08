import { useState } from "react";
import {
  AppBar, Toolbar, Typography, IconButton, Drawer, List,
  ListItemButton, ListItemIcon, ListItemText, Box,
  TextField, MenuItem, ToggleButtonGroup, ToggleButton, Select
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import DashboardIcon from "@mui/icons-material/Dashboard";
import ViewListIcon from "@mui/icons-material/ViewList";
import ShowChartIcon from "@mui/icons-material/ShowChart";
import CandlestickChartIcon from "@mui/icons-material/CandlestickChart";
import BarChartIcon from "@mui/icons-material/BarChart";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

// Controles del chart en el AppBar (usando URL params)
function ChartTopBarControls() {
  const [params, setParams] = useSearchParams();
  const set = (k, v) => { const p = new URLSearchParams(params); p.set(k, v); setParams(p, { replace:true }); };

  const ticker   = (params.get("ticker")   || "MSFT").toUpperCase();
  const interval =  params.get("interval") || "1d";
  const series   =  params.get("series")   || "bars";
  const ws       =  params.get("ws")       || "tradicional";

  const TF = ["4h","1d","1wk","1mo"];

  return (
    <Box sx={{ display:"flex", alignItems:"center", gap:1, ml: 2 }}>
      <TextField
        label="Ticker" size="small" sx={{ width: 140 }}
        value={ticker}
        onChange={(e)=> set("ticker", e.target.value.toUpperCase())}
        onBlur={()=> set("ticker", (params.get("ticker")||"").toUpperCase())}
      />
      <TextField select label="Intervalo" size="small" sx={{ width: 110 }}
        value={interval} onChange={(e)=> set("interval", e.target.value)}>
        {TF.map(tf => <MenuItem key={tf} value={tf}>{tf}</MenuItem>)}
      </TextField>
      <ToggleButtonGroup size="small" exclusive value={series}
        onChange={(_,v)=> v && set("series", v)}>
        <ToggleButton value="bars" title="Barras"><BarChartIcon fontSize="small" /></ToggleButton>
        <ToggleButton value="candles" title="Velas"><CandlestickChartIcon fontSize="small" /></ToggleButton>
      </ToggleButtonGroup>
      <Select size="small" value={ws} onChange={(e)=> set("ws", e.target.value)} sx={{ minWidth: 140 }}>
        <MenuItem value="tradicional">Tradicional</MenuItem>
        <MenuItem value="grises">Grises</MenuItem>
        <MenuItem value="negro">Negro</MenuItem>
      </Select>
    </Box>
  );
}

export default function AppLayout({ children }) {
  const [open, setOpen] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();
  const isChart = location.pathname.startsWith("/chart");

  return (
    <Box sx={{ display:"flex" }}>
      <AppBar position="fixed" elevation={0}>
        <Toolbar sx={{ gap: 1 }}>
          <IconButton color="inherit" edge="start" sx={{ mr: 1 }} onClick={() => setOpen(o=>!o)}>
            <MenuIcon />
          </IconButton>
          <Typography variant="h6">AMS Trader</Typography>
          {isChart && <ChartTopBarControls />}
        </Toolbar>
      </AppBar>

      <Drawer variant="persistent" open={open}
        sx={{ "& .MuiDrawer-paper": { width: 240, boxSizing: "border-box", top: 64 } }}>
        <List>
          <ListItemButton onClick={() => navigate("/")}>
            <ListItemIcon><DashboardIcon /></ListItemIcon>
            <ListItemText primary="Dashboard" />
          </ListItemButton>
          <ListItemButton onClick={() => navigate("/watchlists")}>
            <ListItemIcon><ViewListIcon /></ListItemIcon>
            <ListItemText primary="Watchlists" />
          </ListItemButton>
          <ListItemButton onClick={() => navigate("/chart")}>
            <ListItemIcon><ShowChartIcon /></ListItemIcon>
            <ListItemText primary="Chart" />
          </ListItemButton>
        </List>
      </Drawer>

      <Box component="main" sx={{ flexGrow:1, p:2, mt:8, ml: open ? 30 : 0, transition:"margin .2s" }}>
        {children}
      </Box>
    </Box>
  );
}