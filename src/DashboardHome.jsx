import React, { useEffect, useMemo, useState } from 'react';
import { call } from './api.js';
import { lessonPlace, byOrder } from './lessonPlace.js';
import './dashboard.css';

// The student's home, shaped to answer three things on sight: what to play
// next, how far through they are, and where they stand against the room.
//
// Two figures from the design this was modelled on are deliberately not here.
// "Lessons this week" needs a time against each lesson watched, and the portal
// stores watched lessons as a bare list of ids with no times at all, so that
// number could only have been made up. A named level ladder ("Level 5, Elite")
// is a decision about what each stage is worth, which is the mentor's to make
// and not this file's — the standing line reports the real rank instead.

const firstName = (n) => (n || '').trim().split(/\s+/)[0] || 'there';

// The lesson to carry on with, and where it sits. A stage already under way
// comes first; otherwise the first stage with anything left in it.
export function nextUp({ courses, content, watched, courseProgress }) {
  const videos = content.videos || [];
  const sections = content.sections || [];
  const lessonsOf = (cid) => videos.filter((v) => v.course_id === cid && !v.parent_video_id);

  const started = courses.find((c) => { const p = courseProgress(c.id); return p > 0 && p < 100; });
  const course = started
    || courses.find((c) => lessonsOf(c.id).some((v) => !watched.has(v.id)))
    || courses[0];
  if (!course) return null;

  const all = lessonsOf(course.id).sort(byOrder);
  const video = all.find((v) => !watched.has(v.id)) || null;
  if (!video) return { course, video: null, done: all.length, total: all.length };

  // Module and lesson numbers come from the shared helper, so this page and
  // the lesson page always agree about which lesson is "lesson 7".
  const place = lessonPlace(video, sections, videos) || {};

  return {
    course,
    video,
    moduleNo: place.moduleNo || null,
    lessonNo: place.lessonNo || null,
    done: all.filter((v) => watched.has(v.id)).length,
    total: all.length,
  };
}

export function Greeting({ name, anythingLeft }) {
  return (
    <h1 className="greet">
      <span className="greet__hi">Hey {firstName(name)}.</span>
      <span className="greet__sub">{anythingLeft ? "Let's keep going." : 'You are all caught up.'}</span>
    </h1>
  );
}

// The one thing the page wants you to do. The image is the stage's own, and it
// is decoration, so it is marked as such for anyone on a screen reader.
export function ContinueCard({ up, image, onPlay }) {
  if (!up) return null;
  const { course, video, moduleNo, lessonNo } = up;

  if (!video) {
    return (
      <div className="cont cont--done">
        <div className="cont__body">
          <h2 className="cont__title">Every lesson in {course.title} is done</h2>
          <p className="cont__desc">Nothing left to watch here. Your other stages are below.</p>
        </div>
      </div>
    );
  }

  const where = [moduleNo ? `Module ${moduleNo}` : course.title, lessonNo ? `lesson ${lessonNo}` : null]
    .filter(Boolean).join(', ');

  return (
    <div className="cont">
      <img className="cont__img" src={image} alt="" aria-hidden="true" />
      <div className="cont__shade" />
      <div className="cont__body">
        <h2 className="cont__title">{video.title}</h2>
        {video.description && <p className="cont__desc">{video.description}</p>}
        <p className="cont__where">{where}</p>
        <button className="cont__play" onClick={() => onPlay(course.id, video)}>
          <span className="cont__play-dot" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>
          </span>
          <span>Play next lesson</span>
        </button>
      </div>
    </div>
  );
}

// Three figures, each one computed from something the portal actually records.
export function StatRow({ done, total, streak, hasJournal }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const left = Math.max(0, total - done);

  return (
    <div className="statrow">
      <div className="stat-cell">
        <div className="stat-cell__v">{pct}<span className="stat-cell__u">%</span></div>
        <div className="stat-cell__l">{done} of {total} lesson{total !== 1 ? 's' : ''} done</div>
        <div className="progress-bar stat-cell__bar"><span style={{ width: `${pct}%` }} /></div>
      </div>

      {hasJournal && (
        <div className="stat-cell">
          <div className="stat-cell__v">{streak ?? 0}<span className="stat-cell__u">days</span></div>
          <div className="stat-cell__l">journal streak</div>
        </div>
      )}

      <div className="stat-cell">
        <div className="stat-cell__v">{left}</div>
        <div className="stat-cell__l">lesson{left !== 1 ? 's' : ''} left</div>
      </div>
    </div>
  );
}

