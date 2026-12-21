import React, { useState } from 'react';
import { call } from './api';

/**
 * Bootcamp attendance is taken from Discord voice presence, so a student whose
 * Discord isn't linked can sit through every lecture and still read as absent.
 * Rather than let that happen quietly, the portal says so and holds the videos
 * until they link.
 *
 * It reuses the portal's existing discord_link_start flow — the same one on the
 * Profile page — so linking here also syncs their Discord roles.
 *
 * Only bootcamp students are held. Everyone else is untouched.
 */

async function startLink(user, setBusy, setErr) {
  setBusy(true); setErr('');
  try {
    const d = await call('discord_link_start', { user_id: user.id });
    if (d.url) window.location.href = d.url;
    else { setErr('Could not start Discord linking. Try again in a moment.'); setBusy(false); }
  } catch (e) {
    setErr(String(e?.message || e)); setBusy(false);
  }
}

/** Full-width block shown in place of a lesson. */
export function DiscordGate({ user, onBack }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  return (
    <div className="card" style={{ maxWidth: 620, margin: '28px auto', textAlign: 'center', padding: '34px 28px' }}>
      <div style={{ fontSize: 40, lineHeight: 1, marginBottom: 14 }} aria-hidden>🔒</div>
      <h2 className="serif" style={{ fontSize: 24, marginBottom: 10 }}>Link your Discord to continue</h2>
      <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--ink-soft)', marginBottom: 8 }}>
        Your bootcamp attendance is taken automatically from the Discord lecture room.
        Until your account is linked we can’t tell it’s you in the call — so you’d be
        marked <b>absent</b> for every class you actually attended.
      </p>
      <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--ink-soft)', marginBottom: 22 }}>
        It takes about ten seconds, and it only confirms who you are on Discord.
      </p>

      {err && <div className="notice err" style={{ marginBottom: 14, textAlign: 'left' }}>{err}</div>}

      <button className="btn" style={{ width: 'auto', padding: '12px 28px', fontSize: 15 }}
        disabled={busy} onClick={() => startLink(user, setBusy, setErr)}>
        {busy ? 'Opening Discord…' : 'Link my Discord now'}
      </button>

      <div style={{ fontSize: 12.5, color: 'var(--ink-faint)', marginTop: 16 }}>
        Already attended lectures? They’ll be added to your record as soon as you link.
      </div>

      {onBack && (
        <div style={{ marginTop: 18 }}>
          <button className="mini-btn" onClick={onBack}>Back</button>
        </div>
      )}
    </div>
  );
}

/** Persistent strip across the top of the portal until they link. */
export function DiscordBanner({ user }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  return (
    <div style={{
      border: '1px solid var(--red)', borderLeft: '4px solid var(--red)',
      background: 'color-mix(in srgb, var(--red) 9%, transparent)',
      borderRadius: 10, padding: '14px 16px', marginBottom: 18,
      display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap',
    }}>
      <div style={{ flex: '1 1 320px', minWidth: 240 }}>
        <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 3 }}>
          Your Discord isn’t linked — you’re being marked absent
        </div>
        <div style={{ fontSize: 13, color: 'var(--ink-soft)', lineHeight: 1.5 }}>
          Bootcamp attendance is taken from the Discord lecture room, and lessons stay
          locked until your account is linked.
        </div>
        {err && <div style={{ fontSize: 12.5, color: 'var(--red)', marginTop: 6 }}>{err}</div>}
      </div>
      <button className="btn" style={{ width: 'auto', padding: '10px 20px', whiteSpace: 'nowrap' }}
        disabled={busy} onClick={() => startLink(user, setBusy, setErr)}>
        {busy ? 'Opening…' : 'Go there now'}
      </button>
    </div>
  );
}
