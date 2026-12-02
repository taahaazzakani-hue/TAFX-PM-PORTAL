import React, { useCallback, useEffect, useMemo, useState } from 'react';
import './risk.css';

// Position sizing for an HFM account held in rand.
//
// The arithmetic is unchanged from the original: points × lots × multiplier
// gives the dollar figure, the live USD/ZAR rate converts it, and the warnings
// fire at the same thresholds. What changed is that it is drawn with the
// portal's tokens instead of a light palette hardcoded inline, and that the
// exchange rate now tells the truth about itself.

const INSTRUMENTS = {
  'NAS/US30': { multiplier: 1, label: 'NAS / US30', unit: 'index points', colour: '#6B9FFF', tick: 'IDX' },
  Gold: { multiplier: 100, label: 'Gold (XAUUSD)', unit: 'pips', colour: '#E6C86A', tick: 'XAU' },
  Currency: { multiplier: 1, label: 'Currency pairs', unit: 'pips', colour: '#4CB880', tick: 'FX', isCurrency: true },
};

// The rate a student's rand risk is converted at. Two sources, because this is
// the one number on the page that can quietly make every figure wrong.
const RATE_SOURCES = [
  { name: 'open.er-api.com', url: 'https://open.er-api.com/v6/latest/USD', pick: (d) => d?.rates?.ZAR },
  { name: 'frankfurter.app', url: 'https://api.frankfurter.app/latest?from=USD&to=ZAR', pick: (d) => d?.rates?.ZAR },
];

const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00');
const money = (n, cur) => (cur === 'USD' ? '$' : 'R') + fmt(n);

