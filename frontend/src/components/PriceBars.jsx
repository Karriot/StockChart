// src/components/PriceBars.jsx
import { useEffect, useRef } from "react";
import * as L from "lightweight-charts";

/**
 * Props:
 * - ohlc: [{ time, open, high, low, close, volume }]
 * - seriesType: "bars" | "candles"
 * - upColor, downColor, volUp, volDown
 * - volumeVisible: boolean
 * - volumeTop: number (0.80–0.95) ⇒ más alto = volumen más pequeño
 * - sma10, sma20, sma40, sma50, sma200: [{ time, value }]
 * - showSMA: { s10, s20, s40, s50, s200 }
 */
export default function PriceBars({
  ohlc = [],
  seriesType = "bars",
  upColor = "#26a69a",
  downColor = "#ef5350",
  volUp = "#26a69a",
  volDown = "#ef5350",
  volumeVisible = true,
  volumeTop = 0.86,
  sma10 = [], sma20 = [], sma40 = [], sma50 = [], sma200 = [],
  showSMA = { s10:true, s20:true, s40:true, s50:true, s200:true },
}) {
  const wrapRef = useRef(null);
  const chartRef = useRef(null);
  const barSeriesRef = useRef(null);
  const candleSeriesRef = useRef(null);
  const volSeriesRef = useRef(null);
  const s10Ref = useRef(null);
  const s20Ref = useRef(null);
  const s40Ref = useRef(null);
  const s50Ref = useRef(null);
  const s200Ref = useRef(null);

  // Márgenes de precio constantes para reservar hueco al volumen (y que no se mueva)
  const PRICE_MARGINS = { top: 0.05, bottom: 0.24 };

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const chart = L.createChart(el, {
      width: rect.width || 900,
      height: rect.height || 600,
      layout: { background: { color: "#fff" }, textColor: "#444" },
      grid: { vertLines: { color: "#eee" }, horzLines: { color: "#eee" } },
      // ← Aseguramos que el eje de tiempo SIEMPRE se pinte
      timeScale: {
        borderColor: "#ccc",
        timeVisible: true,
        secondsVisible: false,
        visible: true,
        fixLeftEdge: false,
        fixRightEdge: false,
      },
      crosshair: { mode: 1 },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
    });

    // Series de precio (creamos ambas y conmutamos visibilidad)
    const barSeries = chart.addBarSeries({
      upColor, downColor, openVisible: true, thinBars: false,
    });
    barSeries.priceScale().applyOptions({ scaleMargins: PRICE_MARGINS });

    const candleSeries = chart.addCandlestickSeries({
      upColor, borderUpColor: upColor, wickUpColor: upColor,
      downColor, borderDownColor: downColor, wickDownColor: downColor,
    });
    candleSeries.priceScale().applyOptions({ scaleMargins: PRICE_MARGINS });

    // Volumen (pane inferior dentro del mismo chart de forma estable)
    const vol = chart.addHistogramSeries({
      priceScaleId: "",
      priceFormat: { type: "volume" },
      scaleMargins: { top: volumeTop, bottom: 0 },
    });
    vol.priceScale().applyOptions({ visible: volumeVisible });

    // SMAs
    const l10  = chart.addLineSeries({ color: "#00897b", lineWidth: 2 });
    const l20  = chart.addLineSeries({ color: "#1976d2", lineWidth: 2 });
    const l40  = chart.addLineSeries({ color: "#7b1fa2", lineWidth: 2 });
    const l50  = chart.addLineSeries({ color: "#ef6c00", lineWidth: 2 });
    const l200 = chart.addLineSeries({ color: "#455a64", lineWidth: 2 });

    // Resize: sólo cambia tamaño, no zoom
    const onResize = () => {
      const r = el.getBoundingClientRect();
      chart.applyOptions({ width: r.width, height: r.height });
    };
    window.addEventListener("resize", onResize);

    chartRef.current = chart;
    barSeriesRef.current = barSeries;
    candleSeriesRef.current = candleSeries;
    volSeriesRef.current = vol;
    s10Ref.current = l10;
    s20Ref.current = l20;
    s40Ref.current = l40;
    s50Ref.current = l50;
    s200Ref.current = l200;

    return () => {
      window.removeEventListener("resize", onResize);
      chart.remove();
    };
  }, []);

  // Mantener márgenes/colores en ambas series
  useEffect(() => {
    barSeriesRef.current?.priceScale().applyOptions({ scaleMargins: PRICE_MARGINS });
    candleSeriesRef.current?.priceScale().applyOptions({ scaleMargins: PRICE_MARGINS });

    barSeriesRef.current?.applyOptions({ upColor, downColor });
    candleSeriesRef.current?.applyOptions({
      upColor, borderUpColor: upColor, wickUpColor: upColor,
      downColor, borderDownColor: downColor, wickDownColor: downColor,
    });
  }, [upColor, downColor]);

  // Alternar Barras/Velas (sin tocar márgenes → el volumen no “salta”)
  useEffect(() => {
    const showBars = seriesType === "bars";
    barSeriesRef.current?.applyOptions({ visible: showBars });
    candleSeriesRef.current?.applyOptions({ visible: !showBars });
  }, [seriesType]);

  // Volumen estable
  useEffect(() => {
    volSeriesRef.current?.priceScale().applyOptions({ visible: volumeVisible });
  }, [volumeVisible]);
  useEffect(() => {
    volSeriesRef.current?.applyOptions({ scaleMargins: { top: volumeTop, bottom: 0 } });
  }, [volumeTop]);

  // Datos
  useEffect(() => {
    if (!barSeriesRef.current || !candleSeriesRef.current) return;

    const price = ohlc.map(d => ({
      time: d.time,
      open:+d.open, high:+d.high, low:+d.low, close:+d.close,
    }));
    barSeriesRef.current.setData(price);
    candleSeriesRef.current.setData(price);

    const vol = ohlc.map(d => ({
      time: d.time,
      value: Number.isFinite(+d.volume) ? +d.volume : 0,
      color: d.close >= d.open ? volUp : volDown,
    }));
    volSeriesRef.current?.setData(vol);

    // Sólo encaja al cargar datos (no durante resize/hover)
    chartRef.current?.timeScale().fitContent();
  }, [ohlc, volUp, volDown]);

  // SMAs + switches
  useEffect(() => {
    s10Ref.current?.setData(sma10);   s10Ref.current?.applyOptions({ visible: !!showSMA.s10 });
    s20Ref.current?.setData(sma20);   s20Ref.current?.applyOptions({ visible: !!showSMA.s20 });
    s40Ref.current?.setData(sma40);   s40Ref.current?.applyOptions({ visible: !!showSMA.s40 });
    s50Ref.current?.setData(sma50);   s50Ref.current?.applyOptions({ visible: !!showSMA.s50 });
    s200Ref.current?.setData(sma200); s200Ref.current?.applyOptions({ visible: !!showSMA.s200 });
  }, [sma10, sma20, sma40, sma50, sma200, showSMA]);

  return (
    <div
      ref={wrapRef}
      style={{
        width: "100%",
        height: "100%",
        minHeight: 560,
        border: "1px solid #e0e0e0",
        borderRadius: 8,
      }}
    />
  );
}