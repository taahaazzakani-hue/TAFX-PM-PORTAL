import React, { useEffect, useMemo, useState } from 'react';
import { callReports } from './api';

/**
 * Lecture reports, mentor side.
 *
 * After each bootcamp lecture a student says what landed, what they are stuck
 * on, and attaches charts. The job this screen has to do well is the one
 * before the next class: find who is stuck, and answer them. So it opens on
 * the reports with no reply rather than on everything, and the reply box is
 * on the report itself — reading and answering are the same motion.
 */

const GROUP = { bootcamp_beginner: 'Beginner', bootcamp_advanced: 'Advanced' };
const CONF = ['', 'Lost', 'Shaky', 'Getting there', 'Solid', 'Confident'];

const fmtDate = (d) => {
  if (!d) return '';
  const [y, m, dd] = String(d).split('-').map(Number);
  if (!y) return String(d);
  return new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  });
};
const fmtWhen = (ms) => (ms ? new Date(Number(ms)).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '');

export default function AdminReports({ admin }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('open');
  const [date, setDate] = useState('all');
  const [group, setGroup] = useState('all');

  const load = () => {
    setErr('');
    callReports('admin_report_list', { admin_id: admin.id })
      .then((d) => setData(d))
      .catch((e) => { setErr(String(e?.message || e)); setData({ reports: [], dates: [] }); });
  };
  useEffect(load, [admin.id]);

  const reports = data?.reports || [];

  // Every date that actually has a report, plus the scheduled ones, so a
  // report filed against a day that later moved is still reachable.
  const dates = useMemo(() => {
    const s = new Set([...(data?.dates || []), ...reports.map((r) => r.lecture_date)]);
    return [...s].filter(Boolean).sort().reverse();
  }, [data, reports]);

  const shown = useMemo(() => reports.filter((r) => {
    if (tab === 'open' && r.mentor_reply) return false;
    if (tab === 'done' && !r.mentor_reply) return false;
    if (date !== 'all' && r.lecture_date !== date) return false;
    if (group !== 'all' && r.level !== group) return false;
    return true;
  }), [reports, tab, date, group]);

  const openCount = reports.filter((r) => !r.mentor_reply).length;

  if (!data) return <div className="spinner" />;

  return (
    <div>
      {err && <div className="notice err" style={{ marginBottom: 14 }}>{err}</div>}

      <div className="admin-tabs" style={{ marginBottom: 14 }}>
        <button className={tab === 'open' ? 'active' : ''} onClick={() => setTab('open')}>Needs reply ({openCount})</button>
        <button className={tab === 'done' ? 'active' : ''} onClick={() => setTab('done')}>Replied ({reports.length - openCount})</button>
        <button className={tab === 'all' ? 'active' : ''} onClick={() => setTab('all')}>All ({reports.length})</button>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
        <Select value={date} onChange={setDate}
          options={[['all', 'All lectures'], ...dates.map((d) => [d, fmtDate(d)])]} />
        <Select value={group} onChange={setGroup}
          options={[['all', 'Both groups'], ['bootcamp_beginner', 'Beginner'], ['bootcamp_advanced', 'Advanced']]} />
        <div className="sp" style={{ flex: 1 }} />
        <button className="mini-btn" onClick={() => { setData(null); load(); }}>Refresh</button>
      </div>

      {shown.length === 0 ? (
        <div className="empty">
          <div>
            {reports.length === 0
              ? 'No lecture reports yet. They appear here as students file them after each class.'
              : tab === 'open'
                ? 'Nothing waiting on you — every report in this filter has a reply.'
                : 'Nothing matches this filter.'}
          </div>
        </div>
      ) : shown.map((r) => <ReportCard key={r.id} r={r} admin={admin} onSaved={load} />)}
    </div>
  );
}

function Select({ value, onChange, options }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{
        background: 'var(--bg-2)', border: '1px solid var(--line)', color: 'var(--ink)',
        padding: '9px 11px', borderRadius: 8, fontSize: 13,
      }}
    >
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

function Field({ label, value }) {
  if (!value) return null;
  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ fontSize: 11.5, letterSpacing: '.04em', color: 'var(--ink-faint)', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 13.5, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{value}</div>
    </div>
  );
}

function ReportCard({ r, admin, onSaved }) {
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const s = r.student || {};

  const send = () => {
    if (!reply.trim() || busy) return;
    setBusy(true); setErr('');
    callReports('admin_report_reply', { admin_id: admin.id, id: r.id, reply })
      .then(() => { setReply(''); onSaved(); })
      .catch((e) => { setErr(String(e?.message || e)); setBusy(false); });
  };

  return (
    <div style={{
      border: '1px solid var(--line)', borderRadius: 12, padding: 16,
      marginBottom: 14, background: 'var(--panel)',
    }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontWeight: 700, fontSize: 14.5 }}>{s.name || 'Unknown student'}</div>
        <div style={{ fontSize: 12, color: 'var(--ink-faint)' }}>{s.email}</div>
        <div className="sp" style={{ flex: 1 }} />
        <span className="file-mark">{GROUP[r.level] || r.level}</span>
      </div>

      <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 6 }}>
        {fmtDate(r.lecture_date)}
        {r.lecture_title ? ` · ${r.lecture_title}` : ''}
        {r.confidence ? ` · Confidence ${r.confidence}/5 (${CONF[r.confidence]})` : ''}
        {r.updated_at && r.updated_at !== r.created_at ? ' · edited' : ''}
      </div>

      <Field label="What clicked" value={r.learned} />
      <Field label="What they're stuck on" value={r.struggling} />
      <Field label="Notes" value={r.notes} />

      {(r.files || []).length > 0 && (
        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          {r.files.map((f, i) => (
            <a key={i} href={f.url} target="_blank" rel="noreferrer"
              title={f.name}
              style={{ display: 'block', border: '1px solid var(--line)', borderRadius: 8, overflow: 'hidden' }}>
              {f.kind === 'image'
                ? <img src={f.url} alt={f.name} style={{ width: 128, height: 86, objectFit: 'cover', display: 'block' }} />
                : <div style={{ padding: '26px 16px', fontSize: 12 }}>PDF · {f.name}</div>}
            </a>
          ))}
        </div>
      )}

      {r.mentor_reply ? (
        <div style={{
          marginTop: 14, padding: 12, borderRadius: 9,
          background: 'var(--panel-2)', borderLeft: '3px solid var(--gold)',
        }}>
          <div style={{ fontSize: 11.5, color: 'var(--ink-faint)', marginBottom: 4 }}>
            Your reply{r.replied_at ? ` · ${fmtWhen(r.replied_at)}` : ''}
          </div>
          <div style={{ fontSize: 13.5, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{r.mentor_reply}</div>
        </div>
      ) : (
        <div style={{ marginTop: 14 }}>
          {err && <div className="notice err" style={{ marginBottom: 8 }}>{err}</div>}
          <textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder={`Answer ${(s.name || '').split(' ')[0] || 'them'} — they see this on their Lecture Report page.`}
            rows={3}
            style={{
              width: '100%', background: 'var(--bg-2)', border: '1px solid var(--line)',
              color: 'var(--ink)', padding: '10px 12px', borderRadius: 8,
              fontSize: 13.5, lineHeight: 1.5, resize: 'vertical', fontFamily: 'inherit',
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
            <button className="mini-btn good" disabled={busy || !reply.trim()} onClick={send}>
              {busy ? 'Sending…' : 'Send reply'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
