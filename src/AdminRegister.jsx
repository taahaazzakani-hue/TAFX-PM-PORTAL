import React, { useEffect, useMemo, useState } from 'react';
import { callAttendance } from './api';

/**
 * The bootcamp register.
 *
 * Beginner and Advanced are separate classes, so they get separate registers —
 * a combined grid would show every student absent from the other group's
 * lecture, which is not what absent means.
 *
 * Attendance comes from Discord voice presence, which means it is only as
 * complete as the Discord-to-student links. The Links tab is where those get
 * approved, and the register says plainly when it is still incomplete rather
 * than quietly showing a student as absent because nobody matched them.
 */

const GROUPS = [
  ['bootcamp_beginner', 'Beginner'],
  ['bootcamp_advanced', 'Advanced'],
];

const shortDay = (d) => {
  const [y, m, dd] = String(d).split('-').map(Number);
  if (!y) return d;
  const dt = new Date(Date.UTC(y, m - 1, dd));
  return { top: dt.toLocaleDateString('en-GB', { weekday: 'narrow', timeZone: 'UTC' }), bot: String(dd) };
};

export default function AdminRegister({ admin }) {
  const [view, setView] = useState('register');
  return (
    <div>
      <div className="admin-tabs" style={{ marginBottom: 16 }}>
        <button className={view === 'register' ? 'active' : ''} onClick={() => setView('register')}>Register</button>
        <button className={view === 'links' ? 'active' : ''} onClick={() => setView('links')}>Discord links</button>
      </div>
      {view === 'register' ? <Register admin={admin} /> : <Links admin={admin} />}
    </div>
  );
}

/* ── register ─────────────────────────────────────────────────── */

