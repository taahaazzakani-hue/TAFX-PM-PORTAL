import React, { useEffect, useRef, useState } from 'react';
import { DiscordGate, DiscordBanner } from './DiscordGate';
import { call, saveSession, refreshMe, callTimed } from './api.js';
import { FEE_OF } from './payinfo.js';
import { BankModal } from './PayInfo.jsx';
import { LOGO, TEACH1, TEACH2, TEACH3, TEACH4 } from './assets.js';
import Journal from './Journal.jsx';
import Homework from './Homework.jsx';
import BootcampOffer from './BootcampOffer.jsx';
import BootcampLocked from './BootcampLocked.jsx';
import Bookings from './Bookings.jsx';
import Broker from './Broker.jsx';
import { callGates, callBookings, callOffer } from './api.js';
import Profile from './Profile.jsx';
import RiskCalculator from './RiskCalculator.jsx';
import Charts from './Charts.jsx';
import ReplayShell from './ReplayShell.jsx';
import LectureReport from './LectureReport.jsx';
import Replay from './Replay.jsx';
import { IcGrid, IcBook, IcGem, IcJournal, IcClipboard, IcPercent, IcUser, IcSearch, IcChevron, IcTrophy, IcCalendar, IcTag, IcChart, IcVideo, IcTimer } from './Icons.jsx';
import Leaderboard from './Leaderboard.jsx';
import TimedRanges from './TimedRanges.jsx';
import { StripeCheckoutModal, STRIPE_PLANS } from './StripeCheckout.jsx';
import { WorkspaceLoading } from './PortalMotion.jsx';
import ForexHero from './ForexHero.jsx';
import { LivePerformance, JournalSummary, AccessSummary, HomeworkSummary, NextSession } from './HomeSummary.jsx';
import { ContinueCard, StandingRow, nextUp, HeroPanel, StatCards, RecentActivity, journalStats } from './DashboardHome.jsx';
import { lessonPlace, nextLesson } from './lessonPlace.js';

// Bunny hosts a player.js build that exposes playback rate over postMessage,
// so a speed control out here can really drive the player. Loaded on demand:
// a student on a PDF lesson should not fetch a video library.
const PLAYERJS_SRC = 'https://assets.mediadelivery.net/playerjs/playerjs-latest.min.js';
let playerjsPromise = null;
function loadPlayerjs() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.playerjs) return Promise.resolve(window.playerjs);
  if (!playerjsPromise) {
    playerjsPromise = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = PLAYERJS_SRC; el.async = true;
      el.onload = () => resolve(window.playerjs || null);
      el.onerror = reject;
      document.head.appendChild(el);
    }).catch(() => null);
  }
  return playerjsPromise;
}
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

const SaveIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <path d="M12 4v10m0 0l-4-4m4 4l4-4M5 19h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const extOf = (u) => (String(u || '').split('?')[0].match(/\.([a-z0-9]{1,6})$/i)?.[1] || 'FILE').toUpperCase();
import './lesson.css';
import './course.css';

/* Levels that show as a locked preview to students who don't own them, and
   which Stripe plan each one checks out against. Prices and labels come from
   STRIPE_PLANS so the portal can never show a figure Stripe won't charge. */
const PLAN_FOR_LEVEL = {
  beginner: 'private',
  intermediate: 'private',
  advanced2: 'private',
  tas: 'scalping',
};
const PREVIEW_LEVELS = Object.keys(PLAN_FOR_LEVEL);

/* One locked folder tile. Visible to everyone; opening it offers checkout. */
function LockedCourseCard({ course, lessons, onClick }) {
  const plan = STRIPE_PLANS[PLAN_FOR_LEVEL[course.level]];
  return (
    <div className={`course-card locked-card lv-${course.level}`} onClick={onClick}>
      <div className="cover">
        <img className="ph" src={HERO[course.id] || TEACH1} alt="" />
        <div className="logo-badge"><img src={LOGO} alt="TA" /></div>
        <div className="lock-pill">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <rect x="4.5" y="10" width="15" height="10" rx="2.5" fill="currentColor" />
          </svg>
          Locked
        </div>
      </div>
      <div className="body">
        <div className="ct">{course.title}</div>
        <div className="cm">{lessons} lesson{lessons !== 1 ? 's' : ''}</div>
        <div className="foot">
          <span className="pct">{plan ? `${plan.price} ${plan.period}` : 'Not enrolled'}</span>
          <span className="start">View →</span>
        </div>
      </div>
    </div>
  );
}

/* The offer shown when a locked folder is opened. */
function LockedCourseModal({ course, onClose, onBuy }) {
  const planKey = PLAN_FOR_LEVEL[course.level];
  const plan = STRIPE_PLANS[planKey];
  const monthly = plan?.period === 'per month';
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
        <div className="brk-eyebrow">Locked</div>
        <div className="serif" style={{ fontSize: 25, margin: '10px 0' }}>{course.title}</div>
        <p style={{ color: 'var(--ink-soft)', fontSize: 14, lineHeight: 1.75, maxWidth: 420, margin: '0 auto' }}>
          You can see this folder, but the lessons inside are locked until you
          join. Enrol below and it unlocks here straight away.
        </p>
        {plan && (
          <>
            <div style={{ fontSize: 26, fontWeight: 700, margin: '16px 0 4px' }}>{plan.price}</div>
            <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
              {monthly ? 'per month · cancel any time' : 'once-off · lifetime access'}
            </div>
          </>
        )}
        <div className="modal-actions" style={{ justifyContent: 'center', gap: 10 }}>
          {plan && (
            <button className="btn" style={{ width: 'auto', padding: '11px 24px' }}
              onClick={() => onBuy(planKey)}>
              {monthly ? `Join ${plan.name}` : 'Enrol Now'}
            </button>
          )}
          <button className="btn" style={{ width: 'auto', padding: '11px 24px', opacity: .6 }}
            onClick={onClose}>Not now</button>
        </div>
      </div>
    </div>
  );
}

const HERO ={ pm_original: TEACH1, pm_beginner: TEACH3, pm_intermediate: TEACH4, pm_advanced: TEACH2 };
const LEVEL_OF = { pm_original: 'original', pm_beginner: 'beginner', pm_intermediate: 'intermediate', pm_advanced: 'advanced', pm_advanced_2: 'advanced2' };
const initials = (n) => (n || '?').split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase();

