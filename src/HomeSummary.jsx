import React, { useMemo } from 'react';

// The summary strip on a student's home: what they can get at, what they have
// logged, and how the live account is actually going.
//
// Every figure here is computed the same way Journal.jsx computes it — wins
// over all entries including breakeven, R averaged over all entries, percent
// summed. Two screens disagreeing about a student's win rate is worse than
// either screen not existing.

const LIVE = (e) => (e.trade_type || 'live') === 'live';

function aggregate(entries) {
  const n = entries.length;
  if (!n) return { trades: 0, winRate: 0, cumPct: 0, avgRR: 0 };
  let wins = 0; let cumPct = 0; let sumRR = 0;
  for (const e of entries) {
    if (e.outcome === 'win') wins++;
    cumPct += Number(e.pct) || 0;
    sumRR += Number(e.rr) || 0;
  }
  return {
    trades: n,
    winRate: Math.round((wins / n) * 100),
    cumPct: +cumPct.toFixed(2),
    avgRR: +(sumRR / n).toFixed(2),
  };
}

// Consecutive days up to today with at least one entry. Today not being logged
// yet doesn't break a streak — it's only broken by a day that has passed empty.
export function dayStreak(entries) {
  if (!entries.length) return 0;
  const days = new Set(entries.map((e) => new Date(Number(e.trade_date || e.created_at)).toISOString().slice(0, 10)));
  let streak = 0;
  const d = new Date();
  for (;;) {
    const key = d.toISOString().slice(0, 10);
    if (days.has(key)) { streak++; d.setDate(d.getDate() - 1); continue; }
    if (streak === 0 && key === new Date().toISOString().slice(0, 10)) { d.setDate(d.getDate() - 1); continue; }
    break;
  }
  return streak;
}

// Running total of percent, trade by trade. Not dated: trades are irregular, so
// a date axis would put a long flat line through a quiet fortnight and squash
// the week that mattered.
function cumulativeSeries(entries) {
  const sorted = [...entries].sort((a, b) => Number(a.trade_date) - Number(b.trade_date));
  let run = 0;
  return sorted.map((e) => { run += Number(e.pct) || 0; return +run.toFixed(2); });
}

// A sparkline, not a chart: no axes, no hover, because the figures it supports
// are printed beside it and the journal holds the real analytics. Sign carries
// the meaning as well as colour, so it still reads without colour.
function Spark({ points, up }) {
  if (points.length < 2) return null;
  const w = 132;
  const h = 34;
  const lo = Math.min(0, ...points);
  const hi = Math.max(0, ...points);
  const span = hi - lo || 1;
  const x = (i) => (i / (points.length - 1)) * (w - 2) + 1;
  const y = (v) => h - 2 - ((v - lo) / span) * (h - 4);
  const d = points.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const zero = y(0);
  const colour = up ? 'var(--green)' : 'var(--red)';

  return (
    <svg className="perf__spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" focusable="false">
      <line x1="0" y1={zero} x2={w} y2={zero} stroke="var(--line)" strokeWidth="1" />
      <path d={d} fill="none" stroke={colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(points.length - 1)} cy={y(points[points.length - 1])} r="2.5" fill={colour} />
    </svg>
  );
}

export function LivePerformance({ entries, onOpen }) {
  const live = useMemo(() => entries.filter(LIVE), [entries]);
  const s = useMemo(() => aggregate(live), [live]);
  const series = useMemo(() => cumulativeSeries(live), [live]);

  if (!live.length) {
    return (
      <section className="panel panel--quiet">
        <h2 className="panel__h">Live performance</h2>
        <p className="panel__empty">
          Nothing logged from a live account yet. Log your trades and this shows your
          win rate, average R and where your percentage is running.
        </p>
        <button className="btn ghost panel__act" onClick={onOpen}>Log your first trade</button>
      </section>
    );
  }

  const up = s.cumPct >= 0;
  return (
    <section className="panel">
      <h2 className="panel__h">Live performance</h2>
      <div className="perf">
        <div className="perf__lead">
          <div className={`perf__pct ${up ? 'is-up' : 'is-down'}`}>
            {up ? '+' : '−'}{Math.abs(s.cumPct).toFixed(2)}%
          </div>
          <div className="perf__lead-l">across {s.trades} live trade{s.trades !== 1 ? 's' : ''}</div>
        </div>
        <Spark points={series} up={up} />
        <dl className="perf__figs">
          <div><dt>Win rate</dt><dd>{s.winRate}%</dd></div>
          <div><dt>Average R</dt><dd>{s.avgRR.toFixed(2)}</dd></div>
        </dl>
      </div>
    </section>
  );
}

