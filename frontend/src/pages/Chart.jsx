import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api";
import PriceChart from "../components/PriceChart.jsx";
import VolumeChart from "../components/VolumeChart.jsx";
import { Box, Drawer, FormControlLabel, Switch, Divider, IconButton } from "@mui/material";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";

const INTRADAY = new Set(["4h"]);

function toBusinessDayFromAny(t) {
  const s = String(t);
  const d = s.includes("T") ? s.split("T")[0] : s.includes(" ") ? s.split(" ")[0] : s;
  const [y, m, dd] = d.split("-").map(Number);
  return { year: y, month: m, day: dd };
}
function toEpochSecondsFromAny(t) {
  if (typeof t === "number") return Math.floor(t);
  const n = Number(t);
  if (Number.isFinite(n) && n > 1000000000) return Math.floor(n);
  const ms = Date.parse(String(t));
  if (Number.isFinite(ms)) return Math.floor(ms / 1000);
  const bd = toBusinessDayFromAny(t);
  const ms2 = Date.parse(`${bd.year}-${String(bd.month).padStart(2,"0")}-${String(bd.day).padStart(2,"0")}T00:00:00`);
  return Math.floor(ms2 / 1000);
}

const WORKSPACES = {
  tradicional:{ upColor:"#26a69a", downColor:"#ef5350", volUp:"#26a69a", volDown:"#ef5350" },
  grises:{ upColor:"#7A7A7A", downColor:"#BDBDBD", volUp:"#9E9E9E", volDown:"#E0E0E0" },
  negro:{ upColor:"#80CBC4", downColor:"#FF8A80", volUp:"#90CAF9", volDown:"#F48FB1" },
};

