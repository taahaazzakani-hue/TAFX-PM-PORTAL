import { useState, useEffect } from 'react';

/**
 * The offer a bootcamp student sees once the bootcamp has finished.
 *
 * It appears for anyone still carrying a bootcamp level, on their first load
 * after signing in, and stays dismissed once they close it — a student who
 * has already decided should not be met with the same box every time they
 * open the portal, which reads as nagging rather than an invitation.
 *
 * Dismissal is kept per student, so a shared computer does not hide it from
 * the next person to sign in.
 */
export default function BootcampOffer({ user, onOpenPM }) {
  const key = `tafx_bootcamp_offer_${user.id}`;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let seen = false;
    try { seen = localStorage.getItem(key) === 'closed'; } catch { /* private mode */ }
    if (!seen) setOpen(true);
  }, [key]);

  function close() {
    try { localStorage.setItem(key, 'closed'); } catch { /* nothing to do */ }
    setOpen(false);
  }

  if (!open) return null;

  const points = [
    ['Daily classes', 'Monday to Friday, every week — not two weeks and done.'],
    ['Beyond the PM session', 'The PM session is one model. Private Mentorship covers the rest.'],
    ['London and New York', 'Both sessions traded, so you are not waiting on one window a day.'],
    ['Multiple entry models', 'More than one way in, and the judgement for picking between them.'],
  ];

  return (
    <div className="modal-back" onClick={close} style={{ zIndex: 140 }}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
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
          <button className="btn ghost" onClick={close}>Maybe later</button>
          <button className="btn" onClick={() => { close(); onOpenPM(); }}>See Private Mentorship</button>
        </div>
      </div>
    </div>
  );
}