function PlanNotice({ track, plan }) {
  const [showBank, setShowBank] = useState(false);
  if (!track || !track.active || track.status === 'ok' || track.status === 'none') return null;
  const label = plan === '1v1' ? '1v1 mentorship' : 'private mentorship';
  const fee = track.fee || FEE_OF(plan);
  const due = track.paid_until ? new Date(track.paid_until).toLocaleDateString() : '';
  const overdue = track.status === 'overdue';
  return (
    <div style={{
      borderRadius: 10, padding: '14px 18px', marginBottom: 12,
      background: overdue ? 'rgba(192,71,63,.1)' : 'rgba(31,95,191,.08)',
      border: `1px solid ${overdue ? 'rgba(192,71,63,.4)' : 'rgba(31,95,191,.3)'}`,
      display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap'
    }}>
      <span style={{ fontSize: 20 }}>{overdue ? '\u26A0\uFE0F' : '\uD83D\uDD14'}</span>
      <div style={{ flex: 1, minWidth: 200 }}>
        <div style={{ fontWeight: 600, color: overdue ? 'var(--red)' : 'var(--ink)' }}>
          {plan === '1v1' ? '1v1' : 'PM'} {overdue ? 'subscription overdue' : `subscription due ${track.daysLeft === 0 ? 'today' : `in ${track.daysLeft} day${track.daysLeft > 1 ? 's' : ''}`}`}
        </div>
        <div style={{ fontSize: 13, color: 'var(--ink-soft)' }}>
          Your R{fee} monthly {label} subscription {overdue ? `was due ${due}. Access stays limited until your EFT is received.` : `is due on ${due}. Pay by EFT to keep your access.`}
        </div>
      </div>
      <button className="btn" onClick={() => setShowBank(true)} style={{ flex: 'none' }}>
        How to pay
      </button>
      {showBank && <BankModal plan={plan} due={due} overdue={overdue} onClose={() => setShowBank(false)} />}
    </div>
  );
}

function BillingNotice({ billing, user }) {
  if (!billing) return null;
  return (
    <>
      <PlanNotice track={billing.pm} plan="pm" user={user} />
      <PlanNotice track={billing.v1v1} plan="1v1" user={user} />
    </>
  );
}

// Discord's OAuth consent screen redirects back to the portal's root with
// ?discord=linked or ?discord=error&reason=... (see discord-oauth-callback).
// Read it once, before React state exists, so a hard-reload landing here
// with a stale ?discord= param from history never re-triggers the notice.
function readDiscordReturn() {
  const params = new URLSearchParams(window.location.search);
  const discord = params.get('discord');
  if (!discord) return null;
  const reason = params.get('reason');
  window.history.replaceState({}, '', window.location.pathname);
  if (discord === 'linked') return { t: 'ok', m: 'Discord linked — your roles will sync shortly.' };
  return { t: 'err', m: `Couldn't link Discord${reason ? ` (${reason.replace(/_/g, ' ')})` : ''}. Please try again.` };
}