function Register({ admin }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [group, setGroup] = useState('bootcamp_beginner');

  const load = () => {
    setErr('');
    callAttendance('register', { admin_id: admin.id })
      .then(setD)
      .catch((e) => { setErr(String(e?.message || e)); setD({ register: [], dates: [] }); });
  };
  useEffect(load, [admin.id]);

  const rows = useMemo(
    () => (d?.register || []).filter((r) => r.level === group),
    [d, group],
  );
  if (!d) return <div className="spinner" />;

  const dates = d.dates || [];
  const unlinked = rows.filter((r) => !r.linked).length;
  const today = new Date(Date.now() + 2 * 3600000).toISOString().slice(0, 10);
  const past = dates.filter((x) => x <= today);

  return (
    <div>
      {err && <div className="notice err" style={{ marginBottom: 14 }}>{err}</div>}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
        <div className="admin-tabs" style={{ margin: 0 }}>
          {GROUPS.map(([id, label]) => (
            <button key={id} className={group === id ? 'active' : ''} onClick={() => setGroup(id)}>
              {label} ({(d.register || []).filter((r) => r.level === id).length})
            </button>
          ))}
        </div>
        <div className="sp" style={{ flex: 1 }} />
        <span style={{ fontSize: 12, color: 'var(--ink-faint)' }}>
          Present = {d.min_minutes}+ min in the call
        </span>
        <button className="mini-btn" onClick={() => { setD(null); load(); }}>Refresh</button>
      </div>

      {unlinked > 0 && (
        <div className="notice" style={{ marginBottom: 14 }}>
          <b>{unlinked} of {rows.length}</b> in this group have no Discord account linked, so the bot
          can’t recognise them — they’ll show absent whether or not they attended.
          Match them under <b>Discord links</b> and their past lectures fill in automatically.
        </div>
      )}

      {(d.unclaimed || []).length > 0 && (
        <div className="notice" style={{ marginBottom: 14 }}>
          {d.unclaimed.length} Discord {d.unclaimed.length === 1 ? 'account has' : 'accounts have'} sat
          in the lecture room without being matched to a student:{' '}
          {d.unclaimed.slice(0, 6).map((u) => u.member?.display_name || u.member?.username || u.discord_user_id).join(', ')}
          {d.unclaimed.length > 6 ? ` and ${d.unclaimed.length - 6} more` : ''}.
        </div>
      )}

      {dates.length === 0 ? (
        <div className="empty"><div>No bootcamp lecture days are set, so there is nothing to take a register against.</div></div>
      ) : rows.length === 0 ? (
        <div className="empty"><div>No students in this group.</div></div>
      ) : (
        <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 12 }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 13 }}>
            <thead>
              <tr>
                <th style={{ ...th, textAlign: 'left', minWidth: 190, position: 'sticky', left: 0, background: 'var(--panel)' }}>Student</th>
                {dates.map((dt) => {
                  const s = shortDay(dt);
                  return (
                    <th key={dt} style={{ ...th, width: 38, opacity: dt > today ? 0.4 : 1 }} title={dt}>
                      <div style={{ fontSize: 10, color: 'var(--ink-faint)' }}>{s.top}</div>
                      <div>{s.bot}</div>
                    </th>
                  );
                })}
                <th style={{ ...th, width: 54 }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.user_id}>
                  <td style={{ ...td, textAlign: 'left', position: 'sticky', left: 0, background: 'var(--panel)' }}>
                    <div style={{ fontWeight: 600 }}>{r.name}</div>
                    {!r.linked && <div style={{ fontSize: 11, color: 'var(--red)' }}>not linked</div>}
                  </td>
                  {dates.map((dt) => (
                    <Cell key={dt} admin={admin} row={r} date={dt} future={dt > today} onChanged={load} />
                  ))}
                  <td style={{ ...td, fontWeight: 700 }}>
                    {r.attended}/{past.length}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const th = { padding: '10px 6px', borderBottom: '1px solid var(--line)', textAlign: 'center', fontSize: 11.5, color: 'var(--ink-soft)', fontWeight: 600 };
const td = { padding: '8px 6px', borderBottom: '1px solid var(--line)', textAlign: 'center' };

function Cell({ admin, row, date, future, onChanged }) {
  const [busy, setBusy] = useState(false);
  const day = row.days?.[date];
  const status = future ? 'future' : day?.status || 'absent';

  const mark = () => {
    if (future || busy || !row.linked) return;
    setBusy(true);
    callAttendance('mark', {
      admin_id: admin.id, user_id: row.user_id, lecture_date: date,
      present: status !== 'present',
    }).then(onChanged).catch(() => setBusy(false));
  };

  const look = {
    present: { ch: '✓', c: 'var(--green)' },
    partial: { ch: '◍', c: 'var(--gold)' },
    absent: { ch: '·', c: 'var(--ink-faint)' },
    future: { ch: '', c: 'transparent' },
  }[status];

  const title = future ? 'Not yet'
    : `${row.name} · ${date}\n${day ? `${day.minutes} min${day.manual ? ' (set by hand)' : ''}` : 'No voice time recorded'}`
      + (row.linked ? '\nClick to override' : '\nLink their Discord account first');

  return (
    <td style={{ ...td, cursor: future || !row.linked ? 'default' : 'pointer', opacity: busy ? 0.4 : 1 }}
      title={title} onClick={mark}>
      <span style={{ color: look.c, fontSize: status === 'absent' ? 18 : 14, fontWeight: 700 }}>{look.ch}</span>
      {day?.manual && status !== 'future' && (
        <div style={{ fontSize: 9, color: 'var(--ink-faint)', lineHeight: 1 }}>set</div>
      )}
    </td>
  );
}

/* ── links ────────────────────────────────────────────────────── */

function Links({ admin }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');

  const load = () => {
    setErr('');
    callAttendance('link_suggestions', { admin_id: admin.id })
      .then(setD)
      .catch((e) => { setErr(String(e?.message || e)); setD({ suggestions: [] }); });
  };
  useEffect(load, [admin.id]);

  const apply = (userId, discordId) => {
    setBusy(userId); setErr('');
    callAttendance('link_apply', { admin_id: admin.id, user_id: userId, discord_user_id: discordId })
      .then(() => { setBusy(''); load(); })
      .catch((e) => { setErr(String(e?.message || e)); setBusy(''); });
  };

  if (!d) return <div className="spinner" />;
  const list = d.suggestions || [];
  const withGuesses = list.filter((s) => s.candidates.length > 0);
  const without = list.filter((s) => s.candidates.length === 0);

  return (
    <div>
      {err && <div className="notice err" style={{ marginBottom: 14 }}>{err}</div>}

      {d.members_synced === 0 ? (
        <div className="notice err">
          No Discord members have synced yet. The bot either isn’t running, or
          <b> Server Members Intent</b> is off in the Discord Developer Portal — it can’t read
          the member list without it.
        </div>
      ) : (
        <p style={{ fontSize: 13, color: 'var(--ink-soft)', marginBottom: 16 }}>
          {list.length} student{list.length === 1 ? '' : 's'} still unlinked, matched against{' '}
          {d.members_synced} Discord members. These are guesses from names only — check each one
          before approving, since a wrong match puts one student’s attendance on another’s record.
          Approving fills in any lectures that account already attended.
        </p>
      )}

      {list.length === 0 && d.members_synced > 0 && (
        <div className="empty"><div>Every bootcamp student is linked.</div></div>
      )}

      {withGuesses.map((s) => (
        <div key={s.user_id} style={{
          border: '1px solid var(--line)', borderRadius: 10, padding: 14, marginBottom: 10,
          background: 'var(--panel)', opacity: busy === s.user_id ? 0.5 : 1,
        }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ fontWeight: 700 }}>{s.name}</div>
            <div style={{ fontSize: 12, color: 'var(--ink-faint)' }}>{s.email}</div>
            <span className="file-mark">{s.level === 'bootcamp_advanced' ? 'Advanced' : 'Beginner'}</span>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            {s.candidates.map((c) => (
              <button key={c.discord_user_id} className="mini-btn"
                disabled={!!busy}
                onClick={() => apply(s.user_id, c.discord_user_id)}
                title={`Discord id ${c.discord_user_id}`}>
                {c.display_name || c.username}
                {c.display_name && c.username && c.display_name !== c.username ? ` (@${c.username})` : ''}
                {' · '}
                {c.score >= 90 ? 'looks right' : c.score >= 70 ? 'probably' : 'maybe'}
              </button>
            ))}
          </div>
        </div>
      ))}

      {without.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <div className="sb-section-label" style={{ marginBottom: 8 }}>No name match found</div>
          <p style={{ fontSize: 12.5, color: 'var(--ink-faint)', marginBottom: 10 }}>
            Nothing in the server resembles these names — they may not have joined the Discord,
            or they use a handle that looks nothing like their name.
          </p>
          {without.map((s) => (
            <div key={s.user_id} style={{ padding: '7px 0', borderBottom: '1px solid var(--line)', fontSize: 13 }}>
              {s.name} <span style={{ color: 'var(--ink-faint)' }}>· {s.email}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
