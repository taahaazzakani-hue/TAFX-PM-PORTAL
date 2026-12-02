import React, { useEffect, useMemo, useState } from 'react';
import { call } from './api.js';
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

const byOrder = (a, b) => (a.sort_order || 0) - (b.sort_order || 0);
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

  // A lesson can sit in a subfolder, so walk up for the module it belongs to.
  // The guard is for a parent chain that loops back on itself — bad data
  // shouldn't hang the page a student is waiting on.
  const topLevel = sections.filter((s) => s.course_id === course.id && !s.parent_id).sort(byOrder);
  let s = sections.find((x) => x.id === video.section_id);
  for (let hops = 0; s && s.parent_id && hops < 20; hops++) s = sections.find((x) => x.id === s.parent_id);

  const moduleNo = s ? topLevel.findIndex((x) => x.id === s.id) + 1 : 0;
  const inModule = videos
    .filter((v) => v.section_id === video.section_id && !v.parent_video_id).sort(byOrder);
  const lessonNo = inModule.findIndex((v) => v.id === video.id) + 1;

  return {
    course,
    video,
    moduleNo: moduleNo > 0 ? moduleNo : null,
    lessonNo: lessonNo > 0 ? lessonNo : null,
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
