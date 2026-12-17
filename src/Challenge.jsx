import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Replay from './Replay.jsx';
import { callChallenge } from './api.js';
import {
  newSession, trade, flatten, evaluate, rollDay, readout,
  POINT_VALUE, DEFAULT_SPREAD, INSTRUMENT_LABEL, DRAWDOWN_KINDS,
} from './challenge.js';
import './challenge.css';

// Prop-firm practice: the replay, with an account and a rule set wrapped round
// it. The arithmetic and the rules live in challenge.js and are tested there;
// this file is the screen.
//
// Rules are set per session rather than copied from one firm, so a challenge
// can be made to match whichever firm a student is actually sitting, or a
// standard of your own.

const money = (n) => (n < 0 ? '−$' : '$') + Math.abs(Number(n) || 0)
  .toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const short = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
const dayKeyOf = (ms) => new Date(Number(ms) * 1000).toISOString().slice(0, 10);

const SIZES = [25000, 50000, 100000, 150000];
const LOTS = [0.1, 0.25, 0.5, 1, 2, 5];

export default function Challenge({ user }) {
  const [view, setView] = useState('list');   // list | create | run
  const [sessions, setSessions] = useState(null);
  const [enabled, setEnabled] = useState(true);
  const [active, setActive] = useState(null);
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    callChallenge('list', { user_id: user.id })
      .then((d) => {
        if (d && d.enabled === false) { setEnabled(false); setSessions([]); return; }
        setSessions(d.sessions || []);
      })
      .catch(() => setErr('Could not load your sessions.'));
  }, [user.id]);

  useEffect(() => { load(); }, [load]);

  if (!enabled) {
    return (
      <div className="empty">
        <div className="big serif">Not available yet</div>
        <div>Challenge mode is still being tested.</div>
      </div>
    );
  }
  if (err) return <div className="empty"><div className="big serif">{err}</div></div>;
  if (sessions === null) return <div className="spinner" />;

  if (view === 'run' && active) {
    return <RunSession user={user} record={active}
      onExit={() => { setActive(null); setView('list'); load(); }} />;
  }
  if (view === 'create') {
    return <CreateSession user={user}
      onCancel={() => setView('list')}
      onStarted={(rec) => { setActive(rec); setView('run'); }} />;
  }

  return (
    <div className="chg">
      <div className="chg__head">
        <div>
          <h1 className="chg__h">Practise the evaluation</h1>
          <p className="chg__sub">
            Trade the replay against a profit target and a drawdown limit, and
            find out whether the plan survives a full challenge before it costs
            you a fee.
          </p>
        </div>
        <button className="btn" onClick={() => setView('create')}>+ New challenge</button>
      </div>

      {sessions.length === 0 ? (
        <div className="empty">
          <div className="big serif">No challenges yet</div>
          <div>Start one and it waits here, on the bar you left it on.</div>
        </div>
      ) : (
        <div className="chg__list">
          {sessions.map((s) => {
            const net = (s.balance ?? s.config?.account_size ?? 0) - (s.config?.account_size ?? 0);
            return (
              <button className="chgr" key={s.id} onClick={async () => {
                const d = await callChallenge('get', { user_id: user.id, id: s.id });
                if (d?.session) { setActive(d.session); setView('run'); }
              }}>
                <span className={`chgr__st is-${s.status}`}>
                  {s.status === 'passed' ? 'Passed' : s.status === 'failed' ? 'Failed'
                    : s.status === 'ended' ? 'Ended' : 'In progress'}
                </span>
                <span className="chgr__t">
                  {s.name || `${INSTRUMENT_LABEL[s.instrument] || s.instrument} · ${short(s.config?.account_size)}`}
                </span>
                <span className="chgr__meta">
                  <span className={net >= 0 ? 'is-up' : 'is-down'}>{money(net)}</span>
                  <span>{s.trades} trade{s.trades !== 1 ? 's' : ''}</span>
                  <span>{new Date(Number(s.started_at)).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CreateSession({ user, onCancel, onStarted }) {
  const [f, setF] = useState({
    name: '',
    instrument: 'USTECH100M',
    account_size: 50000,
    profit_target: 3000,
    max_loss: 2500,
    drawdown_kind: 'eod',
    daily_loss: 0,
    max_lots: 5,
    max_days: 300,
    spread: DEFAULT_SPREAD.USTECH100M,
    point_value: POINT_VALUE.USTECH100M,
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const num = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value === '' ? '' : Number(e.target.value) }));

  // Changing instrument brings its own point value and spread, because those
  // belong to the contract rather than to the challenge.
  const pickInstrument = (sym) => setF((s) => ({
    ...s, instrument: sym,
    point_value: POINT_VALUE[sym] ?? 1,
    spread: DEFAULT_SPREAD[sym] ?? 0,
  }));

  async function start() {
    if (!(Number(f.account_size) > 0)) { setMsg('Set an account size.'); return; }
    if (!(Number(f.point_value) > 0)) { setMsg('Set what one point is worth per lot — every figure depends on it.'); return; }
    setBusy(true); setMsg('');
    try {
      const state = newSession(f);
      const d = await callChallenge('create', {
        user_id: user.id,
        name: f.name || null,
        instrument: f.instrument,
        config: state.config,
        state,
        tf_id: 'M15',
      });
      if (d?.session) onStarted(d.session);
      else { setMsg(d?.error || 'Could not start that session.'); setBusy(false); }
    } catch (e) { setMsg(String(e.message || e)); setBusy(false); }
  }

  return (
    <div className="chg">
      <div className="chg__head">
        <div>
          <h1 className="chg__h">New challenge</h1>
          <p className="chg__sub">The rules are yours to set, so this can match whichever firm you are sitting.</p>
        </div>
      </div>

      <div className="chg-form">
        <div className="field">
          <label>Instrument</label>
          <div className="chg-chips">
            {Object.keys(INSTRUMENT_LABEL).map((sym) => (
              <button key={sym} type="button" className={`chg-chip${f.instrument === sym ? ' is-on' : ''}`}
                onClick={() => pickInstrument(sym)}>{INSTRUMENT_LABEL[sym]}</button>
            ))}
          </div>
        </div>

        <div className="field">
          <label>Account size</label>
          <div className="chg-chips">
            {SIZES.map((v) => (
              <button key={v} type="button" className={`chg-chip${Number(f.account_size) === v ? ' is-on' : ''}`}
                onClick={() => setF((s) => ({ ...s, account_size: v }))}>{short(v)}</button>
            ))}
          </div>
          <input type="number" value={f.account_size} onChange={num('account_size')} style={{ marginTop: 8 }} />
        </div>

        <div className="chg-two">
          <div className="field"><label>Profit target</label>
            <input type="number" value={f.profit_target} onChange={num('profit_target')} /></div>
          <div className="field"><label>Max loss (to the floor)</label>
            <input type="number" value={f.max_loss} onChange={num('max_loss')} /></div>
        </div>

        <div className="field">
          <label>How the drawdown floor moves</label>
          <div className="chg-chips">
            {DRAWDOWN_KINDS.map((d) => (
              <button key={d.k} type="button" className={`chg-chip${f.drawdown_kind === d.k ? ' is-on' : ''}`}
                onClick={() => setF((s) => ({ ...s, drawdown_kind: d.k }))}>{d.t}</button>
            ))}
          </div>
          <p className="chg-hint">{DRAWDOWN_KINDS.find((d) => d.k === f.drawdown_kind)?.hint}</p>
        </div>

        <div className="chg-two">
          <div className="field"><label>Daily loss limit <span className="chg-opt">0 for none</span></label>
            <input type="number" value={f.daily_loss} onChange={num('daily_loss')} /></div>
          <div className="field"><label>Max lots open <span className="chg-opt">0 for no cap</span></label>
            <input type="number" step="0.01" value={f.max_lots} onChange={num('max_lots')} /></div>
        </div>

        <div className="chg-two">
          <div className="field"><label>Day limit <span className="chg-opt">0 for none</span></label>
            <input type="number" value={f.max_days} onChange={num('max_days')} /></div>
          <div className="field"><label>Spread, in points</label>
            <input type="number" step="0.01" value={f.spread} onChange={num('spread')} /></div>
        </div>

        <div className="field">
          <label>What one point is worth, per lot</label>
          <input type="number" step="0.01" value={f.point_value} onChange={num('point_value')} />
          <p className="chg-hint">
            Taken from the risk calculator so the two agree. Check it against your
            broker's contract for this symbol — every figure in the session is
            this number multiplied out, so if it is wrong nothing else can be right.
          </p>
        </div>

        <div className="field">
          <label>Name <span className="chg-opt">optional</span></label>
          <input value={f.name} onChange={set('name')} placeholder="e.g. EquityEdge 50k, attempt 2" />
        </div>

        {msg && <p className="chg-warn">{msg}</p>}

        <div className="chg-actions">
          <button className="btn ghost" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className="btn" onClick={start} disabled={busy}>{busy ? 'Starting…' : 'Start challenge'}</button>
        </div>
      </div>
    </div>
  );
}

function RunSession({ user, record, onExit }) {
  const [s, setS] = useState(record.state);
  const [lots, setLots] = useState(1);
  const [bar, setBar] = useState(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const saveTimer = useRef(null);
  const sRef = useRef(s);
  useEffect(() => { sRef.current = s; }, [s]);

  const price = bar?.close ?? null;
  const r = useMemo(() => (price == null ? null : readout(s, price)), [s, price]);

  // Saved on a timer rather than on every bar: a replay running at speed would
  // otherwise write hundreds of rows a minute, and the only thing lost in a
  // crash is a few seconds of stepping.
  const queueSave = useCallback((next, status) => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      setSaving(true);
      callChallenge('save', {
        user_id: user.id, id: record.id,
        state: next, status: status || next.status,
      }).catch(() => {}).finally(() => setSaving(false));
    }, 1200);
  }, [user.id, record.id]);

  // The replay hands over each bar as it is reached. Day rollover and every
  // rule check happen here, so a breach is caught on the bar it happened on
  // rather than whenever the student next clicks something.
  const onBarChange = useCallback((b) => {
    setBar(b);
    setS((prev) => {
      if (prev.status !== 'running') return prev;
      let next = rollDay(prev, dayKeyOf(b.time));
      next = evaluate(next, b.close, b.time * 1000);
      if (next !== prev) queueSave(next);
      return next;
    });
  }, [queueSave]);

  function doTrade(side) {
    if (price == null) return;
    const res = trade(sRef.current, side, lots, price, bar.time * 1000);
    if (res.error) { setNote(res.error); return; }
    const after = evaluate(res.session, price, bar.time * 1000);
    setS(after); queueSave(after);
    setNote(`${side === 'long' ? 'Bought' : 'Sold'} ${lots} at ${res.fill.price.toFixed(2)}`);
  }

  function doFlatten() {
    if (price == null || !s.position) return;
    const res = flatten(sRef.current, price, bar.time * 1000);
    const after = evaluate(res.session, price, bar.time * 1000);
    setS(after); queueSave(after);
    setNote('Position closed');
  }

  async function endSession() {
    if (!window.confirm('End this challenge? It stays in your list, but you cannot trade it again.')) return;
    const next = { ...sRef.current, status: 'ended', ended_at: Date.now() };
    setS(next);
    clearTimeout(saveTimer.current);
    await callChallenge('save', { user_id: user.id, id: record.id, state: next, status: 'ended' }).catch(() => {});
    onExit();
  }

  useEffect(() => () => clearTimeout(saveTimer.current), []);
  useEffect(() => { if (!note) return undefined; const t = setTimeout(() => setNote(''), 2600); return () => clearTimeout(t); }, [note]);

  const over = s.status !== 'running';
  const cfg = s.config;

  const hud = (
    <div className="hud">
      <div className="hud__row">
        <Stat label="BAL" v={money(s.balance)} />
        <Stat label="NET" v={money(r?.net ?? 0)} tone={(r?.net ?? 0) >= 0 ? 'up' : 'down'} />
        <Stat label="OPEN" v={money(r?.open ?? 0)} tone={(r?.open ?? 0) >= 0 ? 'up' : 'down'} />
        <Stat label="EQUITY" v={money(r?.equity ?? s.balance)} />
        <Stat label="FLOOR" v={money(s.floor)} />
        <Stat label="TARGET" v={short(cfg.profit_target)} />
        <span className="hud__spacer" />
        {saving && <span className="hud__saving">Saving…</span>}
        <button className="hud__end" onClick={endSession}>End session</button>
      </div>

      <div className="hud__trade">
        <div className="hud__lots">
          {LOTS.map((l) => (
            <button key={l} className={`hud__lot${Number(lots) === l ? ' is-on' : ''}`}
              onClick={() => setLots(l)} disabled={over}>{l}</button>
          ))}
          <input type="number" step="0.01" min="0.01" value={lots}
            onChange={(e) => setLots(e.target.value)} disabled={over} />
          <span className="hud__lotl">lots</span>
        </div>
        <button className="hud__sell" onClick={() => doTrade('short')} disabled={over || price == null}>
          SELL {price != null ? (price - cfg.spread / 2).toFixed(2) : '—'}
        </button>
        <button className="hud__buy" onClick={() => doTrade('long')} disabled={over || price == null}>
          BUY {price != null ? (price + cfg.spread / 2).toFixed(2) : '—'}
        </button>
        <button className="hud__flat" onClick={doFlatten} disabled={over || !s.position}>
          {s.position ? `Close ${s.position.lots} ${s.position.side}` : 'Flat'}
        </button>
        {note && <span className="hud__note">{note}</span>}
      </div>
    </div>
  );

  return (
    <div className="chg-run">
      <div className="chg-run__chart">
        <Replay user={user} hud={hud} onBarChange={onBarChange} />
      </div>

      <aside className="chg-panel">
        <div className="chg-panel__h">
          <span>{record.name || `${INSTRUMENT_LABEL[record.instrument] || record.instrument} · ${short(cfg.account_size)}`}</span>
          <span className={`chgr__st is-${s.status}`}>
            {s.status === 'passed' ? 'Passed' : s.status === 'failed' ? 'Failed'
              : s.status === 'ended' ? 'Ended' : 'In progress'}
          </span>
        </div>

        {s.status === 'failed' && <div className="chg-verdict is-bad">{s.failed_reason}</div>}
        {s.status === 'passed' && <div className="chg-verdict is-good">Target reached with the account flat. Challenge passed.</div>}

        <div className="chg-big">
          <div className="chg-big__l">Distance to target</div>
          <div className="chg-big__v">{money(r?.to_target ?? cfg.profit_target)}</div>
          <div className="progress-bar"><span style={{ width: `${r?.target_pct ?? 0}%` }} /></div>
          <div className="chg-big__pct">{Math.round(r?.target_pct ?? 0)}%</div>
        </div>

        <div className="chg-rules">
          <Rule label="Profit target" v={`${money(r?.net ?? 0)} / ${short(cfg.profit_target)}`}
            pct={r?.target_pct ?? 0} />
          <Rule label={`Max drawdown · ${DRAWDOWN_KINDS.find((d) => d.k === cfg.drawdown_kind)?.t || cfg.drawdown_kind}`}
            v={`${money(r?.to_floor ?? 0)} to floor`}
            pct={cfg.max_loss > 0 ? Math.max(0, Math.min(100, ((r?.to_floor ?? 0) / cfg.max_loss) * 100)) : 0}
            tone={(r?.to_floor ?? 0) < cfg.max_loss * 0.25 ? 'bad' : 'ok'} />
          {cfg.daily_loss > 0 && (
            <Rule label="Daily loss" v={`${money(r?.day_pnl ?? 0)} today`}
              pct={Math.max(0, Math.min(100, (1 - Math.abs(Math.min(0, r?.day_pnl ?? 0)) / cfg.daily_loss) * 100))}
              tone={(r?.day_pnl ?? 0) <= -cfg.daily_loss * 0.75 ? 'bad' : 'ok'} />
          )}
          <Rule label="Max position" v={`${r?.lots ?? 0} / ${cfg.max_lots || '∞'} lots`}
            pct={cfg.max_lots > 0 ? ((r?.lots ?? 0) / cfg.max_lots) * 100 : 0} />
          <Rule label="Day" v={`${s.day_index}${cfg.max_days ? ` of ${cfg.max_days}` : ''}`}
            pct={cfg.max_days > 0 ? (s.day_index / cfg.max_days) * 100 : 0} />
        </div>

        <div className="chg-trades">
          <div className="chg-trades__h">Trades <span>{s.trades.length}</span></div>
          {s.trades.length === 0 ? (
            <p className="chg-hint">Nothing closed yet.</p>
          ) : (
            <ul>
              {[...s.trades].reverse().slice(0, 25).map((t, i) => (
                <li key={i}>
                  <span className={`chg-t__side is-${t.side}`}>{t.side === 'long' ? 'L' : 'S'}</span>
                  <span className="chg-t__lots">{t.lots}</span>
                  <span className="chg-t__px">{t.entry.toFixed(2)} → {t.exit.toFixed(2)}</span>
                  <span className={`chg-t__pnl ${t.pnl >= 0 ? 'is-up' : 'is-down'}`}>{money(t.pnl)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <button className="btn ghost chg-back" onClick={onExit}>Back to challenges</button>
      </aside>
    </div>
  );
}

const Stat = ({ label, v, tone }) => (
  <span className="hud__stat">
    <span className="hud__sl">{label}</span>
    <span className={`hud__sv${tone ? ` is-${tone}` : ''}`}>{v}</span>
  </span>
);

const Rule = ({ label, v, pct, tone }) => (
  <div className="chg-rule">
    <div className="chg-rule__top"><span>{label}</span><span className="chg-rule__v">{v}</span></div>
    <div className="progress-bar"><span className={tone === 'bad' ? 'is-bad' : undefined}
      style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>
  </div>
);
