import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { callTimed, uploadFile } from './api.js';
import './timed.css';

// The TA Timed Ranges backtest book. A separate journal from the main one
// because its fields are the model's own, and because these entries must not
// land in the TA Model backtest count or the effort leaderboard — those numbers
// would start meaning something different without anyone noticing.
//
// Progress is reported as how far through the year the student has worked, not
// as a percentage. Only days that presented a trade need an entry, and nothing
// here can know how many of 2026's days those were, so a percentage would be a
// number invented by this file. The mentor decides when the year is done.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TFS = ['1m', '2m', '3m', '5m', '15m', '30m', '1h', '4h'];
const RRS = ['1:1', '1:1.5', '1:2', '1:3', '1:4', '1:5', '1:6', '1:10'];
const ENTRY_MODELS = ['CSD', 'IFVG', 'BB', 'MSS'];
const RESULTS = [
  { k: 'win', t: 'Hit TP' },
  { k: 'stopped', t: 'Stopped out' },
  { k: 'be', t: 'Breakeven' },
];

const ymd = (ms) => new Date(Number(ms)).toISOString().slice(0, 10);
const pretty = (ms) => new Date(Number(ms)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

const blank = (year) => ({
  id: null,
  trade_date: `${year}-01-02`,
  entry_time: '',
  opening_price: '',
  dr_swept: false,
  dr_opposing_swept: false,
  hit_opposing_dol: false,
  dr_pips: '',
  entry_model: '',
  entry_tf: '',
  ideal_tf: '',
  rr: '',
  result: '',
  second_entry_tp: '',
  notes: '',
  shot_url: '',
});

export default function TimedRanges({ user }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState(null);

  const load = useCallback(() => {
    callTimed('list', { user_id: user.id })
      .then((d) => { setData(d); setErr(''); })
      .catch(() => setErr('Could not load your backtests. Check your connection and try again.'));
  }, [user.id]);

  useEffect(() => { load(); }, [load]);

  if (err) return <div className="empty"><div className="big serif">{err}</div></div>;
  if (!data) return <div className="empty"><div>Loading…</div></div>;
  if (!data.enabled) {
    return (
      <div className="empty">
        <div className="big serif">Not part of your programme</div>
        <div>The Timed Ranges backtest book is set up per student.</div>
      </div>
    );
  }

  const year = data.year || 2026;
  const max = Math.max(1, ...(data.months || []).map((m) => m.n));

  return (
    <div className="tr">
      <div className="tr__head">
        <div>
          <h1 className="tr__h">{data.label}</h1>
          <p className="tr__sub">
            Backtesting {year}. Log every day of the year that presented a trade.
          </p>
        </div>
        <button className="btn" onClick={() => setEditing(blank(year))}>+ Log a backtest</button>
      </div>

      {data.complete && (
        <div className="tr__won">
          <strong>{year} signed off.</strong> Your mentor has marked the year complete — the funded account is yours.
        </div>
      )}

      <div className="tr__stats">
        <div className="tr__stat">
          <div className="tr__stat-v">{data.in_year}</div>
          <div className="tr__stat-l">backtests logged in {year}</div>
        </div>
        <div className="tr__stat">
          <div className="tr__stat-v">{data.months_started}<span className="tr__stat-u">/12</span></div>
          <div className="tr__stat-l">months started</div>
        </div>
        <div className="tr__stat">
          <div className="tr__stat-v tr__stat-v--date">{data.furthest ? pretty(data.furthest) : '—'}</div>
          <div className="tr__stat-l">furthest date reached</div>
        </div>
      </div>

      {/* Per month, because that is what can be said truthfully: the portal
          knows how many days you logged, not how many days had a trade. */}
      <div className="tr__year">
        {(data.months || []).map((m, i) => (
          <div className="tr__mo" key={m.m}>
            <div className="tr__mo-bar" title={`${m.n} logged`}>
              <span style={{ height: `${Math.round((m.n / max) * 100)}%` }} className={m.n ? '' : 'is-empty'} />
            </div>
            <div className="tr__mo-n">{m.n || '·'}</div>
            <div className="tr__mo-l">{MONTHS[i]}</div>
          </div>
        ))}
      </div>

      <p className="tr__note">
        Your mentor reviews these and decides when the year is done — not every
        day of {year} presented a trade, so there is no total to count against.
      </p>

      {data.entries.length === 0 ? (
        <div className="empty"><div className="big serif">Nothing logged yet</div>
          <div>Start at the beginning of {year} and work forward.</div></div>
      ) : (
        <div className="tr__list">
          {data.entries.map((e) => (
            <button className="tre" key={e.id} onClick={() => setEditing({
              ...blank(year), ...e, trade_date: ymd(e.trade_date),
              result: e.result || '', second_entry_tp: e.second_entry_tp || '',
              opening_price: e.opening_price || '',
              dr_swept: !!e.dr_swept, dr_opposing_swept: !!e.dr_opposing_swept,
              hit_opposing_dol: !!e.hit_opposing_dol,
              dr_pips: e.dr_pips ?? '', entry_model: e.entry_model || '', entry_tf: e.entry_tf || '',
              ideal_tf: e.ideal_tf || '', rr: e.rr || '',
              entry_time: e.entry_time || '', notes: e.notes || '', shot_url: e.shot_url || '',
            })}>
              <div className="tre__date">{pretty(e.trade_date)}{e.entry_time ? ` · ${e.entry_time}` : ''}</div>
              <div className="tre__mid">
                {e.entry_model && <span className="tre__chip tre__chip--model">{e.entry_model}</span>}
                {e.entry_tf && <span className="tre__chip">{e.entry_tf}</span>}
                {e.ideal_tf && e.ideal_tf !== e.entry_tf && <span className="tre__chip">ideal {e.ideal_tf}</span>}
                {e.rr && <span className="tre__chip">{e.rr}</span>}
                {e.dr_pips != null && <span className="tre__chip">{e.dr_pips} pips</span>}
                {e.dr_swept === true && <span className="tre__chip">swept</span>}
                {e.dr_opposing_swept === true && <span className="tre__chip">opposing swept</span>}
                {e.hit_opposing_dol === true && <span className="tre__chip">hit opposing DOL</span>}
                {e.opening_price && <span className="tre__chip">{e.opening_price}</span>}
                {e.result && <span className={`tre__chip tre__chip--${e.result}`}>{RESULTS.find((r) => r.k === e.result)?.t}</span>}
                {e.result === 'stopped' && e.second_entry_tp && (
                  <span className="tre__chip">2nd entry {e.second_entry_tp === 'yes' ? 'hit TP' : 'missed'}</span>
                )}
              </div>
              {e.shot_url && <img className="tre__shot" src={e.shot_url} alt="" />}
            </button>
          ))}
        </div>
      )}

      {editing && (
        <EntryModal
          user={user} year={year} data={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

// One chip row. The same control for timeframe, ideal timeframe, R:R and
// result, so picking any of them behaves identically.
function Picker({ label, options, value, onChange }) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className="tr-chips">
        {options.map((o) => {
          const k = typeof o === 'string' ? o : o.k;
          const t = typeof o === 'string' ? o : o.t;
          return (
            <button type="button" key={k} className={`tr-chip${value === k ? ' is-on' : ''}`}
              onClick={() => onChange(value === k ? '' : k)}>{t}</button>
          );
        })}
      </div>
    </div>
  );
}

// Backtesting means you can see whether the range swept, so this is a plain
// yes/no tick rather than anything with an "unknown" state to fiddle with.
function Tick({ label, value, onChange }) {
  return (
    <button type="button" className={`tick${value ? ' is-on' : ''}`}
      role="checkbox" aria-checked={!!value} onClick={() => onChange(!value)}>
      <span className="tick__box" aria-hidden="true">
        {value && (
          <svg viewBox="0 0 24 24" width="13" height="13">
            <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <span>{label}</span>
    </button>
  );
}

function EntryModal({ user, year, data, onClose, onSaved }) {
  const [f, setF] = useState(data);
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const [msg, setMsg] = useState('');

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  // The date must land in the year being backtested, or the entry silently
  // falls outside every month column and the student cannot see why.
  const dateOk = useMemo(() => {
    const d = new Date(`${f.trade_date}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.getUTCFullYear() === year;
  }, [f.trade_date, year]);

  async function addShot(ev) {
    const file = ev.target.files?.[0]; if (!file) return;
    setUp(true);
    try {
      const url = await uploadFile(file, 'timed-ranges');
      setF((s) => ({ ...s, shot_url: url }));
    }
    catch { setMsg('That screenshot did not upload. Try again.'); }
    finally { setUp(false); }
  }

  async function save() {
    if (!dateOk) return;
    setBusy(true); setMsg('');
    try {
      await callTimed('save', {
        user_id: user.id,
        entry: {
          ...f,
          trade_date: new Date(`${f.trade_date}T00:00:00Z`).getTime(),
          second_entry_tp: f.result === 'stopped' ? f.second_entry_tp : '',
        },
      });
      onSaved();
    } catch (e) { setMsg(String(e.message || e)); setBusy(false); }
  }

  async function remove() {
    if (!f.id) return;
    if (!window.confirm('Delete this backtest? This cannot be undone.')) return;
    setBusy(true);
    try { await callTimed('delete', { user_id: user.id, id: f.id }); onSaved(); }
    catch { setMsg('Could not delete that entry.'); setBusy(false); }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal tr-modal" onClick={(e) => e.stopPropagation()}>
        <h3>{f.id ? 'Edit backtest' : 'Log a backtest'}</h3>

        <div className="tr-two">
          <div className="field">
            <label>Date backtested</label>
            <input type="date" value={f.trade_date} onChange={set('trade_date')}
              min={`${year}-01-01`} max={`${year}-12-31`} />
          </div>
          <div className="field">
            <label>Time of entry</label>
            <input type="time" value={f.entry_time} onChange={set('entry_time')} />
          </div>
        </div>
        {!dateOk && <p className="tr-warn">Pick a date inside {year} — that is the year being backtested.</p>}

        <div className="field">
          <label>Which opening price used, if any</label>
          <input value={f.opening_price} onChange={set('opening_price')} placeholder="e.g. 00:00 open, or leave blank if none" />
        </div>

        <div className="field">
          <Tick label="Dealing range swept"
            value={f.dr_swept} onChange={(v) => setF((s) => ({ ...s, dr_swept: v }))} />
          <Tick label="Opposing dealing range swept while the trade was running"
            value={f.dr_opposing_swept} onChange={(v) => setF((s) => ({ ...s, dr_opposing_swept: v }))} />
          <Tick label="Price hit the opposing DOL"
            value={f.hit_opposing_dol} onChange={(v) => setF((s) => ({ ...s, hit_opposing_dol: v }))} />
        </div>

        <div className="field">
          <label>Dealing range size (pips)</label>
          <input type="number" inputMode="decimal" value={f.dr_pips} onChange={set('dr_pips')} placeholder="e.g. 42" />
        </div>

        <div className="field">
          <label>Entry model</label>
          <select className="tr-select" value={f.entry_model}
            onChange={(e) => setF((s) => ({ ...s, entry_model: e.target.value }))}>
            <option value="">Choose one…</option>
            {ENTRY_MODELS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>

        <Picker label="Entry timeframe" options={TFS} value={f.entry_tf}
          onChange={(v) => setF((s) => ({ ...s, entry_tf: v }))} />

        <Picker label="Which timeframe looks most ideal for entry" options={TFS} value={f.ideal_tf}
          onChange={(v) => setF((s) => ({ ...s, ideal_tf: v }))} />

        <Picker label="Risk to reward" options={RRS} value={f.rr}
          onChange={(v) => setF((s) => ({ ...s, rr: v }))} />

        <Picker label="Result" options={RESULTS} value={f.result}
          onChange={(v) => setF((s) => ({ ...s, result: v }))} />

        {/* Only asked when it applies — the question has no meaning on a trade
            that was never stopped out. */}
        {f.result === 'stopped' && (
          <div className="field">
            <label>Would a second entry have hit TP?</label>
            <div className="tr-chips">
              {[['yes', 'Yes'], ['no', 'No']].map(([k, t]) => (
                <button type="button" key={k} className={`tr-chip${f.second_entry_tp === k ? ' is-on' : ''}`}
                  onClick={() => setF((s) => ({ ...s, second_entry_tp: s.second_entry_tp === k ? '' : k }))}>{t}</button>
              ))}
            </div>
          </div>
        )}

        <div className="field">
          <label>Notes</label>
          <textarea value={f.notes} onChange={set('notes')} placeholder="What did the range do? What confirmed the entry?" />
        </div>

        <div className="field">
          <label>Screenshot</label>
          {f.shot_url && (
            <div className="tr-shot">
              <img src={f.shot_url} alt="" />
              <button type="button" className="mini-btn bad" onClick={() => setF((s) => ({ ...s, shot_url: '' }))}>Remove</button>
            </div>
          )}
          <label className="btn ghost" style={{ display: 'inline-block', width: 'auto', padding: '9px 16px', cursor: 'pointer' }}>
            {up ? 'Uploading…' : (f.shot_url ? 'Replace screenshot' : '+ Attach screenshot')}
            <input type="file" accept="image/*" onChange={addShot} style={{ display: 'none' }} disabled={up} />
          </label>
        </div>

        {msg && <p className="tr-warn">{msg}</p>}

        <div className="modal-actions">
          {f.id && <button className="btn ghost bad" onClick={remove} disabled={busy}>Delete</button>}
          <button className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn" onClick={save} disabled={busy || up || !dateOk}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
