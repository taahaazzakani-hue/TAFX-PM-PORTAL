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

export default function Leaderboard({ user }) {
  const [board, setBoard] = useState(null);
  const [period, setPeriod] = useState(null);
  const [err, setErr] = useState(null);
  const cd = useCountdown(period?.resets_at);

  useEffect(() => {
    callLeaderboard('backtest_leaderboard', { user_id: user.id })
      .then((d) => { setBoard(d.board || []); setPeriod(d.period || null); })
      // A failure must not look like a freshly reset board, which is also
      // empty — say so instead.
      .catch((e) => { setErr(String(e?.message || e) || 'Could not load'); setBoard([]); });
  }, [user.id]);

  if (!board) return <div className="spinner" />;

  const medal = (i) => `${i + 1}`;
  const me = board.find((r) => r.user_id === user.id);
  const myRank = me ? board.findIndex((r) => r.user_id === user.id) + 1 : null;

  return (
    <div>
      <div className="hero-card" style={{ marginBottom: 14 }}>
        <div className="eyebrow">Backtesting · {period?.label || 'This month'}</div>
        <h1 style={{ fontSize: 28 }}>Student Leaderboard</h1>
        <div className="meta">Ranked on the work you put in — how many backtests you log, how consistently, and how thoroughly you tag your confluences. Not on profit.</div>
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
              Rankings start fresh on the 1st. Your journal entries are never deleted — only the standings reset.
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

      {me && (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 16, borderColor: 'var(--gold)' }}>
          <div style={{ fontSize: 26, fontWeight: 800 }}>{medal(myRank - 1)}</div>
          <div style={{ flex: 1, minWidth: 160 }}>
            <div style={{ fontWeight: 700 }}>You’re #{myRank} of {board.length}</div>
            <div style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>
              {me.volume} backtest{me.volume !== 1 ? 's' : ''} · {me.activeDays} active day{me.activeDays !== 1 ? 's' : ''} · {me.streak}-day streak · {me.avgMarks ?? 0} avg confluences
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--gold)' }}>{me.effort}</div>
            <div style={{ fontSize: 11, color: 'var(--ink-faint)' }}>effort points</div>
          </div>
        </div>
      )}

      {board.length === 0 ? (
        <div className="empty">
          <div className="big serif">Be the first</div>
          <div>{err ? `The leaderboard could not be loaded (${err}). Refresh and try again.` : 'No backtests logged yet. Log one in your journal and you’ll appear here.'}</div>
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
          <table className="grid">
            <thead>
              <tr>
                <th>#</th><th>Student</th><th>Effort</th><th>Backtests</th><th>Active days</th><th>Streak</th><th>Avg confluences</th><th>Win rate</th>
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
                    <td style={{ fontWeight: 700, color: 'var(--gold)' }}>{r.effort}</td>
                    <td style={{ fontWeight: 600 }}>{r.volume}</td>
                    <td>{r.activeDays}</td>
                    <td>{r.streak > 0 ? r.streak : '—'}</td>
                    <td>{(r.avgMarks ?? 0).toFixed(1)}</td>
                    <td>{r.winRate}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p style={{ fontSize: 12, color: 'var(--ink-faint)', marginTop: 12, lineHeight: 1.6 }}>
        Effort points: each backtest = 10 · each day you backtested = 5 · each day of your current streak = 4 · average confluences per backtest = 6 each (capped at 5) · win rate adds a small tiebreak.
        Volume counts most — a big session in one day is never penalised. Tagging your confluences properly earns bonus points. Log honestly, including losers. Only backtests logged during {period?.label || 'this period'} count; the board resets when the countdown runs out (your entries stay).
      </p>
    </div>
  );
}