export default function Portal({ user: initialUser, onLogout, onUpdated }) {
  // The signed-in app is light; the sign-in page behind it is not. Set on
  // <html> rather than a wrapper so the page background and the scrollbars
  // follow too, and cleared on the way out so logging out returns to dark.
  useEffect(() => {
    document.documentElement.dataset.theme = 'light';
    return () => { delete document.documentElement.dataset.theme; };
  }, []);

  const [user, setUser] = useState(initialUser);
  const [content, setContent] = useState(null);
  const [discordReturn] = useState(readDiscordReturn);
  const [view, setView] = useState(() => (discordReturn ? 'profile' : 'dashboard'));
  const [activeCourse, setActiveCourse] = useState(null);
  const [offerOpen, setOfferOpen] = useState(false);
  // null until the server has said whether this student has answered the
  // Private Mentorship question. Unknown is treated as answered, so a slow
  // or failed call never traps anybody behind the box.
  const [offerAnswered, setOfferAnswered] = useState(true);
  const [activeVideo, setActiveVideo] = useState(null);
  const [watched, setWatched] = useState(new Set(initialUser.watched_videos || []));
  const [gate, setGate] = useState(null);   // content lock state for the open course

  // The Timed Ranges book is per student, so the portal asks the function who
  // has it rather than shipping a list of names in the bundle.
  const [timed, setTimed] = useState(null);
  const [navOpen, setNavOpen] = useState(false);
  const [pmOpen, setPmOpen] = useState(true);

  useEffect(() => {
    call('get_content').then((d) => {
      setContent(d);
      const accessible = (d.courses || []).filter((c) => (user.levels || []).includes(c.level));
      const mentee = (d.user?.levels || []).some((l) => ['beginner', 'intermediate', 'advanced', 'advanced2', '1v1'].includes(l));
      const open = mentee ? accessible
        : accessible.filter((c) => !['bootcamp_beginner', 'bootcamp_advanced'].includes(c.level));
      setActiveCourse((open[0] || accessible[0] || d.courses?.[0])?.id || null);
    }).catch(() => setContent({ courses: [], sections: [], videos: [], resources: [], confluences: [] }));
    refreshMe(user.id).then((u) => { if (u) { const merged = { ...user, ...u }; setUser(merged); saveSession(merged); } });

    // One-device enforcement: poll to see if another device took over this account.
    //
    // A student with multi_device set is exempt from the device half of it:
    // they may stay signed in on a phone and a laptop at once. The flag rides
    // along on the user row from login, and refresh_me doesn't return it, so
    // the merge above leaves it intact. Suspension and overdue billing still
    // sign them out — only the "another device" verdict is ignored.
    const checkSession = async () => {
      try {
        const r = await call('session_check', { user_id: user.id, session_token: user.session_token });
        if (r && r.valid === false && !(user.multi_device && r.reason === 'another_device')) {
          const msg = r.reason === 'another_device'
            ? 'You have been signed out because your account was opened on another device. Only one device can be signed in at a time.'
            : 'Your session has ended. Please sign in again.';
          alert(msg);
          onLogout();
        }
      } catch {}
    };
    const iv = setInterval(checkSession, 20000); // every 20s
    const onFocus = () => checkSession();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(iv); window.removeEventListener('focus', onFocus); };
  }, []);

  useEffect(() => {
    let live = true;
    callTimed('config', { user_id: user.id })
      .then((d) => { if (live) setTimed(d && d.enabled ? d : null); })
      .catch(() => { /* nothing else in the portal depends on this */ });
    return () => { live = false; };
  }, [user.id]);

  async function toggleWatched(videoId) {
    const isDone = watched.has(videoId);
    const next = new Set(watched);
    isDone ? next.delete(videoId) : next.add(videoId);
    setWatched(next);
    saveSession({ ...user, watched_videos: Array.from(next) });
    try { await call(isDone ? 'unprogress' : 'progress', { user_id: user.id, video_id: videoId }); } catch {}
  }

  // Must sit above the early return below — hooks cannot be conditional.
  const gateLevel = (() => {
    const cs = (content?.courses || []).filter((c) => (user.levels || []).includes(c.level) && c.level !== '1v1');
    return (cs.find((c) => c.id === activeCourse) || cs[0])?.level || null;
  })();
  useEffect(() => {
    if (!gateLevel) { setGate(null); return; }
    callGates('gate_state', { user_id: user.id, level: gateLevel })
      .then(setGate).catch(() => setGate(null));
  }, [gateLevel]);

  useEffect(() => {
    let live = true;
    callOffer('status', { user_id: user.id })
      .then((d) => { if (live && d && d.answer !== 'yes' && d.paying !== true) setOfferAnswered(false); })
      .catch(() => { /* leave the portal alone if this cannot be checked */ });
    return () => { live = false; };
  }, [user.id]);

  if (!content) return <WorkspaceLoading />;

  const myLevels = user.levels || [];
  const inBootcamp = myLevels.some((l) => l === 'bootcamp_beginner' || l === 'bootcamp_advanced');
  // The bootcamp has finished, and both its courses are now part of what a
  // private mentee gets. A mentee keeps the lessons; everyone else meets the
  // offer in their place. Judged on the course's level and the viewer's
  // stage rather than on who sat the bootcamp, so it stays right for anyone
  // added later.
  const PM_LEVELS = ['beginner', 'intermediate', 'advanced', 'advanced2', '1v1'];
  const isPrivateMentee = myLevels.some((l) => PM_LEVELS.includes(l));
  const isBootcampCourse = (c) =>
    !!c && ['bootcamp_beginner', 'bootcamp_advanced'].includes(c.level) && !isPrivateMentee;
  // Attendance is read from Discord voice presence, so an unlinked bootcamp
  // student reads as absent from every lecture they actually sat through.
  // Hold their lessons until they link. Non-bootcamp students are untouched.
  const needsDiscord = inBootcamp && !user.discord_user_id;
  // Live Charts is still being tested — only Taaha's own account sees it.
  // Widen this (or drop it) once it is ready for students.
  const CHARTS_TESTERS = ['smctaaha@gmail.com'];
  // Charts and the replay are open to the bootcamp as well as the testers.
  // Challenge mode inside the replay stays test-only: pm-challenge keeps its
  // own allowlist server-side, so it simply does not appear for anyone else.
  const canSeeCharts = CHARTS_TESTERS.includes((user.email || '').trim().toLowerCase()) || inBootcamp;
  // An archived course keeps its content, its students and their progress —
  // it simply stops being offered. Hidden from students, still editable in
  // Admin, and reversible by clearing the flag.
  const courses = (content.courses || [])
    .filter((c) => myLevels.includes(c.level) && c.level !== '1v1' && !c.archived);
  // Courses shown to everyone as a locked preview. Enrolment is what unlocks
  // them, so they stay visible — a student cannot want something invisible.
  // Every level that can be bought self-serve previews; '1v1' is booked, not
  // bought, and 'original'/'advanced' are sold off-portal, so they stay hidden.
  const previewCourses = (content.courses || [])
    .filter((c) => PREVIEW_LEVELS.includes(c.level) && !myLevels.includes(c.level) && !c.archived);
  const originalCourse = courses.find((c) => c.level === 'original');
  const pmCourses = courses.filter((c) => c.level !== 'original');
  const pmPreview = previewCourses.filter((c) => c.level !== 'tas');
  // Bootcamp students get the run of the portal: they are here for two weeks
  // and the plan leans on the journal, the leaderboard and the replay, so
  // gating those behind the ordinary stages would have left them unable to do
  // the work they have been set.
  const hasJournal = ['beginner', 'intermediate', 'advanced', 'advanced2', '1v1'].some((l) => myLevels.includes(l)) || inBootcamp;
  // Homework closed with the bootcamp: a bootcamp level on its own no longer
  // opens it, though the ordinary stages keep theirs. A student who holds both
  // still has homework through the stage, which is right — that is the course
  // they are paying for.
  const hasHomework = ['beginner', 'intermediate', 'advanced', 'advanced2'].some((l) => myLevels.includes(l));
  const course = courses.find((c) => c.id === activeCourse) || courses[0];

  function openCourse(cid, video) {
    const target = courses.find((c) => c.id === cid);
    if (isBootcampCourse(target)) { setOfferOpen(true); return; }
    setActiveCourse(cid); setView('learn'); setActiveVideo(video || null);
  }

  // Until a student says yes, the next thing they touch opens the question
  // again. Saying no closes it for that click and nothing more, which is the
  // behaviour asked for: keep asking until they are in. Students who are
  // already paying never reach this at all.
  function guard(e) {
    if (offerAnswered || offerOpen) return;
    e.preventDefault();
    e.stopPropagation();
    setOfferOpen(true);
  }

  const courseSections = (content.sections || []).filter((s) => s.course_id === course?.id);
  const courseVideos = (content.videos || []).filter((v) => v.course_id === course?.id);

  const courseProgress = (cid) => {
    const vids = (content.videos || []).filter((v) => v.course_id === cid);
    if (!vids.length) return 0;
    return Math.round((vids.filter((v) => watched.has(v.id)).length / vids.length) * 100);
  };

  const NavItem = ({ id, icon, label }) => (
    <div className="nav-course"><div className={`row ${view === id ? 'active' : ''}`} onClick={() => { setView(id); setActiveVideo(null); setNavOpen(false); }}>{icon} {label}</div></div>
  );

  return (
    <div className="shell" onClickCapture={guard}>
      <div className={`overlay-menu ${navOpen ? 'show' : ''}`} onClick={() => setNavOpen(false)} />
      <aside className={`sidebar ${navOpen ? 'open' : ''}`}>
        <div className="sb-head">
          <div className="sb-brand">
            <img src={LOGO} alt="TA" />
            <div><div className="t">TaahaFX</div><div className="s">Portal</div></div>
          </div>
        </div>
        <div className="sb-body">
          <NavItem id="dashboard" icon={<IcGrid />} label="Dashboard" />
          <div className="sb-section-label">Learning</div>
          {originalCourse && (
            <div className="nav-course">
              <div className={`row ${view === 'learn' && activeCourse === originalCourse.id ? 'active' : ''}`}
                onClick={() => { openCourse(originalCourse.id); setNavOpen(false); }}>
                <IcBook /> {originalCourse.title}
                <span className="prog-mini">{courseProgress(originalCourse.id)}%</span>
              </div>
            </div>
          )}
          <div className="nav-course">
            <div className={`row ${view === 'pm' ? 'active' : ''}`} style={{ fontWeight: 600 }}
              onClick={() => { setView('pm'); setPmOpen(true); setActiveVideo(null); setNavOpen(false); }}>
              <IcGem /> Private Mentorship
              <span onClick={(e) => { e.stopPropagation(); setPmOpen(!pmOpen); }} style={{ marginLeft: 'auto', display: 'flex', padding: '2px 4px' }}>
                <IcChevron open={pmOpen} />
              </span>
            </div>
          </div>
          {pmOpen && (
            <div style={{ marginLeft: 14, borderLeft: '1px solid var(--line)', paddingLeft: 6 }}>
              {pmCourses.length === 0 && pmPreview.length === 0 && <div style={{ padding: '4px 12px', fontSize: 13, color: 'var(--ink-faint)' }}>No stages assigned yet.</div>}
              {pmPreview.map((c) => (
                <div key={c.id} className="nav-course">
                  <div className="row" style={{ opacity: .62 }}
                    onClick={() => { setView('pm'); setActiveVideo(null); setNavOpen(false); }}>
                    <span className={`stage-dot dot-${c.level}`} />{c.title}
                    <span className="prog-mini">Locked</span>
                  </div>
                </div>
              ))}
              {pmCourses.map((c) => (
                <div key={c.id} className="nav-course">
                  <div className={`row lv-${c.level} ${view === 'learn' && activeCourse === c.id ? 'active' : ''}`}
                    onClick={() => { openCourse(c.id); setNavOpen(false); }}>
                    <span className={`stage-dot dot-${c.level}`} />{c.title}
                    <span className="prog-mini">{courseProgress(c.id)}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
          {canSeeCharts && <NavItem id="charts" icon={<IcChart />} label="Live Charts" />}
          {canSeeCharts && <NavItem id="replay" icon={<IcVideo />} label="Bar Replay" />}
          {hasJournal && <NavItem id="journal" icon={<IcJournal />} label="Journal" />}
          {hasJournal && <NavItem id="leaderboard" icon={<IcTrophy />} label="Student Leaderboard" />}
          {timed && <NavItem id="timed" icon={<IcTimer />} label="Timed Ranges" />}
          {hasHomework && <NavItem id="homework" icon={<IcClipboard />} label="Homework" />}
          {inBootcamp && <NavItem id="report" icon={<IcClipboard />} label="Lecture Report" />}
          <NavItem id="bookings" icon={<IcCalendar />} label="Book a 1v1" />
          <NavItem id="broker" icon={<IcTag />} label="Recommended Broker" />
          <NavItem id="calculator" icon={<IcPercent />} label="Risk Management" />
          <div className="sb-section-label">Account</div>
          <NavItem id="profile" icon={<IcUser />} label="Profile" />
        </div>
        <div className="sb-foot">
          <div className="user-chip">
            <div className="avatar">{user.avatar_url ? <img src={user.avatar_url} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} /> : initials(user.name)}</div>
            <div className="meta"><div className="n">{user.name}</div><div className="e">{user.email}</div></div>
          </div>
          <button className="btn ghost" style={{ marginTop: 8 }} onClick={onLogout}>Sign out</button>
        </div>
      </aside>

      <main className="main">
        <div className="topbar">
          <button className="burger" onClick={() => setNavOpen(true)}>☰</button>
          <h2>{view === 'dashboard' ? 'Home' : view === 'pm' ? 'Private Mentorship' : view === 'learn' ? (activeVideo ? 'Lesson' : course?.title || 'Learning') : view === 'leaderboard' ? 'Student Leaderboard' : view === 'journal' ? 'Trading Journal' : view === 'timed' ? (timed?.label || 'Timed Ranges') : view === 'homework' ? 'Homework' : view === 'calculator' ? 'Risk Management' : view === 'bookings' ? 'Book a 1v1' : view === 'report' ? 'Lecture Report' : view === 'charts' ? 'Live Charts' : view === 'replay' ? 'Bar Replay' : view === 'broker' ? 'Recommended Broker' : 'Profile'}</h2>
        </div>
        <div className="content">
          <BillingNotice billing={user.billing} user={user} />
          {needsDiscord && <DiscordBanner user={user} />}
          {offerOpen && (
            <BootcampOffer user={user}
              onAnswered={() => setOfferAnswered(true)}
              onClose={() => setOfferOpen(false)}
              onOpenPM={() => { setOfferOpen(false); setView('pm'); setActiveVideo(null); }} />
          )}
          {view === 'dashboard' && (
            <Dashboard user={user} courses={courses} previewCourses={previewCourses} content={content} courseProgress={courseProgress}
              onOpenCourse={openCourse}
              onGoJournal={() => { setView('journal'); setActiveVideo(null); }}
              onGoHomework={() => { setView('homework'); setActiveVideo(null); }}
              onGoBookings={() => { setView('bookings'); setActiveVideo(null); }}
              onGoLeaderboard={() => { setView('leaderboard'); setActiveVideo(null); }}
              hasJournal={hasJournal} hasHomework={hasHomework} />
          )}
          {view === 'pm' && (
            <PMHome user={user} courses={pmCourses} previewCourses={previewCourses} content={content} courseProgress={courseProgress}
              onOpenCourse={openCourse} />
          )}
          {view === 'journal' && hasJournal && <Journal user={user} confluences={content.confluences} />}
          {view === 'leaderboard' && hasJournal && <Leaderboard user={user} />}
          {view === 'timed' && timed && <TimedRanges user={user} />}
          {view === 'homework' && hasHomework && <Homework user={user} />}
          {view === 'calculator' && <RiskCalculator />}
          {view === 'charts' && canSeeCharts && <Charts user={user} />}
          {view === 'replay' && canSeeCharts && <ReplayShell user={user} canChallenge={canSeeCharts} />}
          {view === 'report' && inBootcamp && <LectureReport user={user} />}
          {view === 'bookings' && <Bookings user={user} onLeave={() => setView('dashboard')} />}
          {view === 'broker' && <Broker />}
          {view === 'profile' && <Profile user={user} initialNotice={discordReturn} onUpdated={(u) => { const merged = { ...user, ...u }; setUser(merged); onUpdated && onUpdated(merged); }} />}
          {view === 'learn' && (
            courses.length === 0 ? (
              <div className="empty"><div className="big serif">Welcome</div><div>Your mentor hasn't assigned a stage to your account yet. You'll see your courses here once they do.</div></div>
            ) : isBootcampCourse(course) ? (
              <BootcampLocked onOpen={() => setOfferOpen(true)} />
            ) : activeVideo && needsDiscord ? (
              <DiscordGate user={user} onBack={() => setActiveVideo(null)} />
            ) : activeVideo ? (
              <VideoView video={activeVideo}
                resources={(content.resources || []).filter((r) => r.section_id === activeVideo.section_id)}
                sections={courseSections} videos={courseVideos} watched={watched} onOpen={setActiveVideo}
                done={watched.has(activeVideo.id)} onBack={() => setActiveVideo(null)} onToggle={() => toggleWatched(activeVideo.id)} />
            ) : (
              <CourseView course={course} sections={courseSections} videos={courseVideos} gate={gate} onGoHomework={() => setView('homework')}
                resources={(content.resources || []).filter((r) => r.course_id === course?.id)}
                watched={watched} progress={courseProgress(course?.id)} onOpen={setActiveVideo} />
            )
          )}
        </div>
      </main>
    </div>
  );
}

function PMHome({ user, courses, previewCourses = [], content, courseProgress, onOpenCourse }) {
  const [locked, setLocked] = useState(null);   // preview course the student tapped
  const [buying, setBuying] = useState(null);   // plan key the student is checking out
  const lessonsIn = (cid) => (content.videos || []).filter((v) => v.course_id === cid).length;
  const mainIn = (cid) => (content.videos || []).filter((v) => v.course_id === cid && !v.parent_video_id);
  const doneIn = (cid) => { const w = new Set(user.watched_videos || []); return mainIn(cid).filter((v) => w.has(v.id)).length; };
  return (
    <div>
      <ForexHero heading={<>Private Mentorship</>}>
        <div className="meta">
          {courses.length === 1 ? 'One stage is open to you' : `${courses.length} stages are open to you`}, mentored by Taaha Azzakani.
        </div>
      </ForexHero>
      {courses.length === 0 && previewCourses.length === 0 ? (
        <div className="empty"><div className="big serif">No stages yet</div><div>Your mentor hasn't assigned a mentorship stage to your account yet. Your levels will appear here once they do.</div></div>
      ) : (
        <div className="dash-grid">
          {courses.map((c, i) => {
            const pct = courseProgress(c.id);
            const n = mainIn(c.id).length;
            const done = doneIn(c.id);
            return (
              <div className={`course-card lv-${c.level}`} key={c.id} onClick={() => onOpenCourse(c.id)}>
                <div className="cover">
                  <img className="ph" src={HERO[c.id] || TEACH1} alt="" />
                  <div className="logo-badge"><img src={LOGO} alt="TA" /></div>
                </div>
                <div className="body">
                  <div className="ct">{c.title}</div>
                  <div className="cardfoot">
                    <span>Stage {i + 1}</span>
                    <span className={`cardfoot__state${done === n && n > 0 ? ' is-done' : ''}`}>
                      {n === 0 ? 'No lessons yet' : done === n ? 'Done' : `${done} of ${n} lessons`}
                    </span>
                  </div>
                  <div className="cp"><div className="progress-bar" style={{ marginTop: 0 }}><span className={pct === 100 ? 'course-progress--complete' : undefined} style={{ width: `${pct}%` }} /></div></div>
                </div>
              </div>
            );
          })}

          {previewCourses.map((c) => (
            <LockedCourseCard key={c.id} course={c} lessons={lessonsIn(c.id)} onClick={() => setLocked(c)} />
          ))}
        </div>
      )}

      {locked && (
        <LockedCourseModal course={locked} onClose={() => setLocked(null)}
          onBuy={(planKey) => { setBuying(planKey); setLocked(null); }} />
      )}

      {buying && (
        <StripeCheckoutModal planKey={buying} email={user?.email} onClose={() => setBuying(null)} />
      )}
    </div>
  );
}

function Dashboard({ user, courses, previewCourses = [], content, courseProgress, onOpenCourse, onGoJournal, onGoHomework, onGoBookings, onGoLeaderboard, hasJournal, hasHomework }) {
  const [q, setQ] = useState('');
  const [locked, setLocked] = useState(null);
  const [buying, setBuying] = useState(null);
  const [journal, setJournal] = useState(null);   // null until loaded, [] when empty
  const [homework, setHomework] = useState(null);
  const [bookings, setBookings] = useState(null);
  const has1v1 = (user.levels || []).includes('1v1');
  const billing = user.billing;
  const dueStr = billing?.paid_until ? new Date(billing.paid_until).toLocaleDateString() : null;
  const lessonsIn = (cid) => (content.videos || []).filter((v) => v.course_id === cid).length;
  const mainIn = (cid) => (content.videos || []).filter((v) => v.course_id === cid && !v.parent_video_id);
  const doneIn = (cid) => { const w = new Set(user.watched_videos || []); return mainIn(cid).filter((v) => w.has(v.id)).length; };

  // The home page summarises the rest of the portal, so it has to read it.
  // Each panel fails on its own: a request that breaks leaves its panel out
  // rather than taking the page down. Bookings are only fetched for students
  // who have 1-to-1 access, since for everyone else the answer is always none.
  useEffect(() => {
    let live = true;
    call('journal_list', { user_id: user.id })
      .then((d) => { if (live) setJournal(Array.isArray(d?.entries) ? d.entries : []); })
      .catch(() => { if (live) setJournal([]); });
    call('homework_list', { user_id: user.id })
      .then((d) => { if (live) setHomework(d || {}); })
      .catch(() => { if (live) setHomework({}); });
    if (has1v1) {
      callBookings('booking_list', { user_id: user.id })
        .then((d) => { if (live) setBookings(d || {}); })
        .catch(() => { if (live) setBookings({}); });
    }
    return () => { live = false; };
  }, [user.id, has1v1]);

  // Access the student holds that has no course tile of its own.
  const extraLevels = [];
  if ((user.levels || []).includes('1v1')) extraLevels.push('1-to-1 mentorship');
  const match = (c) => c.title.toLowerCase().includes(q.trim().toLowerCase());
  const shown = q.trim() ? courses.filter(match) : courses;
  const shownLocked = q.trim() ? previewCourses.filter(match) : previewCourses;

  // Progress across every stage the student can actually open, which is what
  // the figures below report — not one stage's progress dressed up as all of it.
  const watchedSet = new Set(user.watched_videos || []);
  const up = nextUp({ courses, content, watched: watchedSet, courseProgress });
  const allLessons = courses.flatMap((c) =>
    (content.videos || []).filter((v) => v.course_id === c.id && !v.parent_video_id));
  const doneAll = allLessons.filter((v) => watchedSet.has(v.id)).length;
  const jstats = journal ? journalStats(journal) : null;

  return (
    <div>
      <HeroPanel
        name={user.name}
        stats={jstats}
        onBrowse={() => document.getElementById('stages')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        onJournal={hasJournal ? onGoJournal : null}
      />

      <StatCards
        coursesStarted={courses.filter((c) => courseProgress(c.id) > 0).length}
        coursesTotal={courses.length + previewCourses.length}
        lessonsDone={doneAll}
        lessonsTotal={allLessons.length}
        stats={jstats}
      />

      <div className="home-split">
        <ContinueCard up={up} image={HERO[up?.course?.id] || TEACH1} onPlay={onOpenCourse} />
        {hasJournal && <RecentActivity entries={journal} onOpen={onGoJournal} />}
      </div>

      {hasJournal && <StandingRow user={user} onOpen={onGoLeaderboard} />}

      <div className="home-sec-row" id="stages">
        <h2>Your stages</h2>
      </div>

      {/* Searching three courses is furniture. It earns its place once the
          list is long enough to scan badly. */}
      {courses.length + previewCourses.length >= 8 && (
        <div className="course-search">
          <IcSearch />
          <input className="course-search__input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search courses…" />
        </div>
      )}


      {shown.length === 0 && shownLocked.length === 0 ? (
        <div className="empty"><div className="big serif">{q ? 'No matches' : 'Welcome'}</div><div>{q ? `No courses match “${q}”.` : "Your mentor hasn't assigned a stage to your account yet. Your courses will appear here once they do."}</div></div>
      ) : (
        <div className="dash-grid">
          {shown.map((c, i) => {
            const pct = courseProgress(c.id);
            const n = mainIn(c.id).length;
            const done = doneIn(c.id);
            return (
              <div className={`course-card lv-${c.level}`} key={c.id} onClick={() => onOpenCourse(c.id)}>
                <div className="cover">
                  <img className="ph" src={HERO[c.id] || TEACH1} alt="" />
                  <div className="logo-badge"><img src={LOGO} alt="TA" /></div>
                </div>
                <div className="body">
                  <div className="ct">{c.title}</div>
                  <div className="cardfoot">
                    <span>Stage {i + 1}</span>
                    <span className={`cardfoot__state${done === n && n > 0 ? ' is-done' : ''}`}>
                      {n === 0 ? 'No lessons yet' : done === n ? 'Done' : `${done} of ${n} lessons`}
                    </span>
                  </div>
                  <div className="cp"><div className="progress-bar" style={{ marginTop: 0 }}><span className={pct === 100 ? 'course-progress--complete' : undefined} style={{ width: `${pct}%` }} /></div></div>
                </div>
              </div>
            );
          })}

          {shownLocked.map((c) => (
            <LockedCourseCard key={c.id} course={c} lessons={lessonsIn(c.id)} onClick={() => setLocked(c)} />
          ))}
        </div>
      )}

      {/* Everything below the courses is a read on where the student stands:
          what to carry on with, how the live account is going, what is in the
          journal, what is owed, and when they next sit with their mentor. */}
      <div className="home-summary">
        <h2 className="home-sec">Where you are</h2>

        <AccessSummary user={user} courses={courses} extraLevels={extraLevels} billing={billing} />

        <div className="home-panels">
          {journal && <LivePerformance entries={journal} onOpen={onGoJournal} />}
          {journal && <JournalSummary entries={journal} onOpen={onGoJournal} />}
          {hasHomework && homework && <HomeworkSummary data={homework} onOpen={onGoHomework} />}
          {has1v1 && bookings && <NextSession data={bookings} onOpen={onGoBookings} />}
        </div>
      </div>

      {locked && (
        <LockedCourseModal course={locked} onClose={() => setLocked(null)}
          onBuy={(planKey) => { setBuying(planKey); setLocked(null); }} />
      )}
      {buying && (
        <StripeCheckoutModal planKey={buying} email={user?.email} onClose={() => setBuying(null)} />
      )}
    </div>
  );
}

function CourseView({ course, sections, videos, resources, watched, progress, onOpen, gate, onGoHomework }) {
  // A section is locked when the level is gated, the student has not been
  // approved yet, and the section is not on the open list.
  const locked = (sid) => !!(gate?.gated && !gate.unlocked && !(gate.open_sections || []).includes(sid));
  const [open, setOpen] = useState({});
  const topLevel = (sections || []).filter((s) => !s.parent_id);
  useEffect(() => { if (topLevel.length) setOpen({ [topLevel[0].id]: true }); }, [course?.id]);
  const toggle = (id) => setOpen((o) => ({ ...o, [id]: !o[id] }));

  const mainVideosIn = (sid) => videos.filter((v) => v.section_id === sid && !v.parent_video_id).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const subVideosOf = (vid) => videos.filter((v) => v.parent_video_id === vid).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const subfoldersOf = (fid) => (sections || []).filter((s) => s.parent_id === fid).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

  const LessonRow = ({ v, depth = 0, n }) => {
    const subs = subVideosOf(v.id);
    const done = watched.has(v.id);
    const isPdf = (v.lesson_type || 'video') === 'pdf';
    return (
      <>
        <div className={`csr${done ? ' is-done' : ''}`} style={{ paddingLeft: 16 + depth * 20 }} onClick={() => onOpen(v)}>
          <span className="csr__n">{done ? '✓' : (n != null ? String(n).padStart(2, '0') : '·')}</span>
          <span className="csr__t">{v.title}</span>
          <span className="csr__meta">
            {isPdf && <span className="pill">PDF</span>}
            {!isPdf && v.pdf_url && <span className="pill pdf">{extOf(v.pdf_url)}</span>}
            {subs.length > 0 && <span className="pill">{subs.length} part{subs.length > 1 ? 's' : ''}</span>}
            <span className="csr__go">{isPdf ? 'Read' : 'Watch'}</span>
          </span>
        </div>
        {subs.map((sub, i) => <LessonRow key={sub.id} v={sub} depth={depth + 1} n={i + 1} />)}
      </>
    );
  };

  const LockedNotice = ({ title }) => {
    // A section can be locked for two unrelated reasons. One is the backtest
    // assignment, which the student unlocks by doing the work — so the notice
    // shows the windows, the count and a way into the assignment. The other is
    // that the section simply is not part of what they have access to. Showing
    // them an assignment there would be pointing at a door with no handle:
    // nothing they do makes it open.
    const isAccess = gate?.reason === 'access';
    return (
      <div className="card" style={{ opacity: .96 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0, color: 'var(--ink-faint)' }}>{title}</h3>
          <span className="status-tag s-pending" style={{ marginLeft: 'auto' }}>
            {isAccess ? 'Not included' : 'Locked'}
          </span>
        </div>
        <p style={{ color: 'var(--ink-soft)', fontSize: 13.5, marginTop: 8 }}>
          {isAccess
            ? (gate?.locked_message || 'This part of the stage is not included in your access.')
            : gate?.not_yet_open
              ? `The TA Model backtest assignment opens ${gate.starts_label || 'soon'}. Everyone starts from zero — only backtests logged from then count.`
              : (gate?.locked_message || 'Complete the assignment to unlock this section.')}
        </p>
        {!isAccess && !gate?.not_yet_open && (gate?.weekends || []).length > 0 && (
          <>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
              {gate.weekends.map((w) => (
                <span key={w.n} className="status-tag" title={w.label} style={{
                  border: '1px solid var(--line)',
                  color: w.state === 'complete' ? 'var(--green)'
                    : w.state === 'missed' ? 'var(--red)'
                    : w.state === 'open' ? 'var(--gold)' : 'var(--ink-faint)',
                  fontWeight: w.state === 'open' ? 700 : 500,
                }}>
                  {w.state === 'complete' ? '\u2713 ' : w.state === 'missed' ? '\u2717 ' : ''}W{w.n} {w.done}/{w.target}
                </span>
              ))}
            </div>
            <p style={{ fontSize: 13, color: 'var(--gold-soft)', marginTop: 8, fontWeight: 600 }}>
              {gate.weekends_complete} of {gate.weekends_total} complete
            </p>
            {gate.current_weekend && (
              <p style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 4 }}>
                {gate.current_weekend.state === 'open'
                  ? `Weekend ${gate.current_weekend.n} is open \u2014 ${gate.current_weekend.remaining} more to go. Closes ${gate.current_weekend.label}.`
                  : `Weekend ${gate.current_weekend.n} opens ${gate.current_weekend.label}. Backtests only count inside that window.`}
              </p>
            )}
            <p style={{ fontSize: 12.5, color: 'var(--ink-faint)', marginTop: 4 }}>
              Unlocks at {gate?.required || 40} — {gate?.backtests_logged || 0} logged, {gate?.weekends_complete || 0} of {gate?.weekends_total || 4} weekends complete.
            </p>
          </>
        )}
        {isAccess ? null : gate?.not_yet_open ? (
          <p style={{ fontSize: 12.5, color: 'var(--gold-soft)', marginTop: 6 }}>
            Use the time until then to watch THE TA MODEL videos.
          </p>
        ) : gate?.submission_status === 'submitted' ? (
          <p style={{ fontSize: 12.5, color: 'var(--gold-soft)', marginTop: 6 }}>
            Your assignment is with Taaha for review.
          </p>
        ) : (
          <button className="btn" style={{ width: 'auto', padding: '10px 18px', marginTop: 12 }} onClick={onGoHomework}>
            Open the assignment
          </button>
        )}
      </div>
    );
  };

  // Every lesson under a section, however deep, so a folder's count reflects
  // what is actually inside it rather than only its direct children.
  const allUnder = (sid) => {
    const out = videos.filter((v) => v.section_id === sid);
    for (const sub of subfoldersOf(sid)) out.push(...allUnder(sub.id));
    return out;
  };

  // One component for every section, at any depth. It used to be two: a folder
  // rendered its children as leaf sections, so anything three levels down —
  // Core Concepts › Breakdowns › July — simply never rendered, and its videos
  // were invisible on this page while still existing in the course.
  const VideoSection = ({ s, nested, depth = 0 }) => {
    const vids = mainVideosIn(s.id);
    const subs = subfoldersOf(s.id);
    const res = resources.filter((r) => r.section_id === s.id);
    const under = allUnder(s.id);
    const doneCount = under.filter((v) => watched.has(v.id)).length;
    const isOpen = !!open[s.id];
    return (
      <div className={`cs${nested ? ' cs--sub' : ''}`} key={s.id}>
        <button className={`cs__head${isOpen ? ' is-open' : ''}`} onClick={() => toggle(s.id)}
          aria-expanded={isOpen}>
          <svg className="cs__chev" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
            <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="cs__t">{s.title}</span>
          <span className="cs__count">
            {under.length ? <>{doneCount}<span className="cs__of">/{under.length}</span></> : `${subs.length} folder${subs.length !== 1 ? 's' : ''}`}
          </span>
        </button>
        {/* A bar rather than only a fraction: whether a section is barely
            started or nearly done is the thing being scanned for. */}
        {under.length > 0 && (
          <div className="cs__bar"><span style={{ width: `${Math.round((doneCount / under.length) * 100)}%` }} /></div>
        )}
        {isOpen && (
          <div className="cs__body">
            {vids.map((v, i) => <LessonRow key={v.id} v={v} n={i + 1} />)}
            {res.map((r) => (
              <a className="lesson" key={r.id} href={r.pdf_url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
                <div className="tick" style={{ borderColor: 'transparent' }}>PDF</div>
                <span className="l-title">{r.title}</span><span className="l-meta"><span className="pill pdf">Notes</span></span>
              </a>
            ))}
            {subs.map((sub) => <VideoSection key={sub.id} s={sub} nested depth={depth + 1} />)}
            {vids.length === 0 && res.length === 0 && subs.length === 0 && (
              <div className="cs__empty">Nothing in here yet.</div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <div className={`course-hero lv-${course?.level}`}>
        <img src={HERO[course?.id] || TEACH1} alt="" />
        <div className="inner">
          <div className="eyebrow">Stage</div>
          <h1 className="serif">{course?.title}</h1>
          <p>{course?.description}</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 }}>
            <div className="progress-bar" style={{ flex: 1 }}><span style={{ width: `${progress}%` }} /></div>
            <span style={{ fontSize: 13, color: '#cddcff' }}>{progress}% complete</span>
          </div>
        </div>
      </div>
      {topLevel.length === 0 && (
        <div className="empty"><div className="big serif">Content coming soon</div><div>Your mentor is preparing this stage.</div></div>
      )}
      {topLevel.map((s) => locked(s.id)
        ? <LockedNotice key={s.id} title={s.title} />
        : <VideoSection key={s.id} s={s} />)}
    </div>
  );
}

function LessonCheck({ state }) {
  // done | current | todo — the shape differs as well as the colour, so the
  // list still reads for a student who cannot tell green from blue.
  if (state === 'done') {
    return (
      <svg className="ll__ico is-done" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="currentColor" />
        <path d="M7 12.4l3.2 3.2L17 8.8" fill="none" stroke="#06110c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (state === 'current') {
    return (
      <svg className="ll__ico is-current" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M7 12.4l3.2 3.2L17 8.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg className="ll__ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

const DownIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <path d="M12 4v10m0 0l-4-4m4 4l4-4M5 19h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function VideoView({ video, resources, done, onBack, onToggle, sections = [], videos = [], watched, onOpen }) {
  const isPdfLesson = (video.lesson_type || 'video') === 'pdf';
  const lib = video.bunny_library_id, vid = video.bunny_video_id;
  const embed = lib && vid ? `https://iframe.mediadelivery.net/embed/${lib}/${vid}?autoplay=false&preload=true&responsive=true` : null;

  const frameRef = useRef(null);
  const playerRef = useRef(null);
  // null means the player has not confirmed it is driveable, and the control
  // stays hidden rather than showing a button that does nothing.
  const [rate, setRate] = useState(null);

  useEffect(() => {
    if (isPdfLesson || !embed) { setRate(null); return undefined; }
    let dead = false;
    setRate(null);
    loadPlayerjs().then((pjs) => {
      if (dead || !pjs || !frameRef.current) return;
      const pl = new pjs.Player(frameRef.current);
      pl.on('ready', () => {
        if (dead) return;
        playerRef.current = pl;
        // The player reports the rate it actually applied, so the label
        // follows the player rather than the click.
        pl.on('playbackratechange', (v) => {
          const got = Number(v && typeof v === 'object' ? (v.playbackRate ?? v.rate) : v);
          if (Number.isFinite(got) && got > 0) setRate(got);
        });
        setRate(1);
      });
    }).catch(() => {});
    return () => { dead = true; playerRef.current = null; };
  }, [embed, isPdfLesson, video.id]);

  const place = lessonPlace(video, sections, videos) || { siblings: [] };
  const next = nextLesson(video, sections, videos);
  const list = place.siblings;
  const doneN = watched ? list.filter((v) => watched.has(v.id)).length : 0;
  const pct = list.length ? Math.round((doneN / list.length) * 100) : 0;

  const files = [
    ...(!isPdfLesson && video.pdf_url ? [{ url: video.pdf_url, name: video.pdf_name || 'Lesson notes' }] : []),
    ...resources.map((r) => ({ url: r.pdf_url, name: r.title })),
  ].map((f) => {
    const isPdf = extOf(f.url) === 'PDF';
    return { ...f, isPdf, href: isPdf ? f.url : `${f.url}${f.url.includes('?') ? '&' : '?'}download` };
  });
  // Save points at the lesson's own attachment — "the file you attached to
  // this lesson". Section resources keep their own download buttons below.
  const lessonFile = !isPdfLesson && video.pdf_url ? files.find((f) => f.url === video.pdf_url) : null;

  return (
    <div className="lessonpage">
      <div className="lesson__main">
        <nav className="crumb">
          <button onClick={onBack}>Course</button>
          <span aria-hidden="true">/</span>
          <span className="crumb__here">{place.sectionTitle || video.title}</span>
        </nav>

        {isPdfLesson ? (
          video.pdf_url ? (
            <div className="lesson__pdf">
              <object data={video.pdf_url} type="application/pdf">
                <iframe src={`${video.pdf_url}#view=FitH`} title={video.title} />
              </object>
            </div>
          ) : (
            <div className="empty"><div className="big serif">Document unavailable</div><div>This lesson hasn't had its PDF uploaded yet.</div></div>
          )
        ) : (
          <div className="video-frame">
            {embed ? (
              <iframe ref={frameRef} src={embed} loading="lazy" allow="accelerometer;gyroscope;autoplay;encrypted-media;picture-in-picture;fullscreen" allowFullScreen />
            ) : (
              <div className="empty" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div className="big serif">Video unavailable</div><div>This lesson hasn't been linked to a video yet.</div>
              </div>
            )}
          </div>
        )}

        {(rate !== null || lessonFile) && (
          <div className="lesson__pills">
            {rate !== null && (
              <label className="pill-ctl">
                <span className="sr-only">Playback speed</span>
                <select
                  value={rate}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setRate(v);
                    try { playerRef.current?.setPlaybackRate(v); } catch { /* the event corrects the label */ }
                  }}
                >
                  {RATES.map((r) => <option key={r} value={r}>{r}x</option>)}
                </select>
              </label>
            )}
            {lessonFile && (
              <a className="pill-ctl pill-ctl--btn" href={lessonFile.href}
                target={lessonFile.isPdf ? '_blank' : undefined} rel="noreferrer">
                <SaveIcon /> Save
              </a>
            )}
          </div>
        )}

        <h1 className="lesson__title">{video.title}</h1>
        {(place.moduleNo || place.lessonNo) && (
          <p className="lesson__where">
            {place.moduleNo ? `Module ${place.moduleNo}` : place.sectionTitle}
            {place.lessonNo ? `, lesson ${place.lessonNo}` : ''}
          </p>
        )}
        {video.description && <p className="lesson__desc">{video.description}</p>}

        <div className="lesson__acts">
          {done ? (
            <>
              <span className="act act--done"><span aria-hidden="true">✓</span> Done</span>
              <button className="act" onClick={onToggle}>Mark as not done</button>
            </>
          ) : (
            <button className="act act--mark" onClick={onToggle}>Mark as done</button>
          )}
          {next && <button className="act act--next" onClick={() => onOpen(next)}>Next lesson</button>}
        </div>

        {files.length > 0 && (
          <div className="lesson__files">
            {files.map((f) => (
              <a className="act act--file" key={f.url} href={f.href}
                target={f.isPdf ? '_blank' : undefined} rel="noreferrer">
                <DownIcon /> {f.isPdf ? 'Open' : 'Download'} {f.name}
              </a>
            ))}
          </div>
        )}

        {/* Speed and quality live in the player's own gear menu. The video is
            served from Bunny in a cross-origin iframe, so a speed control out
            here could not actually drive playback — a button that looks like
            it works and doesn't is worse than this sentence. */}
        {!isPdfLesson && embed && rate === null && (
          <p className="lesson__hint">Playback speed and quality are in the player's gear icon.</p>
        )}
      </div>

      {list.length > 0 && (
        <aside className="lesson__side">
          <h2 className="lside__h">{place.sectionTitle || 'Lessons'}</h2>
          <p className="lside__sub">{doneN} of {list.length} done</p>
          <div className="progress-bar lside__bar">
            <span className={pct === 100 ? 'course-progress--complete' : undefined} style={{ width: `${pct}%` }} />
          </div>
          <ul className="lside__list">
            {list.map((v) => {
              const isHere = v.id === video.id;
              const isDone = watched ? watched.has(v.id) : false;
              return (
                <li key={v.id}>
                  <button
                    className={`ll${isHere ? ' is-here' : ''}`}
                    onClick={() => !isHere && onOpen(v)}
                    aria-current={isHere ? 'true' : undefined}
                  >
                    <LessonCheck state={isHere ? 'current' : isDone ? 'done' : 'todo'} />
                    <span className="ll__t">{v.title}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
      )}
    </div>
  );
}
