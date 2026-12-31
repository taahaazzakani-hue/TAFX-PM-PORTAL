// ── Backend configuration ───────────────────────────────────────────
const SUPABASE_URL = 'https://sicegpbjpulqbomkrrtn.supabase.co';
const ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNpY2VncGJqcHVscWJvbWtycnRuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMxNjAzNzcsImV4cCI6MjA5ODczNjM3N30.gVcFzYWcBq_C8INPC7u7VIszFFuSR4dOZYbinrrLt5s';

const API = `${SUPABASE_URL}/functions/v1/pm-api`;
const BOOKINGS_API = `${SUPABASE_URL}/functions/v1/pm-bookings`;
const SETTINGS_API = `${SUPABASE_URL}/functions/v1/pm-settings`;
const INTEREST_API = `${SUPABASE_URL}/functions/v1/pm-interest`;
const GATES_API = `${SUPABASE_URL}/functions/v1/pm-gates`;
const SUBS_API = `${SUPABASE_URL}/functions/v1/pm-subs`;
const WATCHLIST_API = `${SUPABASE_URL}/functions/v1/pm-watchlist`;
const TIMED_API = `${SUPABASE_URL}/functions/v1/pm-timed`;
const CHALLENGE_API = `${SUPABASE_URL}/functions/v1/pm-challenge`;
const REPORTS_API = `${SUPABASE_URL}/functions/v1/pm-reports`;
const LEADERBOARD_API = `${SUPABASE_URL}/functions/v1/pm-leaderboard`;
const ATTENDANCE_API = `${SUPABASE_URL}/functions/v1/pm-attendance`;
const HW_SUBMIT_API = `${SUPABASE_URL}/functions/v1/pm-hw-submit`;
const OFFER_API = `${SUPABASE_URL}/functions/v1/pm-offer`;

// NOTE: Online payment gateways (PayFast/Paystack) were removed. Subscriptions
// are paid manually by EFT to the mentor; see payinfo.js for the details shown
// to students, and the admin panel's "Record payment" for logging a payment.

// Homework submission. Separate from pm-api, whose homework_submit reads
// only text and link and would drop attachments.
export async function callHwSubmit(action, body = {}) {
  return post(HW_SUBMIT_API, action, body);
}

// Bootcamp register, fed by the Discord attendance bot.
export async function callAttendance(action, body = {}) {
  return post(ATTENDANCE_API, action, body);
}

// The backtesting leaderboard lives in its own function so its season and
// scope can be changed from pm_settings without redeploying pm-api.
export async function callLeaderboard(action, body = {}) {
  return post(LEADERBOARD_API, action, body);
}

export async function callOffer(action, body = {}) {
  return post(OFFER_API, action, body);
}

export async function call(action, body = {}) {
  return post(API, action, body);
}

// 1v1 session bookings live in their own edge function (pm-bookings) so that
// booking changes never touch pm-api, which handles login for every user.
export async function callBookings(action, body = {}) {
  return post(BOOKINGS_API, action, body);
}

// Admin-editable portal content (recommended broker page) lives in pm_settings.
export async function callSettings(action, body = {}) {
  return post(SETTINGS_API, action, body);
}

// Private Mentorship interest from students not yet enrolled.
export async function callInterest(action, body = {}) {
  return post(INTEREST_API, action, body);
}

// Content gating — which sections a student has unlocked.
export async function callGates(action, body = {}) {
  return post(GATES_API, action, body);
}

// Stripe subscriptions for one student — owner-only, used by the admin
// student profile to see and cancel a live membership.
export async function callSubs(action, body = {}) {
  return post(SUBS_API, action, body);
}

// A student's saved chart list. Its own function, so it can never take the
// login path down with it.
export async function callWatchlist(action, body = {}) {
  return post(WATCHLIST_API, action, body);
}

// The TA Timed Ranges backtest book. Its own function so these entries never
// touch pm_journal — they must not count toward the TA Model backtest gate or
// the effort leaderboard, which measure something else.
export async function callTimed(action, body = {}) {
  return post(TIMED_API, action, body);
}