export default function RiskCalculator() {
  const [instrument, setInstrument] = useState('NAS/US30');
  const [accountSize, setAccountSize] = useState('10000');
  const [rate, setRate] = useState('');
  const [rateState, setRateState] = useState('loading');   // loading | live | manual | failed
  const [rateFrom, setRateFrom] = useState(null);
  const [rateAt, setRateAt] = useState(null);
  const [riskPts, setRiskPts] = useState('');
  const [riskLots, setRiskLots] = useState('');
  const [profitPts, setProfitPts] = useState('');
  const [profitLots, setProfitLots] = useState('');

  const isFunded = false;
  const inst = INSTRUMENTS[instrument];
  const curr = isFunded ? 'USD' : 'ZAR';

  const fetchRate = useCallback(async () => {
    setRateState('loading');
    for (const src of RATE_SOURCES) {
      try {
        const r = await fetch(src.url, { cache: 'no-store' });
        const v = Number(src.pick(await r.json()));
        if (Number.isFinite(v) && v > 0) {
          setRate(v.toFixed(2));
          setRateFrom(src.name);
          setRateAt(Date.now());
          setRateState('live');
          return;
        }
      } catch { /* try the next source */ }
    }
    // No invented fallback. A made-up rate would silently misprice every rand
    // figure below, and the student would have no way of knowing.
    setRateState('failed');
  }, []);

  useEffect(() => { fetchRate(); }, [fetchRate]);

  const calc = useMemo(() => {
    const rP = parseFloat(riskPts) || 0; const rL = parseFloat(riskLots) || 0;
    const prP = parseFloat(profitPts) || 0; const prL = parseFloat(profitLots) || 0;
    const acc = parseFloat(accountSize) || 0;
    const rt = parseFloat(rate) || 0;
    const mult = inst.isCurrency ? 1 : inst.multiplier;
    const riskUSD = rP * rL * mult;
    const profitUSD = prP * prL * mult;
    const riskZAR = riskUSD * rt; const profitZAR = profitUSD * rt;
    const riskAmt = isFunded ? riskUSD : riskZAR;
    const profitAmt = isFunded ? profitUSD : profitZAR;
    const riskPct = acc ? (riskAmt / acc) * 100 : 0;
    const profitPct = acc ? (profitAmt / acc) * 100 : 0;
    const rr = riskUSD ? profitUSD / riskUSD : null;
    return { rP, rL, prP, prL, acc, riskUSD, profitUSD, riskZAR, profitZAR, riskAmt, profitAmt, riskPct, profitPct, rr };
  }, [riskPts, riskLots, profitPts, profitLots, accountSize, rate, instrument, isFunded, inst]);

  const pctColour = (pct) => {
    if (isFunded) return pct > 1.5 ? 'var(--red)' : pct > 1 ? 'var(--gold-soft)' : 'var(--green)';
    return pct > 10 ? 'var(--red)' : pct > 5 ? 'var(--gold-soft)' : 'var(--green)';
  };

  const warnings = [];
  if (!isFunded && calc.riskPct > 10) warnings.push({ k: 'bad', t: 'You are risking more than 10% of your HFM account. Reduce your lot size.' });
  else if (!isFunded && calc.riskPct > 5) warnings.push({ k: 'warn', t: 'Risk is above 5% — be cautious with your HFM account.' });
  if (calc.rr !== null && calc.rr > 0 && calc.rr < 1.5) warnings.push({ k: 'warn', t: 'Risk:reward is below 1:1.5. Look for a better setup.' });

  const haveRate = (parseFloat(rate) || 0) > 0;
  const showRisk = calc.riskUSD > 0;
  const showProfit = calc.profitUSD > 0;

  const Row = ({ l, v, colour, strong }) => (
    <div className="risk-row">
      <span className="risk-row__l">{l}</span>
      <span className={`risk-row__v${strong ? ' is-strong' : ''}`} style={colour ? { color: colour } : undefined}>{v}</span>
    </div>
  );

  const rateLabel = rateState === 'live' ? 'Live rate'
    : rateState === 'loading' ? 'Fetching…'
      : rateState === 'manual' ? 'Your own rate'
        : 'Could not fetch';

  return (
    <div className="risk">
      <p className="risk__intro">
        Work out what a trade actually costs you before you take it. Figures convert
        at the live USD/ZAR rate.
      </p>

      <div className="risk-card">
        <div className="risk-acct">
          <span className="calc-code">HFM</span>
          <span style={{ fontWeight: 600 }}>HFM account</span>
          <span className="risk-acct__cap">Max 10% risk</span>
        </div>

        <span className="risk-label">Instrument</span>
        <div className="risk-insts">
          {Object.entries(INSTRUMENTS).map(([k, v]) => {
            const on = instrument === k;
            return (
              <button
                key={k}
                className={`risk-inst${on ? ' is-on' : ''}`}
                onClick={() => setInstrument(k)}
                aria-pressed={on}
                style={on ? { borderColor: v.colour } : undefined}
              >
                <div className="risk-inst__tick" style={{ color: v.colour }}>{v.tick}</div>
                <div className="risk-inst__name">{v.label}</div>
                <div className="risk-inst__unit">{v.unit}</div>
              </button>
            );
          })}
        </div>

        <div className="risk-two">
          <div>
            <span className="risk-label">Account size in {curr}</span>
            <input type="number" value={accountSize} onChange={(e) => setAccountSize(e.target.value)} />
          </div>
          {!isFunded && (
            <div>
              <div className="risk-rate__head">
                <span className="risk-label" style={{ marginBottom: 0 }}>USD / ZAR</span>
                <span className={`risk-rate__state ${rateState === 'live' ? 'is-live' : rateState === 'failed' ? 'is-off' : 'is-wait'}`}>
                  {rateLabel}
                </span>
              </div>
              <div style={{ height: 7 }} />
              <input
                type="number" value={rate} placeholder="18.50"
                onChange={(e) => { setRate(e.target.value); setRateState('manual'); }}
              />
              <p className="risk-rate__note">
                {rateState === 'live' && rateAt && (
                  <>From {rateFrom} at {new Date(rateAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}.</>
                )}
                {rateState === 'failed' && <>No rate available — type today's rate to see rand figures.</>}
                {rateState === 'manual' && <>Using the rate you typed.</>}
                {rateState === 'loading' && <>Checking the rate…</>}
                {rateState !== 'loading' && <button onClick={fetchRate}>Refresh</button>}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="risk-two" style={{ marginTop: 14 }}>
        <div className="risk-card risk-side risk-side--loss">
          <div className="risk-side__h"><span className="risk-side__tag">SL</span> Risk / stop loss</div>
          <span className="risk-label">Risk in {inst.unit}</span>
          <input type="number" value={riskPts} onChange={(e) => setRiskPts(e.target.value)} />
          <div className="risk-gap" />
          <span className="risk-label">Lot size</span>
          <input type="number" value={riskLots} onChange={(e) => setRiskLots(e.target.value)} />
          {showRisk && (
            <div className="risk-rows">
              <Row l="Risk in dollars" v={money(calc.riskUSD, 'USD')} />
              {!isFunded && <Row l="Risk in rand" v={haveRate ? money(calc.riskZAR, 'ZAR') : '—'} />}
              {haveRate && <Row l="Share of account" v={`${calc.riskPct.toFixed(2)}%`} colour={pctColour(calc.riskPct)} strong />}
              {haveRate && <Row l="Balance if stopped out" v={money(calc.acc - calc.riskAmt, curr)} />}
            </div>
          )}
        </div>

        <div className="risk-card risk-side risk-side--gain">
          <div className="risk-side__h"><span className="risk-side__tag">TP</span> Profit / take profit</div>
          <span className="risk-label">Profit in {inst.unit}</span>
          <input type="number" value={profitPts} onChange={(e) => setProfitPts(e.target.value)} />
          <div className="risk-gap" />
          <span className="risk-label">Lot size</span>
          <input type="number" value={profitLots} onChange={(e) => setProfitLots(e.target.value)} />
          {showProfit && (
            <div className="risk-rows">
              <Row l="Profit in dollars" v={money(calc.profitUSD, 'USD')} />
              {!isFunded && <Row l="Profit in rand" v={haveRate ? money(calc.profitZAR, 'ZAR') : '—'} />}
              {haveRate && <Row l="Share of account" v={`${calc.profitPct.toFixed(2)}%`} colour="var(--green)" strong />}
              {haveRate && <Row l="Balance if it runs" v={money(calc.acc + calc.profitAmt, curr)} />}
            </div>
          )}
        </div>
      </div>

      {showRisk && showProfit && (
        <div className="risk-card" style={{ marginTop: 14 }}>
          <div className="risk-sum">
            <div className="risk-sum__cell">
              <div className="risk-sum__v" style={{ color: calc.rr >= 2 ? 'var(--green)' : calc.rr >= 1 ? 'var(--gold-soft)' : 'var(--red)' }}>
                {calc.rr !== null ? `1:${calc.rr.toFixed(2)}` : '—'}
              </div>
              <div className="risk-sum__l">Risk to reward</div>
            </div>
            <div className="risk-sum__cell">
              <div className="risk-sum__v" style={{ color: 'var(--red)' }}>{haveRate ? money(calc.riskAmt, curr) : money(calc.riskUSD, 'USD')}</div>
              <div className="risk-sum__l">Total risk</div>
            </div>
            <div className="risk-sum__cell">
              <div className="risk-sum__v" style={{ color: 'var(--green)' }}>{haveRate ? money(calc.profitAmt, curr) : money(calc.profitUSD, 'USD')}</div>
              <div className="risk-sum__l">Total profit</div>
            </div>
            <div className="risk-sum__cell">
              <div className="risk-sum__v" style={{ color: pctColour(calc.riskPct) }}>{haveRate ? `${calc.riskPct.toFixed(2)}%` : '—'}</div>
              <div className="risk-sum__l">Account at risk</div>
            </div>
          </div>
        </div>
      )}

      {warnings.map((w) => (
        <div key={w.t} className={`risk-warn risk-warn--${w.k}`}>{w.t}</div>
      ))}
    </div>
  );
}
