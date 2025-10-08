// src/components/VolumeChart.jsx
import { useEffect, useRef } from "react";
import * as L from "lightweight-charts";

export default function VolumeChart({
  ohlc = [],
  volUp = "#26a69a",
  volDown = "#ef5350",
  syncRange,
  visible = true,
  scrollToLatestKey = 0,
}) {
  const hostRef = useRef(null);
  const chartRef = useRef(null);
  const volRef = useRef(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();

    const chart = L.createChart(el, {
      width: rect.width || 800,
      height: rect.height || 160,
      layout: { background: { color: "#fff" }, textColor: "#666" },
      grid: { vertLines: { color: "transparent" }, horzLines: { color: "#f2f2f2" } },
      rightPriceScale: { visible: false },
      leftPriceScale: { visible: false },
      timeScale: { visible: true, timeVisible: true, secondsVisible: false, borderColor: "#ccc" },
      crosshair: { mode: 1 },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
    });

    const vol = chart.addHistogramSeries({ priceFormat: { type: "volume" }, color: "#aaa" });

    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      chart.applyOptions({ width: r.width, height: r.height });
    });
    ro.observe(el);

    chartRef.current = chart;
    volRef.current = vol;

    return () => { ro.disconnect(); chart.remove(); };
  }, []);

  useEffect(() => {
    if (!volRef.current) return;
    const data = ohlc.map(d => ({
      time: d.time,
      value: Number.isFinite(+d.volume) ? +d.volume : 0,
      color: d.close >= d.open ? volUp : volDown,
    }));
    volRef.current.setData(data);
  }, [ohlc, volUp, volDown]);

  useEffect(() => {
    chartRef.current?.applyOptions({ visible });
  }, [visible]);

  useEffect(() => {
    if (syncRange && chartRef.current) {
      chartRef.current.timeScale().setVisibleRange(syncRange);
    }
  }, [syncRange]);

  useEffect(() => {
    chartRef.current?.timeScale().scrollToPosition(0, false);
  }, [scrollToLatestKey]);

  return <div ref={hostRef} style={{ width:"100%", height:"100%", minHeight:0 }} />;
}