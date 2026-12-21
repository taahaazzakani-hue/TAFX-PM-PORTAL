/**
 * Tests the attendance ledger against a stand-in PostgREST.
 *
 * The thing worth testing is not "does it write a row" but what happens when a
 * write fails: the register must never double-count a minute and never lose
 * one, including when the failure lands on a student leaving the call.
 */
import http from 'node:http';

process.env.TAFX_BOT_NO_START = '1';
process.env.DISCORD_TOKEN = 'test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test';
process.env.NO_PROXY = 'localhost,127.0.0.1';
process.env.no_proxy = 'localhost,127.0.0.1';

let attendance = [];
let users = [{ id: 'pmu_linked', discord_user_id: 'D_LINKED' }];
let failing = false;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const send = (code, body) => {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (failing) return send(500, { message: 'database is down' });

  const table = url.pathname.split('/').pop();
  const eqOf = (k) => (url.searchParams.get(k) || '').replace(/^eq\./, '');

  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    if (table === 'pm_users') {
      const d = eqOf('discord_user_id');
      return send(200, users.filter((u) => u.discord_user_id === d));
    }
    if (table !== 'pm_attendance') return send(200, []);

    if (req.method === 'GET') {
      const d = eqOf('discord_user_id'), ld = eqOf('lecture_date');
      return send(200, attendance.filter((r) => r.discord_user_id === d && r.lecture_date === ld));
    }
    if (req.method === 'POST') {
      attendance.push(JSON.parse(body));
      return send(201, []);
    }
    if (req.method === 'PATCH') {
      const id = eqOf('id');
      const patch = JSON.parse(body);
      attendance = attendance.map((r) => (r.id === id ? { ...r, ...patch } : r));
      return send(200, []);
    }
    return send(200, []);
  });
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
process.env.SUPABASE_URL = `http://127.0.0.1:${server.address().port}`;

const { __test } = await import('./index.js');
const { live, owed, tick, settle, sastDate } = __test;

let pass = 0, fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name} ${extra}`); }
};
const rowFor = (d) => attendance.find((r) => r.discord_user_id === d);
const seconds = (d) => rowFor(d)?.seconds ?? 0;

// Put someone in the room, having been there `secs` already.
const seat = (id, secs, date = '2026-12-21') => {
  live.set(id, { since: Date.now() - secs * 1000, date, channelId: 'c1' });
  return live.get(id);
};

console.log('\nledger');
seat('D_LINKED', 60);
tick('D_LINKED', live.get('D_LINKED'), false);
check('tick moves time into the ledger, not the database', owed.get('D_LINKED|2026-12-21')?.secs === 60 && attendance.length === 0);

await settle();
check('settle writes it', seconds('D_LINKED') === 60, `got ${seconds('D_LINKED')}`);
check('ledger cleared on success', !owed.has('D_LINKED|2026-12-21'));
check('links to the portal student when one claims the account', rowFor('D_LINKED')?.user_id === 'pmu_linked');
check('records which voice room they were in', rowFor('D_LINKED')?.channel_id === 'c1');

console.log('\naccumulating');
tick('D_LINKED', seat('D_LINKED', 30), false);
await settle();
check('adds to the same row rather than stacking a second', attendance.filter((r) => r.discord_user_id === 'D_LINKED').length === 1);
check('totals 90s, no double count', seconds('D_LINKED') === 90, `got ${seconds('D_LINKED')}`);

console.log('\nunlinked student');
tick('D_UNKNOWN', seat('D_UNKNOWN', 45), false);
await settle();
check('still recorded with no portal link', seconds('D_UNKNOWN') === 45 && rowFor('D_UNKNOWN')?.user_id === null);

console.log('\ndatabase down');
failing = true;
tick('D_LINKED', seat('D_LINKED', 120), false);
await settle();
check('nothing lost — still owed', owed.get('D_LINKED|2026-12-21')?.secs === 120);
check('database unchanged while down', seconds('D_LINKED') === 90);

failing = false;
await settle();
check('owed time written once recovered', seconds('D_LINKED') === 210, `got ${seconds('D_LINKED')}`);
check('ledger cleared after recovery', !owed.has('D_LINKED|2026-12-21'));

console.log('\nleaving while the database is down');
failing = true;
const e = seat('D_LEAVER', 300);
tick('D_LEAVER', e, true);            // the leave path
await settle();
check('session removed from live', !live.has('D_LEAVER'));
check('their lecture is still owed, not dropped', owed.get('D_LEAVER|2026-12-21')?.secs === 300);

failing = false;
await settle();
check('whole session recovered after a failed leave', seconds('D_LEAVER') === 300, `got ${seconds('D_LEAVER')}`);

console.log('\nlecture day');
check('a session keeps the day it started on', (() => {
  owed.clear();
  tick('D_NIGHT', { since: Date.now() - 10_000, date: '2026-12-24', channelId: 'c9' }, true);
  return owed.get('D_NIGHT|2026-12-24')?.secs === 10;
})());
check('day follows SAST, not UTC', sastDate(Date.UTC(2026, 11, 21, 23, 0)) === '2026-12-22');

console.log(`\n${pass} passed, ${fail} failed\n`);
server.close();
process.exit(fail ? 1 : 0);
