import React, { useEffect, useState } from 'react';

// The drifting wall of student payout certificates behind the sign-in card.
//
// The images are listed in /media/certs/index.json rather than imported, so
// certificates can be added by dropping files in and adding a line — no
// rebuild of the app, and no code change when a new student gets funded.
//
// An entry may be a bare filename, served from this app, or an absolute URL.
// Most are hot-linked from tafx.co.za, where they already live: the same
// owner, one copy, and the marketing site stays the single place a new
// certificate gets added. They are lazy so the sign-in form never waits on
// them.
//
// If that file is missing or empty this renders nothing at all and the hero
// keeps its plain blurred backdrop. That matters: the wall must never invent
// its own tiles. A placeholder certificate on a sign-in page is a fake proof
// of payout, and this page is public.

const MANIFEST = `${import.meta.env.BASE_URL}media/certs/index.json`;
const BASE = `${import.meta.env.BASE_URL}media/certs/`;

export default function CertWall() {
  const [shots, setShots] = useState([]);

  useEffect(() => {
    let live = true;
    fetch(MANIFEST)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!live || !d) return;
        const list = (Array.isArray(d) ? d : d.files || []).filter(Boolean);
        setShots(list);
      })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  if (shots.length === 0) return null;

  // Four columns filling half the screen. Each column's list is repeated
  // until it is tall enough to cover the viewport twice over, so a short
  // roster still fills the wall instead of leaving gaps between tiles.
  const COLS = 4;
  // Every column draws from the whole roster, each starting at a different
  // point in it, rather than owning a quarter of it. With a short roster
  // that is the difference between four columns of the same certificate
  // repeating and four columns that look different all the way down.
  //
  // Each column is rendered twice and travels half its own height, so the
  // list must be long enough that half of it still covers the screen —
  // otherwise the loop shows a gap at the turn.
  const minPerCol = 10;
  const filled = Array.from({ length: COLS }, (_, i) => {
    const offset = Math.floor((shots.length * i) / COLS);
    const rotated = [...shots.slice(offset), ...shots.slice(0, offset)];
    const out = [];
    while (out.length < minPerCol) out.push(...rotated);
    return out;
  });

  return (
    <aside className="fundedrail">
      <p className="fundedrail__h">
        <span className="fundedrail__dot" aria-hidden="true" />
        Recently funded
        <span className="fundedrail__n">{shots.length} certificates</span>
      </p>
      <div className="fundedrail__cols" aria-hidden="true">
        {filled.map((col, i) => (
          col.length === 0 ? null : (
            <div className={`certwall__col certwall__col--${i + 1}`} key={i}>
              {[...col, ...col].map((src, j) => (
                <img
                  className="certwall__cert"
                  key={`${src}-${j}`}
                  src={/^https?:/.test(src) ? src : BASE + src}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
              ))}
            </div>
          )
        ))}
      </div>
    </aside>
  );
}
