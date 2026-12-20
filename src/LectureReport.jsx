import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { callReports, uploadFile } from './api.js';
import './lecture-report.css';

// The after-class report. One per lecture: what landed, what did not, notes,
// and charts.
//
// Submitting again edits that lecture's report rather than adding a second —
// a student who remembers something an hour later should not leave the mentor
// two accounts of the same class to reconcile.

const LEVEL_LABEL = {
  bootcamp_beginner: 'Beginner Bootcamp',
  bootcamp_advanced: 'Advanced Bootcamp',
};

const CONFIDENCE = [
  { v: 1, t: 'Lost' },
  { v: 2, t: 'Shaky' },
  { v: 3, t: 'Getting there' },
  { v: 4, t: 'Solid' },
  { v: 5, t: 'Could teach it' },
];

const dayLabel = (d) => {
  const dt = new Date(`${d}T12:00:00Z`);
  return dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
};
const todaySast = () => new Date(Date.now() + 2 * 3600000).toISOString().slice(0, 10);

export default function LectureReport({ user }) {
  const [data, setData] = useState(null);
  const [level, setLevel] = useState(null);
  const [date, setDate] = useState(null);
  const [f, setF] = useState({ learned: '', struggling: '', notes: '', confidence: null, files: [] });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState(false);

  const load = useCallback(() => {
    callReports('list', { user_id: user.id })
      .then((d) => {
        setData(d);
        if (d?.enabled) {
          setLevel((cur) => cur || d.levels[0]);
          // Default to the most recent lecture that has actually happened.
          const past = (d.dates || []).filter((x) => x <= todaySast());
          setDate((cur) => cur || past[past.length - 1] || null);
        }
      })
      .catch(() => setMsg('Could not load your reports.'));
  }, [user.id]);

  useEffect(() => { load(); }, [load]);

  // Load whatever is already written for the lecture being viewed, so opening
  // a past day shows that report rather than an empty form.
  const existing = useMemo(
    () => (data?.reports || []).find((r) => r.lecture_date === date && r.level === level) || null,
    [data, date, level],
  );
  useEffect(() => {
    setDone(false);
    setF(existing
      ? {
        learned: existing.learned || '',
        struggling: existing.struggling || '',
        notes: existing.notes || '',
        confidence: existing.confidence ?? null,
        files: existing.files || [],
      }
      : { learned: '', struggling: '', notes: '', confidence: null, files: [] });
  }, [existing]);

  if (!data) return <div className="spinner" />;
  if (!data.enabled) {
    return (
      <div className="empty">
        <div className="big serif">Not part of the bootcamp</div>
        <div>Progress reports are for students in the Beginner or Advanced Bootcamp.</div>
      </div>
    );
  }

  const dates = data.dates || [];
  const past = dates.filter((d) => d <= todaySast());

  async function addFiles(e) {
    const picked = [...(e.target.files || [])];
    e.target.value = '';
    if (!picked.length) return;
    setBusy(true); setMsg('');
    try {
      const up = [];
      for (const file of picked.slice(0, 6 - f.files.length)) {
        const r = await uploadFile(file, 'lecture-reports');
        up.push({ url: r.url, name: file.name, size: file.size, kind: /pdf$/i.test(file.name) ? 'pdf' : 'image' });
      }
      setF((s) => ({ ...s, files: [...s.files, ...up].slice(0, 6) }));
    } catch (err) {
      setMsg(String(err.message || err));
    } finally { setBusy(false); }
  }

  async function submit() {
    if (!f.learned.trim() && !f.struggling.trim()) {
      setMsg('Add at least one thing you learned or are stuck on.');
      return;
    }
    setBusy(true); setMsg('');
    try {
      const d = await callReports('save', {
        user_id: user.id, level, lecture_date: date,
        learned: f.learned, struggling: f.struggling, notes: f.notes,
        confidence: f.confidence, files: f.files,
      });
      if (d?.error) { setMsg(d.error); return; }
      setDone(true);
      load();
    } catch (err) { setMsg(String(err.message || err)); } finally { setBusy(false); }
  }

  const filed = new Set((data.reports || []).filter((r) => r.level === level).map((r) => r.lecture_date));

  return (
    <div className="lrep">
      <header className="lrep__head">
        <div>
          <h1 className="lrep__h">After the lecture</h1>
          <p className="lrep__sub">
            Two minutes after each class. What landed, what did not, and anything you want
            looked at before the next one.
          </p>
        </div>
        {data.levels.length > 1 && (
          <div className="chg-chips">
            {data.levels.map((l) => (
              <button key={l} type="button" className={`chg-chip${level === l ? ' is-on' : ''}`}
                onClick={() => setLevel(l)}>{LEVEL_LABEL[l] || l}</button>
            ))}
          </div>
        )}
      </header>

      {past.length === 0 ? (
        <div className="empty">
          <div className="big serif">No lectures yet</div>
          <div>Your first report opens after the first class.</div>
        </div>
      ) : (
        <>
          <div className="field">
            <label>Which lecture</label>
            <div className="lrep__days">
              {past.map((d) => (
                <button key={d} type="button"
                  className={`lrep__day${date === d ? ' is-on' : ''}${filed.has(d) ? ' is-filed' : ''}`}
                  onClick={() => setDate(d)}>
                  {dayLabel(d)}
                  {filed.has(d) && <span className="lrep__tick" aria-label="already filed">✓</span>}
                </button>
              ))}
            </div>
          </div>

          {existing?.mentor_reply && (
            <div className="lrep__reply">
              <p className="lrep__reply-h">{existing.replied_by || 'Your mentor'} replied</p>
              <p>{existing.mentor_reply}</p>
            </div>
          )}

          <div className="lrep__form">
            <div className="field">
              <label>What clicked for you?</label>
              <textarea rows={4} value={f.learned} placeholder="The one thing you understand now that you did not before the class."
                onChange={(e) => setF((s) => ({ ...s, learned: e.target.value }))} />
            </div>

            <div className="field">
              <label>What are you still stuck on?</label>
              <textarea rows={4} value={f.struggling} placeholder="Be specific — 'I can't tell a sweep from a touch' is more useful than 'entries'."
                onChange={(e) => setF((s) => ({ ...s, struggling: e.target.value }))} />
            </div>

            <div className="field">
              <label>How solid do you feel on today's material?</label>
              <div className="chg-chips">
                {CONFIDENCE.map((c) => (
                  <button key={c.v} type="button" className={`chg-chip${f.confidence === c.v ? ' is-on' : ''}`}
                    onClick={() => setF((s) => ({ ...s, confidence: s.confidence === c.v ? null : c.v }))}>
                    {c.t}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label>Anything else <span className="chg-opt">optional</span></label>
              <textarea rows={3} value={f.notes}
                onChange={(e) => setF((s) => ({ ...s, notes: e.target.value }))} />
            </div>

            <div className="field">
              <label>Charts or screenshots <span className="chg-opt">up to 6</span></label>
              {f.files.length > 0 && (
                <div className="lrep__files">
                  {f.files.map((x, i) => (
                    <span className="lrep__file" key={x.url}>
                      {x.name}
                      <button onClick={() => setF((s) => ({ ...s, files: s.files.filter((_, j) => j !== i) }))}>×</button>
                    </span>
                  ))}
                </div>
              )}
              {f.files.length < 6 && (
                <input type="file" multiple accept="image/*,.pdf" onChange={addFiles} disabled={busy} />
              )}
            </div>

            {msg && <p className="chg-warn">{msg}</p>}
            {done && <p className="lrep__ok">Sent. You can come back and change it any time.</p>}

            <div className="chg-actions">
              <button className="btn" onClick={submit} disabled={busy || !date}>
                {busy ? 'Saving…' : existing ? 'Update my report' : 'Send to my mentor'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
