import { useState, useEffect } from 'react';
import { callOffer } from './api.js';

/**
 * The offer put to every student once the bootcamp has finished.
 *
 * Whether to show it is decided by the server, not the browser: a student
 * who answers on their phone is not asked again on a laptop, and clearing
 * site data does not reset the question.
 *
 * Both answers are recorded. "Not for now" is as useful to know as yes —
 * without it there is no way to tell who declined from who never opened
 * the portal, and the yes list is the only reason to ask at all.
 */
export default function BootcampOffer({ user, onOpenPM }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => {
    let live = true;
    callOffer('status', { user_id: user.id })
      .then((d) => { if (live && d && d.show) setOpen(true); })
      .catch(() => { /* never block the portal over an offer */ });
    return () => { live = false; };
  }, [user.id]);

  async function answer(value) {
    setBusy(true);
    try { await callOffer('answer', { user_id: user.id, answer: value }); }
    catch { /* the answer is a nicety; don't trap them in the box */ }
    setBusy(false);
    if (value === 'yes') { setDone('yes'); } else { setOpen(false); }
  }

  if (!open) return null;

  const points = [
    ['Daily classes', 'Monday to Friday, every week — not two weeks and done.'],
    ['More than the PM session', 'The PM session is one model. Private Mentorship covers the rest.'],
    ['London and New York', 'Both sessions traded, so you are not waiting on one window a day.'],
    ['Multiple entry models', 'More than one way in, and the judgement for choosing between them.'],
  ];

  return (
    <div className="modal-back" style={{ zIndex: 140 }}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
        {done === 'yes' ? (
          <>
            <h2 style={{ margin: 0, fontSize: 23, lineHeight: 1.25 }}>You're on the list</h2>
            <p style={{ margin: '12px 0 0', color: 'var(--ink-soft)', fontSize: 14.5, lineHeight: 1.55 }}>
              Taaha will be in touch about joining Private Mentorship. In the meantime you can
              look through what it covers.
            </p>
            <div className="modal-actions" style={{ marginTop: 22 }}>
              <button className="btn ghost" onClick={() => setOpen(false)}>Close</button>
              <button className="btn" onClick={() => { setOpen(false); onOpenPM(); }}>See Private Mentorship</button>
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.14em', color: 'var(--gold)' }}>
              THE BOOTCAMP IS FINISHED
            </div>
            <h2 style={{ margin: '10px 0 0', fontSize: 25, lineHeight: 1.2 }}>
              Continue this bootcamp within Private Mentorship
            </h2>
            <p style={{ margin: '10px 0 0', color: 'var(--ink-soft)', fontSize: 14.5, lineHeight: 1.5 }}>
              You have the foundation. Private Mentorship is where it gets built on, every day.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 20 }}>
              {points.map(([head, sub]) => (
                <div key={head} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <span aria-hidden="true" style={{
                    flexShrink: 0, width: 7, height: 7, borderRadius: '50%',
                    background: 'var(--gold)', marginTop: 7,
                  }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{head}</div>
                    <div style={{ color: 'var(--ink-soft)', fontSize: 13.5, lineHeight: 1.45 }}>{sub}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="modal-actions" style={{ marginTop: 22 }}>
              <button className="btn ghost" disabled={busy} onClick={() => answer('no')}>
                No, not for now
              </button>
              <button className="btn" disabled={busy} onClick={() => answer('yes')}>
                {busy ? 'Saving…' : 'Yes, I want to continue'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
