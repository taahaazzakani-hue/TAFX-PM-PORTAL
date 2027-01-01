import { useState, useEffect } from 'react';
import { callOffer } from './api.js';

/**
 * Who answered the "continue in Private Mentorship" offer, and how.
 *
 * Opens on the yes list, because that is the one to act on. The no list sits
 * beside it rather than hidden: knowing who declined is what separates a
 * student who said no from one who has not opened the portal yet.
 */

/**
 * A phone number as WhatsApp wants it: digits only, country code included.
 *
 * The numbers students typed are a mix of +27…, local 0…, and a few from
 * outside South Africa. A bare 0-prefixed 10-digit number is South African,
 * so it gets 27. Anything that is not plausibly a number at all — the row
 * where somebody typed their email into the phone box — returns null and
 * shows no button rather than opening a broken chat.
 */
function waNumber(raw) {
  const s = String(raw || '').trim();
  if (!s || s.includes('@')) return null;
  let d = s.replace(/[^\d]/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (!s.startsWith('+') && d.length === 10 && d.startsWith('0')) d = '27' + d.slice(1);
  else if (!s.startsWith('+') && d.length === 9) d = '27' + d;
  return d.length >= 8 && d.length <= 15 ? d : null;
}

/** The opening message, with their first name in it. */
function waMessage(name) {
  const first = String(name || '').trim().split(/\s+/)[0] || 'there';
  return [
    `Hi ${first}, hope you're well \u2014 it's Taaha from TaahaFX.`,
    '',
    'You were part of the December bootcamp, and going on how you worked through it, '
      + "you're one of the people I'd like to bring into Private Mentorship.",
    '',
    "That's daily classes Monday to Friday, both London and New York sessions, and more "
      + 'than one entry model \u2014 the step up from what the bootcamp covered.',
    '',
    'Is that still something you want to do?',
  ].join('\n');
}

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

              {waNumber(r.phone) ? (
                <a
                  href={`https://web.whatsapp.com/send?phone=${waNumber(r.phone)}&text=${encodeURIComponent(waMessage(r.name))}`}
                  target="_blank" rel="noreferrer"
                  title={`Message ${r.name} on WhatsApp`}
                  style={{
                    flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 7,
                    padding: '8px 13px', borderRadius: 8, textDecoration: 'none',
                    border: '1px solid #1f7a4d', background: 'rgba(37,211,102,0.10)',
                    color: '#25d366', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap',
                  }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M17.5 14.4c-.3-.2-1.7-.9-2-1-.3-.1-.5-.2-.7.1-.2.3-.7 1-.9 1.2-.2.2-.3.2-.6.1-.3-.2-1.2-.5-2.3-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.5.1-.6l.5-.5c.1-.2.2-.3.3-.5 0-.2 0-.4 0-.5 0-.2-.7-1.6-.9-2.2-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.2.2 2.1 3.2 5.1 4.4.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.7-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.4z"/>
                    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.6 0-3.1-.4-4.4-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2z"/>
                  </svg>
                  WhatsApp
                </a>
              ) : (
                <span style={{ flexShrink: 0, fontSize: 12, color: 'var(--ink-faint)', fontStyle: 'italic' }}>
                  no number
                </span>
              )}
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
