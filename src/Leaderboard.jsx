import React, { useEffect, useState } from 'react';
import { callLeaderboard } from './api';

/**
 * Backtest EFFORT leaderboard (student-facing).
 * Ranks on work put in — backtests logged, daily streak, days active —
 * with win rate as a small bonus. Deliberately NOT a profit ranking.
 */
function useCountdown(target) {
  const [left, setLeft] = useState(() => (target ? target - Date.now() : 0));
  useEffect(() => {
    if (!target) return;
    setLeft(target - Date.now());
    const iv = setInterval(() => setLeft(target - Date.now()), 1000);
    return () => clearInterval(iv);
  }, [target]);
  if (!target || left <= 0) return null;
  const d = Math.floor(left / 86400000);
  const h = Math.floor((left % 86400000) / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  const sec = Math.floor((left % 60000) / 1000);
  return { d, h, m, s: sec };
}

const GROUPS = [['bootcamp_beginner', 'Beginner'], ['bootcamp_advanced', 'Advanced']];

export default function Leaderboard({ user }) {
  const [boards, setBoards] = useState(null);
  const [period, setPeriod] = useState(null);
  const [err, setErr] = useState(null);
  // Open on the student's own group; a mentor, who is in neither, gets
  // Beginner and switches.
  const [group, setGroup] = useState(
    (user.levels || []).includes('bootcamp_advanced') ? 'bootcamp_advanced' : 'bootcamp_beginner',
  );
  const cd = useCountdown(period?.resets_at);

  useEffect(() => {
    callLeaderboard('backtest_leaderboard', { user_id: user.id })
      .then((d) => { setBoards(d.boards || {}); setPeriod(d.period || null); })
      // A failure must not look like an empty board — say so instead.
      .catch((e) => { setErr(String(e?.message || e) || 'Could not load'); setBoards({}); });
  }, [user.id]);

  if (!boards) return <div className="spinner" />;

  const board = boards[group] || [];
  const medal = (i) => `${i + 1}`;
  const me = board.find((r) => r.user_id === user.id);
  const myRank = me ? board.findIndex((r) => r.user_id === user.id) + 1 : null;

  return (
    <div>
      <div className="hero-card" style={{ marginBottom: 14 }}>
        <div className="eyebrow">{period?.label || 'Bootcamp'}</div>
        <h1 style={{ fontSize: 28 }}>Bootcamp Leaderboard</h1>
        <div className="meta">Homework marks come first. Lectures attended separates anyone level on marks, and reports filed separates anyone level on both. Beginner and Advanced are ranked separately.</div>
      </div>

      {cd && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
          background: 'rgba(31,95,191,.07)', border: '1px solid rgba(31,95,191,.28)',
          borderRadius: 12, padding: '12px 16px', marginBottom: 16,
        }}>
          <span style={{ fontSize: 18 }}>⏳</span>
          <div style={{ flex: 1, minWidth: 180 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Board resets in {cd.d}d {cd.h}h {cd.m}m {cd.s}s</div>
            <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
              Standings close at the end of the bootcamp. Nothing you have filed is deleted.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {[[cd.d, 'days'], [cd.h, 'hrs'], [cd.m, 'min'], [cd.s, 'sec']].map(([v, l]) => (
              <div key={l} style={{ textAlign: 'center', background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 8, padding: '6px 10px', minWidth: 46 }}>
                <div style={{ fontWeight: 800, fontSize: 16, fontVariantNumeric: 'tabular-nums' }}>{String(v).padStart(2, '0')}</div>
                <div style={{ fontSize: 9.5, color: 'var(--ink-faint)', textTransform: 'uppercase', letterSpacing: .5 }}>{l}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="admin-tabs" style={{ marginBottom: 16 }}>
        {GROUPS.map(([id, lbl]) => (
          <button key={id} className={group === id ? 'active' : ''} onClick={() => setGroup(id)}>
            {lbl} ({(boards[id] || []).length})
          </button>
        ))}
      </div>

      {me && (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 16, borderColor: 'var(--gold)' }}>
          <div style={{ fontSize: 26, fontWeight: 800 }}>{medal(myRank - 1)}</div>
          <div style={{ flex: 1, minWidth: 160 }}>
            <div style={{ fontWeight: 700 }}>You’re #{myRank} of {board.length}</div>
            <div style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>
              {me.marks} from {me.graded} marked homework{me.graded === 1 ? '' : 's'} · {me.attended}/{me.lectures} attended · {me.reports}/{me.lectures} reports
              {me.pending ? ` · ${me.pending} awaiting marking` : ''}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--gold)' }}>{me.marks}</div>
            <div style={{ fontSize: 11, color: 'var(--ink-faint)' }}>homework marks</div>
          </div>
        </div>
      )}

      {board.length === 0 ? (
        <div className="empty">
          <div className="big serif">Be the first</div>
          <div>{err ? `The leaderboard could not be loaded (${err}). Refresh and try again.` : 'No students in this group yet.'}</div>
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
          <table className="grid">
            <thead>
              <tr>
                <th>#</th><th>Student</th><th>Homework</th><th>Attended</th><th>Reports</th>
              </tr>
            </thead>
            <tbody>
              {board.map((r, i) => {
                const isMe = r.user_id === user.id;
                return (
                  <tr key={r.user_id} style={isMe ? { background: 'rgba(31,95,191,.06)' } : undefined}>
                    <td style={{ fontSize: 16 }}>{medal(i)}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 30, height: 30, borderRadius: '50%', overflow: 'hidden', background: 'var(--panel-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
                          {r.avatar_url
                            ? <img src={r.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            : <span style={{ fontFamily: 'var(--serif)', color: 'var(--ink-faint)', fontSize: 13 }}>{(r.name || '?')[0]}</span>}
                        </div>
                        <span style={{ fontWeight: isMe ? 700 : 600 }}>{r.name}{isMe ? ' (you)' : ''}</span>
                      </div>
                    </td>
                    <td style={{ fontWeight: 700, color: 'var(--gold)' }}>
                      {r.marks}
                      {r.pending ? <span style={{ fontSize: 11, color: 'var(--ink-faint)', fontWeight: 600 }}> +{r.pending} to mark</span> : null}
                    </td>
                    <td style={{ fontWeight: 600 }}>{r.attended}/{r.lectures}</td>
                    <td style={{ fontWeight: 600, color: r.reports < r.attended ? 'var(--gold)' : undefined }}>{r.reports}/{r.lectures}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p style={{ fontSize: 12, color: 'var(--ink-faint)', marginTop: 12, lineHeight: 1.6 }}>
Homework marks decide the order. Level on marks, whoever attended more lectures goes above; level on both, whoever filed more reports.
        Submitted homework scores nothing until it is marked, and work sent back to be redone scores nothing until you resubmit it and it is marked.
        Only lectures that have already happened are counted, so a class you have not had yet costs you nothing.
      </p>
    </div>
  );
}
