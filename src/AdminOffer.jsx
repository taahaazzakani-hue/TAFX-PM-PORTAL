import { useState, useEffect } from 'react';
import { callOffer } from './api.js';

/**
 * Who answered the "continue in Private Mentorship" offer, and how.
 *
 * Opens on the yes list, because that is the one to act on. The no list sits
 * beside it rather than hidden: knowing who declined is what separates a
 * student who said no from one who has not opened the portal yet.
 */

function initials(name) {
  return String(name || '?').trim().split(/\s+/).slice(0, 2)
    .map((w) => w[0]).join('').toUpperCase();
}

/** "17:14 today" beats "12/31/2026, 5:14:34 PM" in a column you scan. */
function when(ms) {
  const d = new Date(Number(ms));
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return `${time} today`;
  return `${time} · ${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
}

export default function AdminOffer({ admin }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [side, setSide] = useState('yes');

  useEffect(() => {
    callOffer('admin_list', { admin_id: admin.id })
      .then((d) => { if (d && d.ok) setData(d); else setErr(d?.error || 'Could not load the answers.'); })
      .catch((e) => setErr(String(e.message || e)));
  }, [admin.id]);

  if (err) return <div className="notice" style={{ borderLeft: '3px solid var(--red)' }}>{err}</div>;
  if (!data) return <div className="empty"><div>Loading…</div></div>;

  const yes = data.yes || 0;
  const no = data.no || 0;
  const rows = (data.answers || []).filter((a) => a.answer === side);

  const Stat = ({ id, label, count, tone }) => {
    const on = side === id;
    return (
      <button
        onClick={() => setSide(id)}
        style={{
          flex: 1, textAlign: 'left', cursor: 'pointer',
          background: on ? 'var(--panel-2)' : 'transparent',
          border: `1px solid ${on ? tone : 'var(--line)'}`,
          borderRadius: 12, padding: '14px 16px',
          boxShadow: on ? `inset 3px 0 0 ${tone}` : 'none',
        }}>
        <div style={{ fontSize: 26, fontWeight: 700, lineHeight: 1, color: on ? tone : 'var(--ink)' }}>
          {count}
        </div>
        <div style={{ fontSize: 12, color: 'var(--ink-faint)', marginTop: 5, letterSpacing: '.3px' }}>
          {label}
        </div>
      </button>
    );
  };

  return (
    <div style={{ maxWidth: 760 }}>
      <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        <Stat id="yes" label="Want to continue" count={yes} tone="var(--green)" />
        <Stat id="no" label="Not for now" count={no} tone="var(--ink-faint)" />
      </div>

      {rows.length === 0 ? (
        <div className="empty"><div>Nobody in this list yet.</div></div>
      ) : (
        <div style={{ border: '1px solid var(--line)', borderRadius: 12, overflow: 'hidden' }}>
          {rows.map((r, i) => (
            <div key={r.user_id} style={{
              display: 'flex', alignItems: 'center', gap: 13,
              padding: '13px 16px',
              borderTop: i ? '1px solid var(--line)' : 'none',
            }}>
              <div aria-hidden="true" style={{
                flexShrink: 0, width: 34, height: 34, borderRadius: '50%',
                background: 'var(--panel-2)', border: '1px solid var(--line)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 12, fontWeight: 700, color: 'var(--ink-soft)',
              }}>{initials(r.name)}</div>

              <div style={{ minWidth: 0, flexGrow: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 14.5 }}>{r.name}</div>
                {r.email && (
                  <a href={`mailto:${r.email}`}
                    style={{
                      fontSize: 12.5, color: 'var(--ink-faint)', textDecoration: 'none',
                      display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>{r.email}</a>
                )}
              </div>

              <div style={{ flexShrink: 0, fontSize: 12, color: 'var(--ink-faint)', whiteSpace: 'nowrap' }}>
                {when(r.answered_at)}
              </div>
            </div>
          ))}
        </div>
      )}

      {side === 'yes' && rows.length > 0 && (
        <button className="mini-btn" style={{ marginTop: 14 }}
          onClick={() => navigator.clipboard?.writeText(rows.map((r) => r.email).filter(Boolean).join(', '))}>
          Copy these {rows.length} email{rows.length === 1 ? '' : 's'}
        </button>
      )}
    </div>
  );
}