export async function callChallenge(action, body = {}) {
  return post(CHALLENGE_API, action, body);
}

export async function callReports(action, body = {}) {
  return post(REPORTS_API, action, body);
}

async function post(url, action, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ANON_KEY}`,
    },
    body: JSON.stringify({ action, ...body }),
  });
  const data = await res.json().catch(() => ({ error: 'Network error' }));
  if (!res.ok) {
    // Attach the rest of the error payload (e.g. billing_overdue, overdue_pm,
    // overdue_1v1) onto the thrown Error so callers can branch on real fields
    // instead of parsing the message string.
    throw Object.assign(new Error(data.error || 'Something went wrong'), data);
  }
  return data;
}

const SKEY = 'ta_pm_session';
export function saveSession(user) { localStorage.setItem(SKEY, JSON.stringify(user)); }
export function loadSession() {
  try { return JSON.parse(localStorage.getItem(SKEY)); } catch { return null; }
}
export function clearSession() { localStorage.removeItem(SKEY); }

// Refresh current user from server (e.g. after level changes)
export async function refreshMe(user_id) {
  try { const d = await call('refresh_me', { user_id }); return d.user; } catch { return null; }
}

// Pick out the files worth uploading. Judging only by the MIME type the
// browser reports silently drops iPhone HEIC photos and anything a Windows
// picker hands over with an empty type — the button then appears to do
// nothing at all. Fall back to the extension, and never discard every file
// without saying so.
const IMAGE_EXT = /\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|tiff?)$/i;
export function pickImages(files) {
  const all = [...files];
  const ok = all.filter((f) => (f.type || '').startsWith('image/') || IMAGE_EXT.test(f.name || ''));
  const skipped = all.filter((f) => !ok.includes(f));
  // HEIC uploads fine, but no browser renders it in a thumbnail.
  const heic = ok.filter((f) => /hei[cf]/i.test(f.type || '') || /\.hei[cf]$/i.test(f.name || ''));
  return { ok, skipped, heic };
}

// iPhones shoot HEIC. It uploads happily and then no browser will render it,
// which looks like a broken image rather than a rejected file. Try to decode
// it and hand over a JPEG instead; if the browser cannot decode it either
// (Chrome cannot), say so plainly rather than storing something unviewable.
async function toViewable(file) {
  const isHeic = /hei[cf]/i.test(file.type || '') || /\.hei[cf]$/i.test(file.name || '');
  if (!isHeic) return file;

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('decode'));
      i.src = url;
    });
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
    if (!blob) throw new Error('encode');
    return new File([blob], (file.name || 'photo').replace(/\.hei[cf]$/i, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    throw new Error('This is an iPhone HEIC photo, which browsers cannot display. On your iPhone: Settings > Camera > Formats > Most Compatible, or send it as a JPEG.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ── Supabase Storage upload (journal images, avatars) ──
export async function uploadImage(original, folder = 'journal') {
  const file = await toViewable(original);
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const path = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/pm-journal/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ANON_KEY}`, 'Content-Type': file.type || 'image/jpeg', 'x-upsert': 'true' },
    body: file,
  });
  if (!res.ok) {
    const why = await res.text().catch(() => '');
    throw new Error(`Upload failed (${res.status})${why ? ': ' + why.slice(0, 200) : ''}`);
  }
  return `${SUPABASE_URL}/storage/v1/object/public/pm-journal/${path}`;
}

// ── Generic file upload (PDFs, docs) to Supabase Storage ──
export async function uploadFile(file, folder = 'lesson-pdfs') {
  const safeName = (file.name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`;
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/pm-journal/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ANON_KEY}`, 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'true' },
    body: file,
  });
  if (!res.ok) {
    const why = await res.text().catch(() => '');
    throw new Error(`Upload failed (${res.status})${why ? ': ' + why.slice(0, 200) : ''}`);
  }
  return `${SUPABASE_URL}/storage/v1/object/public/pm-journal/${path}`;
}
