import React, { useEffect, useRef, useState } from 'react';
import './position-lines.css';

// Entry, stop and target drawn across the replay chart, with the stop and the
// target draggable.
//
// Not lightweight-charts' own price lines: those cannot be dragged, and the
// point of these is that you set the trade up by moving them. So they are
// plain elements in an overlay, placed by asking the series where a price
// sits on screen.
//
// Their position is re-checked on an animation frame rather than only when
// the chart says the range changed, because the price scale also rescales
// when a new bar arrives, and a stop line that lags the candles by a frame
// reads as a bug. The loop only writes to the DOM when a coordinate actually
// moves.

const fmt = (n) => (n == null ? '' : Number(n).toFixed(2));

// What this level is worth if price reaches it. Signed rather than absolute,
// so a stop dragged past entry — trailing into profit — reads as a gain
// instead of a loss, which is what it is.
const pnlAt = (price, { side, entry, lots }, pointValue) =>
  (side === 'long' ? price - entry : entry - price) * lots * pointValue;

const money = (n) => {
  const v = Math.abs(n);
  return `${n < 0 ? '−' : '+'}$${v.toLocaleString('en-US', {
    minimumFractionDigits: v < 1000 ? 2 : 0, maximumFractionDigits: v < 1000 ? 2 : 0,
  })}`;
};

// Reward against risk, the way the target is set in the first place. Only
// shown once both levels exist and the stop is genuinely a loss — an R
// multiple against a stop already in profit is meaningless.
const rr = (risk, reward) =>
  (risk < 0 && reward > 0 ? `1:${(reward / -risk).toFixed(1)}` : null);

export default function PositionLines({ seriesRef, position, pointValue, onStops }) {
  const hostRef = useRef(null);
  const rowsRef = useRef({});
  const dragRef = useRef(null);
  const [drag, setDrag] = useState(null);

  const side = position?.side;
  const entry = position?.entry ?? null;
  const sl = position?.sl ?? null;
  const tp = position?.tp ?? null;

  // Place the lines, every frame, writing only on change.
  useEffect(() => {
    let raf = 0;
    const last = {};
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const s = seriesRef.current;
      const host = hostRef.current;
      if (!s || !host) return;
      for (const [key, price] of Object.entries({ entry, sl, tp })) {
        const el = rowsRef.current[key];
        if (!el) continue;
        if (price == null) { if (last[key] !== null) { el.style.display = 'none'; last[key] = null; } continue; }
        let y = null;
        try { y = s.priceToCoordinate(price); } catch { y = null; }
        if (y == null) { el.style.display = 'none'; last[key] = null; continue; }
        const r = Math.round(y);
        if (last[key] !== r) {
          el.style.display = '';
          el.style.transform = `translateY(${r}px)`;
          last[key] = r;
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [seriesRef, entry, sl, tp]);

  // Dragging. The pointer is captured so a fast drag that leaves the chart
  // still tracks, and the price is only committed on release — updating the
  // session on every mousemove would write a row per frame.
  useEffect(() => {
    if (!drag) return undefined;
    const move = (e) => {
      const s = seriesRef.current;
      const host = hostRef.current;
      if (!s || !host) return;
      const y = e.clientY - host.getBoundingClientRect().top;
      let price = null;
      try { price = s.coordinateToPrice(y); } catch { price = null; }
      if (price == null) return;
      dragRef.current = { key: drag, price };
      const el = rowsRef.current[drag];
      if (el) el.style.transform = `translateY(${Math.round(y)}px)`;
      const lbl = el?.querySelector('.pl__px');
      if (lbl) lbl.textContent = fmt(price);
      const cash = el?.querySelector('.pl__money');
      if (cash) {
        const v = pnlAt(price, position, pointValue);
        cash.textContent = money(v);
        // The other level does not move during this drag, so the ratio can be
        // worked out against whatever it is now.
        const other = drag === 'sl' ? tp : sl;
        const pair = other == null ? null
          : drag === 'sl'
            ? rr(v, pnlAt(other, position, pointValue))
            : rr(pnlAt(other, position, pointValue), v);
        const rEl = el?.querySelector('.pl__rr');
        if (rEl) rEl.textContent = pair || '';
      }
    };
    const up = () => {
      const d = dragRef.current;
      if (d) onStops({ [d.key]: Number(d.price.toFixed(2)) });
      dragRef.current = null;
      setDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [drag, onStops, seriesRef, position, pointValue, sl, tp]);

  if (!position) return null;

  const long = side === 'long';
  // A stop sits below a long and above a short; the target is the mirror. The
  // colours follow that rather than the direction of the trade, so a red line
  // always means the losing side wherever it is on the screen.
  // Without a point value there is no honest figure to show, so the tags
  // carry the price alone rather than a NaN or a guessed number.
  const pv = Number.isFinite(Number(pointValue)) ? Number(pointValue) : null;
  const slPnl = sl == null || pv == null ? null : pnlAt(sl, position, pv);
  const tpPnl = tp == null || pv == null ? null : pnlAt(tp, position, pv);
  const ratio = slPnl != null && tpPnl != null ? rr(slPnl, tpPnl) : null;

  const rows = [
    { key: 'entry', price: entry, cls: 'is-entry', label: `${long ? 'LONG' : 'SHORT'} ${position.lots}` },
    { key: 'sl', price: sl, cls: 'is-sl', label: 'SL', drag: true, pnl: slPnl, rr: ratio },
    { key: 'tp', price: tp, cls: 'is-tp', label: 'TP', drag: true, pnl: tpPnl, rr: ratio },
  ];

  return (
    <div className="pl" ref={hostRef}>
      {rows.map((r) => (
        r.price == null ? null : (
          <div
            key={r.key}
            ref={(el) => { rowsRef.current[r.key] = el; }}
            className={`pl__row ${r.cls}${drag === r.key ? ' is-dragging' : ''}`}
          >
            <span className="pl__line" />
            <span
              className={`pl__tag${r.drag ? ' is-grab' : ''}`}
              onPointerDown={r.drag ? (e) => { e.preventDefault(); setDrag(r.key); } : undefined}
            >
              {r.label} <span className="pl__px">{fmt(r.price)}</span>
              {r.pnl != null && <span className="pl__money">{money(r.pnl)}</span>}
              {r.drag && <span className="pl__rr">{r.rr || ''}</span>}
              {r.drag && (
                <button
                  className="pl__x"
                  title={`Remove ${r.label}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => { e.stopPropagation(); onStops({ [r.key]: null }); }}
                >×</button>
              )}
            </span>
          </div>
        )
      ))}

      {/* Nothing to drag until a level exists, so offer to place one. */}
      {(sl == null || tp == null) && (
        <div className="pl__add">
          {sl == null && (
            <button onClick={() => onStops({ sl: Number((long ? entry * 0.995 : entry * 1.005).toFixed(2)) })}>
              + Stop
            </button>
          )}
          {tp == null && (
            <button onClick={() => onStops({ tp: Number((long ? entry * 1.01 : entry * 0.99).toFixed(2)) })}>
              + Target
            </button>
          )}
        </div>
      )}
    </div>
  );
}