export default function ChartPage() {
  const [params] = useSearchParams();
  const ticker     = (params.get("ticker")   || "MSFT").toUpperCase();
  const interval   =  params.get("interval") || "1d";
  const seriesType =  params.get("series")   || "bars";
  const workspace  =  params.get("ws")       || "tradicional";
  const colors = WORKSPACES[workspace] || WORKSPACES.tradicional;

  const [ohlc, setOhlc] = useState([]);
  const [volumeVisible, setVolumeVisible] = useState(true);
  const [volumeRatio, setVolumeRatio] = useState(0.22);
  const [openTools, setOpenTools] = useState(true);
  const toolWidth = 320;

  const [showSMA, setShowSMA] = useState({ s10:true, s20:true, s40:true, s50:true, s200:true });

  // solo el precio emite rango; volumen escucha
  const [syncRange, setSyncRange] = useState(null);
  const onRangeFromPrice = (r) => setSyncRange(r || null);

  // forzar scroll al final cuando cambia dataset
  const [scrollKey, setScrollKey] = useState(0);

  const query = useMemo(() => ({ ticker: ticker.trim(), interval }), [ticker, interval]);
  const load = async () => {
    const { data } = await api.get("/api/market/ohlc", { params: query });
    const isIntra = INTRADAY.has(interval);
    const mapped = data.candles.map(c => ({
      time: isIntra ? toEpochSecondsFromAny(c.time) : toBusinessDayFromAny(c.time),
      open:+c.open, high:+c.high, low:+c.low, close:+c.close, volume:+c.volume || 0,
    }));
    setOhlc(mapped);
    setSyncRange(null);
    setScrollKey(k => k + 1);
  };
  useEffect(() => { load(); }, [ticker, interval]); // eslint-disable-line react-hooks/exhaustive-deps

  const sma = (p) => {
    const out = []; let sum=0, q=[];
    for (const d of ohlc) { const v=+d.close; sum+=v; q.push(v); if(q.length>p) sum-=q.shift();
      if(q.length===p) out.push({ time:d.time, value:+(sum/p).toFixed(4) });
    }
    return out;
  };
  const sma10  = useMemo(()=>sma(10),  [ohlc]);
  const sma20  = useMemo(()=>sma(20),  [ohlc]);
  const sma40  = useMemo(()=>sma(40),  [ohlc]);
  const sma50  = useMemo(()=>sma(50),  [ohlc]);
  const sma200 = useMemo(()=>sma(200), [ohlc]);

  const gridRows = volumeVisible ? `${Math.round((1 - volumeRatio)*100)}% ${Math.round(volumeRatio*100)}%` : `100% 0%`;

  return (
    <Box
      sx={{
        position: "relative",
        height: "calc(100vh - 64px)",
        width: "100%",
        display: "flex",
        flexDirection: "column",
        minHeight: 0,
        // permite gestos del trackpad / táctiles
        touchAction: "none",
      }}
    >
      {/* toggle del panel derecho */}
      <IconButton
        size="small"
        onClick={() => setOpenTools(v => !v)}
        sx={{
          position: "absolute",
          top: 8,
          right: openTools ? toolWidth + 24 : 8,
          zIndex: (t) => t.zIndex.drawer + 2,
          bgcolor: "background.paper",
          boxShadow: 2,
          "&:hover": { bgcolor: "background.paper" },
        }}
        title={openTools ? "Ocultar herramientas" : "Mostrar herramientas"}
      >
        {openTools ? <ChevronRightIcon/> : <ChevronLeftIcon/>}
      </IconButton>

      <Drawer anchor="right" variant="persistent" open={openTools}
        sx={{ "& .MuiDrawer-paper": { width: toolWidth, p: 2 } }}>
        <FormControlLabel control={<Switch checked={volumeVisible} onChange={(_,v)=>setVolumeVisible(v)} />} label="Volumen visible" />
        <Divider sx={{ my: 1 }} />
        <Box sx={{ fontSize:12, color:"text.secondary", mb:.5 }}>Altura volumen</Box>
        <input type="range" min="10" max="40" step="1"
          value={Math.round(volumeRatio*100)} onChange={(e)=>setVolumeRatio(+e.target.value/100)} style={{ width:"100%" }} />
        <Divider sx={{ my: 1 }} />
        <Box sx={{ fontSize:12, color:"text.secondary", mb:.5 }}>Medias móviles</Box>
        {[
          ["s10","SMA 10"],["s20","SMA 20"],["s40","SMA 40"],["s50","SMA 50"],["s200","SMA 200"],
        ].map(([k,label])=>(
          <FormControlLabel key={k}
            control={<Switch checked={showSMA[k]} onChange={(_,v)=>setShowSMA(s=>({...s,[k]:v}))} />}
            label={label}
          />
        ))}
      </Drawer>

      {/* paneles en grid */}
      <Box
        sx={{
          mr: openTools ? `${toolWidth + 16}px` : 0,
          height: "100%",
          transition: "margin .2s",
          display: "grid",
          gridTemplateRows: gridRows,
          rowGap: 8,
          minHeight: 0,
        }}
      >
        <Box sx={{ height: "100%", minHeight: 0 }}>
          <PriceChart
            ohlc={ohlc}
            seriesType={seriesType}
            upColor={colors.upColor}
            downColor={colors.downColor}
            sma10={sma10} sma20={sma20} sma40={sma40} sma50={sma50} sma200={sma200}
            showSMA={showSMA}
            onRange={onRangeFromPrice}   // ← solo precio emite
            syncRange={syncRange}
            rightOffset={18}
            barSpacing={8}
            showTimeAxis={false}         // ← eje de tiempo SOLO abajo (volumen)
            scrollToLatestKey={scrollKey}
          />
        </Box>

        <Box sx={{ height: "100%", minHeight: 0, display: volumeVisible ? "block" : "none" }}>
          <VolumeChart
            ohlc={ohlc}
            volUp={colors.volUp}
            volDown={colors.volDown}
            // NO onRange aquí → no emite, solo escucha
            syncRange={syncRange}
            visible={volumeVisible}
            scrollToLatestKey={scrollKey}
          />
        </Box>
      </Box>
    </Box>
  );
}