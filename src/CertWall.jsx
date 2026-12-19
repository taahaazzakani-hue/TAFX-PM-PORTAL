import React, { useEffect, useState } from 'react';

// The drifting wall of student payout certificates behind the sign-in card.
//
// The images are listed in /media/certs/index.json rather than imported, so
// certificates can be added by dropping files in and adding a line — no
// rebuild of the app, and no code change when a new student gets funded.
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

  // Three columns drifting at different speeds reads as a wall rather than a
  // carousel. Each column's list is doubled so the loop has no seam.
  const cols = [[], [], []];
  shots.forEach((s, i) => cols[i % 3].push(s));

  return (
    <div className="certwall" aria-hidden="true">
      {cols.map((col, i) => (
        col.length === 0 ? null : (
          <div className={`certwall__col certwall__col--${i + 1}`} key={i}>
            {[...col, ...col].map((src, j) => (
              <img className="certwall__cert" key={`${src}-${j}`} src={BASE + src} alt="" loading="lazy" />
            ))}
          </div>
        )
      ))}
    </div>
  );
}