export function JournalSummary({ entries, onOpen }) {
  const liveN = entries.filter(LIVE).length;
  const backN = entries.length - liveN;
  const streak = dayStreak(entries);
  const last = entries.length
    ? new Date(Math.max(...entries.map((e) => Number(e.trade_date || e.created_at))))
    : null;

  return (
    <section className="panel">
      <div className="panel__top">
        <h2 className="panel__h">Journal</h2>
        <button className="linkish" onClick={onOpen}>Open the journal</button>
      </div>
      {entries.length === 0 ? (
        <p className="panel__empty">No entries yet. Logging every trade is how the rest of this becomes useful.</p>
      ) : (
        <dl className="jsum">
          <div><dt>Entries</dt><dd>{entries.length}</dd></div>
          <div><dt>Live</dt><dd>{liveN}</dd></div>
          <div><dt>Backtests</dt><dd>{backN}</dd></div>
          <div>
            <dt>Last entry</dt>
            <dd className="is-date">{last.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</dd>
          </div>
        </dl>
      )}
      {streak > 1 && <p className="panel__note">Logged {streak} days running.</p>}
    </section>
  );
}

// What the account actually carries. The course grid below already shows the
// courses; this names the things that have no course of their own — 1-to-1
// mentorship, and when the next subscription payment falls due.
export function AccessSummary({ user, courses, extraLevels, billing }) {
  const dueStr = billing?.paid_until ? new Date(billing.paid_until).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : null;
  const bits = [];
  if (courses.length) bits.push(`${courses.length} course${courses.length !== 1 ? 's' : ''}`);
  for (const label of extraLevels) bits.push(label);

  if (!bits.length) return null;
  return (
    <p className="access-line">
      <span>Your access: {bits.join(', ')}.</span>
      {billing?.active && (
        <span className={billing.status === 'overdue' ? 'access-line__due is-late' : 'access-line__due'}>
          {billing.status === 'overdue'
            ? 'Payment overdue'
            : dueStr ? `Next payment ${dueStr}` : `R${billing.fee} a month`}
        </span>
      )}
    </p>
  );
}

// Homework across every stage the student has. "Outstanding" counts anything
// never submitted or sent back, because from the student's side those are the
// same job: it still needs doing.
export function HomeworkSummary({ data, onOpen }) {
  const items = data?.homework || [];
  const subs = data?.submissions || [];
  if (!items.length) {
    return (
      <section className="panel">
        <h2 className="panel__h">Homework</h2>
        <p className="panel__empty">Nothing assigned for your stage right now.</p>
      </section>
    );
  }
  const latest = (hwId) => subs
    .filter((x) => x.homework_id === hwId)
    .sort((a, b) => Number(b.submitted_at) - Number(a.submitted_at))[0];

  let approved = 0; let waiting = 0; let outstanding = 0;
  for (const hw of items) {
    const st = latest(hw.id)?.status;
    if (st === 'approved') approved++;
    else if (st === 'submitted') waiting++;
    else outstanding++;
  }

  return (
    <section className="panel">
      <div className="panel__top">
        <h2 className="panel__h">Homework</h2>
        <button className="linkish" onClick={onOpen}>Open homework</button>
      </div>
      <dl className="jsum">
        <div><dt>Assigned</dt><dd>{items.length}</dd></div>
        {approved > 0 && <div><dt>Approved</dt><dd>{approved}</dd></div>}
        {waiting > 0 && <div><dt>With mentor</dt><dd>{waiting}</dd></div>}
        <div><dt>To do</dt><dd>{outstanding}</dd></div>
      </dl>
      {outstanding > 0 && (
        <p className="panel__note">
          {outstanding === 1 ? 'One assignment is waiting on you.' : `${outstanding} assignments are waiting on you.`}
        </p>
      )}
    </section>
  );
}

// Only rendered for students who have 1-to-1 access, so there is no need to
// explain the programme here — just the next session.
export function NextSession({ data, onOpen }) {
  const nowMs = Date.now();
  const next = (data?.bookings || [])
    .filter((b) => ['pending', 'approved'].includes(b.status) && Number(b.slot_at) > nowMs)
    .sort((a, b) => Number(a.slot_at) - Number(b.slot_at))[0];

  return (
    <section className="panel">
      <div className="panel__top">
        <h2 className="panel__h">Your next 1-to-1</h2>
        <button className="linkish" onClick={onOpen}>{next ? 'See the booking' : 'Book a session'}</button>
      </div>
      {next ? (
        <>
          <p className="next-when">
            {new Date(Number(next.slot_at)).toLocaleString(undefined, {
              weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
            })}
          </p>
          <p className="panel__note">
            {next.status === 'approved' ? 'Confirmed by your mentor.' : 'Waiting for your mentor to confirm.'}
          </p>
        </>
      ) : (
        <p className="panel__empty">Nothing booked. Sessions are yours to use — pick a slot that suits you.</p>
      )}
    </section>
  );
}
