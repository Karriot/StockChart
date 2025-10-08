// src/components/PriceChart.jsx
import { useEffect, useRef } from "react";
import * as L from "lightweight-charts";

export default function PriceChart({
  ohlc = [],
  seriesType = "bars",
  upColor = "#26a69a",
  downColor = "#ef5350",
  sma10 = [], sma20 = [], sma40 = [], sma50 = [], sma200 = [],
  showSMA = { s10:true, s20:true, s40:true, s50:true, s200:true },
  onRange,
  syncRange,
  rightOffset = 18,
  barSpacing = 8,
  scrollToLatestKey = 0,
  showTimeAxis = true,     // ← NUEVO
}) {
  const hostRef = useRef(null);
  const chartRef = useRef(null);
  const barsRef = useRef(null);
  const candlesRef = useRef(null);
  const s10Ref = useRef(null);
  const s20Ref = useRef(null);
  const s40Ref = useRef(null);
  const s50Ref = useRef(null);
  const s200Ref = useRef(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();

    const chart = L.createChart(el, {
      width: rect.width || 800,
      height: rect.height || 500,
      layout: { background: { color: "#fff" }, textColor: "#444" },
      grid: { vertLines: { color: "#eef1f5" }, horzLines: { color: "#eef1f5" } },
      rightPriceScale: { borderColor: "#cfd8dc" },
      timeScale: {
        visible: showTimeAxis,            // ← usa prop
        timeVisible: true,
        secondsVisible: false,
        borderColor: "#cfd8dc",
        rightOffset,
        barSpacing,
        rightBarStaysOnScroll: true,
        shiftVisibleRangeOnNewBar: false,
      },
      crosshair: { mode: 1 },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
    });

    const bars = chart.addBarSeries({ upColor, downColor, openVisible: true, thinBars: false });
    const candles = chart.addCandlestickSeries({
      upColor, borderUpColor: upColor, wickUpColor: upColor,
      downColor, borderDownColor: downColor, wickDownColor: downColor,
    });

    const l10  = chart.addLineSeries({ color: "#00897b", lineWidth: 2 });
    const l20  = chart.addLineSeries({ color: "#1976d2", lineWidth: 2 });
    const l40  = chart.addLineSeries({ color: "#7b1fa2", lineWidth: 2 });
    const l50  = chart.addLineSeries({ color: "#ef6c00", lineWidth: 2 });
    const l200 = chart.addLineSeries({ color: "#455a64", lineWidth: 2 });

    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      chart.applyOptions({ width: r.width, height: r.height });
      chart.timeScale().applyOptions({ rightOffset, barSpacing, visible: showTimeAxis });
    });
    ro.observe(el);

    const onTime = (r) => {
      chart.timeScale().applyOptions({ rightOffset, barSpacing });
      onRange?.(r || null);
    };
    const unsubTime = chart.timeScale().subscribeVisibleTimeRangeChange(onTime);

    chartRef.current = chart;
    barsRef.current = bars;
    candlesRef.current = candles;
    s10Ref.current = l10;
    s20Ref.current = l20;
    s40Ref.current = l40;
    s50Ref.current = l50;
    s200Ref.current = l200;

    return () => {
      try { unsubTime && chart.timeScale().unsubscribeVisibleTimeRangeChange(onTime); } catch {}
      ro.disconnect();
      chart.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    chartRef.current?.timeScale().applyOptions({ rightOffset, barSpacing, visible: showTimeAxis });
  }, [rightOffset, barSpacing, showTimeAxis]);

  useEffect(() => {
    const showBars = seriesType === "bars";
    barsRef.current?.applyOptions({ visible: showBars });
    candlesRef.current?.applyOptions({ visible: !showBars });
  }, [seriesType]);

  useEffect(() => {
    barsRef.current?.applyOptions({ upColor, downColor });
    candlesRef.current?.applyOptions({
      upColor, borderUpColor: upColor, wickUpColor: upColor,
      downColor, borderDownColor: downColor, wickDownColor: downColor,
    });
  }, [upColor, downColor]);

  useEffect(() => {
    if (!barsRef.current || !candlesRef.current) return;
    const price = ohlc.map(d => ({ time:d.time, open:+d.open, high:+d.high, low:+d.low, close:+d.close }));
    barsRef.current.setData(price);
    candlesRef.current.setData(price);
    chartRef.current?.timeScale().applyOptions({ rightOffset, barSpacing });
  }, [ohlc, rightOffset, barSpacing]);

  useEffect(() => {
    s10Ref.current?.setData(sma10);   s10Ref.current?.applyOptions({ visible: !!showSMA.s10 });
    s20Ref.current?.setData(sma20);   s20Ref.current?.applyOptions({ visible: !!showSMA.s20 });
    s40Ref.current?.setData(sma40);   s40Ref.current?.applyOptions({ visible: !!showSMA.s40 });
    s50Ref.current?.setData(sma50);   s50Ref.current?.applyOptions({ visible: !!showSMA.s50 });
    s200Ref.current?.setData(sma200); s200Ref.current?.applyOptions({ visible: !!showSMA.s200 });
  }, [sma10, sma20, sma40, sma50, sma200, showSMA]);

  useEffect(() => {
    if (syncRange && chartRef.current) {
      chartRef.current.timeScale().setVisibleRange(syncRange);
      chartRef.current.timeScale().applyOptions({ rightOffset, barSpacing });
    }
  }, [syncRange, rightOffset, barSpacing]);

  useEffect(() => {
    chartRef.current?.timeScale().applyOptions({ rightOffset, barSpacing });
    chartRef.current?.timeScale().scrollToPosition(0, false);
  }, [scrollToLatestKey, rightOffset, barSpacing]);

  return <div ref={hostRef} style={{ width:"100%", height:"100%", minHeight:0 }} />;
}