// Where the student sits on the backtesting board. The board ranks effort, not
// profit, so the wording says so — a student who reads "top 10%" as a trading
// result and sizes up accordingly has been misled by this panel.
export function StandingRow({ user, onOpen }) {
  const [state, setState] = useState(null);

  useEffect(() => {
    let live = true;
    call('backtest_leaderboard', { user_id: user.id })
      .then((d) => { if (live) setState({ board: d.board || [], period: d.period || null }); })
      .catch(() => { if (live) setState({ board: [], period: null }); });
    return () => { live = false; };
  }, [user.id]);

  const row = useMemo(() => {
    if (!state) return null;
    const i = state.board.findIndex((r) => r.user_id === user.id);
    return i < 0 ? { rank: null, total: state.board.length } : {
      rank: i + 1, total: state.board.length, effort: state.board[i].effort, streak: state.board[i].streak,
    };
  }, [state, user.id]);

  if (!row) return null;

  const period = state.period?.label || 'this month';

  if (!row.rank) {
    return (
      <div className="standing">
        <div>
          <div className="standing__h">Not on the board yet</div>
          <p className="standing__sub">Log a backtest in your journal and you will be ranked {period.toLowerCase()}.</p>
        </div>
        <button className="linkish standing__link" onClick={onOpen}>See the leaderboard</button>
      </div>
    );
  }

  const share = row.total ? Math.round((row.rank / row.total) * 100) : 100;
  const band = row.rank === 1 ? 'Top of the board' : `Top ${Math.max(1, share)}% for effort`;

  return (
    <div className="standing">
      <div className="standing__main">
        <div className="standing__h">{band}</div>
        <p className="standing__sub">
          {row.effort} effort points. You are #{row.rank} of {row.total} {period.toLowerCase()}, ranked on
          backtests logged — not on profit.
        </p>
        <div className="progress-bar standing__bar">
          <span style={{ width: `${Math.max(2, 100 - ((row.rank - 1) / Math.max(1, row.total)) * 100)}%` }} />
        </div>
      </div>
      <button className="linkish standing__link" onClick={onOpen}>See the leaderboard</button>
    </div>
  );
}

// ── The home panel ─────────────────────────────────────────────────────────
//
// Shaped from a reference layout: a hero that greets and summarises, a row of
// four figures, then what to carry on with beside what you last did.
//
// The reference had a single "Total P&L" tile. This portal cannot honestly
// show one. Journal amounts are logged in two currencies, which cannot be
// added together, and the overwhelming majority of entries are backtests —
// practice money. One number mixing those would read as trading results and
// would be wrong twice over, so money is reported split by kind and by
// currency, and backtests are named as backtests.

const MONEY_PREFIX = { ZAR: 'R', USD: '$' };
const signed = (n, cur) => {
  const p = MONEY_PREFIX[cur] || '';
  const v = Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
  return `${n < 0 ? '−' : '+'}${p}${v}`;
};

// Every figure the hero and the tiles show, computed in one pass so no two
// parts of the page can disagree.
export function journalStats(entries) {
  const list = entries || [];
  let wins = 0, losses = 0, breakeven = 0;
  const pots = new Map();   // "backtest|ZAR" -> running total

  for (const e of list) {
    if (e.outcome === 'win') wins++;
    else if (e.outcome === 'loss') losses++;
    else if (e.outcome === 'breakeven') breakeven++;

    const amt = Number(e.amount);
    if (Number.isFinite(amt)) {
      const key = `${e.trade_type === 'live' ? 'live' : 'backtest'}|${e.currency || 'ZAR'}`;
      pots.set(key, (pots.get(key) || 0) + amt);
    }
  }

  // Breakeven is left out of the denominator: a trade that neither won nor
  // lost is not a loss, and counting it as one understates every student.
  const decided = wins + losses;
  return {
    trades: list.length,
    wins, losses, breakeven,
    winRate: decided ? Math.round((wins / decided) * 100) : null,
    pots: [...pots.entries()]
      .map(([k, total]) => { const [kind, currency] = k.split('|'); return { kind, currency, total }; })
      .filter((p) => p.total !== 0)
      .sort((a, b) => Math.abs(b.total) - Math.abs(a.total)),
  };
}

const longDate = () => new Date().toLocaleDateString('en-GB', {
  weekday: 'long', day: 'numeric', month: 'long',
}).toUpperCase();

