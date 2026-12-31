import { useState, useEffect } from 'react';
import { callOffer } from './api.js';

/**
 * Who answered the "continue in Private Mentorship" offer, and how.
 *
 * Opens on the yes list, because that is the one to act on. The no list is
 * kept beside it rather than hidden: knowing who declined is what separates
 * a student who said no from one who has not opened the portal yet.
 */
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

  const rows = (data.answers || []).filter((a) => a.answer === side);
  const total = (data.yes || 0) + (data.no || 0);

  return (
    <div>
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, alignItems: 'center' }}>
        <button className={`mini-btn${side === 'yes' ? ' is-on' : ''}`} onClick={() => setSide('yes')}>
          Want to continue · {data.yes || 0}
        </button>
        <button className={`mini-btn${side === 'no' ? ' is-on' : ''}`} onClick={() => setSide('no')}>
          Not for now · {data.no || 0}
        </button>
        <span style={{ marginLeft: 'auto', fontSize: 12.5, color: 'var(--ink-faint)' }}>
          {total} answered so far
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="empty"><div>Nobody in this list yet.</div></div>
      ) : (
        <table className="tbl">
          <thead><tr><th>Student</th><th>Email</th><th>Answered</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.user_id}>
                <td style={{ fontWeight: 600 }}>{r.name}</td>
                <td style={{ color: 'var(--ink-soft)' }}>{r.email || '—'}</td>
                <td style={{ color: 'var(--ink-faint)', fontSize: 12.5 }}>
                  {new Date(Number(r.answered_at)).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