export function HeroPanel({ name, stats, onBrowse, onJournal, onTutorial }) {
  const s = stats;
  const line = !s || !s.trades
    ? 'Your journal is empty — log a trade and your numbers show up here.'
    : s.winRate === null
      ? `You've logged ${s.trades} ${s.trades === 1 ? 'entry' : 'entries'}.`
      : <>You've logged <strong>{s.trades} {s.trades === 1 ? 'entry' : 'entries'}</strong> at a {s.winRate}% win rate.</>;

  return (
    <section className="hero">
      <div className="hero__main">
        <p className="hero__eyebrow">Student portal · {longDate()}</p>
        <h1 className="hero__h">Welcome back, {firstName(name)}.</h1>
        <p className="hero__line">{line}</p>
        <div className="hero__btns">
          <button className="btn" onClick={onBrowse}>Browse courses</button>
          {onJournal && <button className="btn ghost" onClick={onJournal}>Open journal</button>}
          {onTutorial && <button className="btn ghost" onClick={onTutorial}>Tutorial</button>}
        </div>
      </div>

      {/* Only the money breakdown. The win rate is in the line above and the
          entry count is a tile below; repeating either here would just be the
          same number three times. */}
      {s && s.pots.length > 0 && (
        <aside className="hero__card">
          <p className="hero__card-h">Logged so far</p>
          <dl className="hero__rows">
            {s.pots.map((p) => (
              <div className="hero__row" key={`${p.kind}${p.currency}`}>
                <dt>{p.kind === 'live' ? 'Live' : 'Backtested'} · {p.currency}</dt>
                <dd className={p.total >= 0 ? 'is-up' : 'is-down'}>{signed(p.total, p.currency)}</dd>
              </div>
            ))}
          </dl>
          {onJournal && <button className="linkish hero__all" onClick={onJournal}>View all ↗</button>}
        </aside>
      )}
    </section>
  );
}

// Four figures, each from something the portal records. No tile is shown a
// value it cannot stand behind: a student with no journal gets a dash and a
// prompt, not a zero that looks like a result.
export function StatCards({ coursesStarted, coursesTotal, lessonsDone, lessonsTotal, stats }) {
  const left = Math.max(0, lessonsTotal - lessonsDone);
  const cards = [
    { k: 'c', v: coursesStarted, l: 'Stages started', s: `${coursesTotal} available`, icon: <IcBook /> },
    { k: 'l', v: lessonsDone, l: 'Lessons completed', s: left ? `${left} to go` : 'All done', icon: <IcTick /> },
    { k: 'j', v: stats ? stats.trades.toLocaleString('en-US') : '—', l: 'Journal entries',
      s: stats && stats.trades ? `${stats.wins.toLocaleString('en-US')} won, ${stats.losses.toLocaleString('en-US')} lost` : 'Nothing logged yet', icon: <IcBook /> },
    { k: 'w', v: stats && stats.winRate !== null ? `${stats.winRate}%` : '—', l: 'Win rate',
      s: stats && stats.winRate !== null ? 'Breakeven excluded' : 'Log a trade to see this', icon: <IcPct /> },
  ];
  return (
    <div className="scards">
      {cards.map((c) => (
        <div className="scard" key={c.k}>
          <div className="scard__top"><span className="scard__l">{c.l}</span><span className="scard__i">{c.icon}</span></div>
          <div className="scard__v">{c.v}</div>
          <div className="scard__s">{c.s}</div>
        </div>
      ))}
    </div>
  );
}

// What the student last did, newest first. Dated by the trade, not by when the
// row was written, because a backtest logged today may be a 2024 trade.
export function RecentActivity({ entries, onOpen }) {
  const rows = useMemo(() => [...(entries || [])]
    .sort((a, b) => Number(b.trade_date || b.created_at) - Number(a.trade_date || a.created_at))
    .slice(0, 5), [entries]);

  return (
    <aside className="recent">
      <div className="recent__h">
        <div><h3>Recent activity</h3><p>Your last entries</p></div>
      </div>
      {rows.length === 0 ? (
        <p className="recent__none">Nothing logged yet.</p>
      ) : (
        <ul className="recent__list">
          {rows.map((e) => {
            const amt = Number(e.amount);
            const dir = (e.direction || '').toLowerCase() === 'short' ? 'Short' : 'Long';
            return (
              <li key={e.id}>
                <span className={`recent__dot is-${e.outcome || 'breakeven'}`} aria-hidden="true" />
                <span className="recent__t">
                  {e.pair || 'Trade'} {dir}
                  {Number.isFinite(amt) && amt !== 0 && (
                    <span className={amt >= 0 ? 'is-up' : 'is-down'}> ({signed(amt, e.currency)})</span>
                  )}
                </span>
                <span className="recent__d">
                  {new Date(Number(e.trade_date || e.created_at)).toISOString().slice(0, 10)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {onOpen && <button className="linkish recent__all" onClick={onOpen}>Open journal ↗</button>}
    </aside>
  );
}

const IcBook = () => (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z" /><path d="M8 3v18" /></svg>);
const IcTick = () => (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m8.5 12.3 2.3 2.3 4.7-4.9" /></svg>);
const IcPct = () => (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 18 12-12" /><circle cx="7.5" cy="7.5" r="2" /><circle cx="16.5" cy="16.5" r="2" /></svg>);
