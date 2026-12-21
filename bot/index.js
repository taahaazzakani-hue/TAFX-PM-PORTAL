/**
 * TaahaFX bootcamp attendance bot.
 *
 * Takes the register from Discord voice presence: who was in the lecture room,
 * and for how long. The portal reads pm_attendance and shows it under Admin.
 *
 * Three things here are deliberate:
 *
 * 1. Time is banked every FLUSH_MS, not only when someone leaves. A bot that
 *    writes on leave loses the whole lecture if it restarts mid-class, which
 *    is exactly when a deploy or a crash is most likely to bite.
 *
 * 2. Attendance is keyed on the Discord id, and the portal student is resolved
 *    opportunistically. Most students are not linked yet; recording only the
 *    linked ones would quietly lose the register for everyone else.
 *
 * 3. A session keeps the lecture date it STARTED on, so a class running past
 *    midnight lands on one day instead of splitting in two.
 *
 * Env: DISCORD_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */

import { Client, GatewayIntentBits, Events } from 'discord.js';
import { createClient } from '@supabase/supabase-js';

const TOKEN = process.env.DISCORD_TOKEN;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

for (const [k, v] of Object.entries({ DISCORD_TOKEN: TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY })) {
  if (!v) { console.error(`Missing ${k}`); process.exit(1); }
}

const db = createClient(SUPABASE_URL, SERVICE_KEY);

const FLUSH_MS = 60_000;        // bank time once a minute
const CONFIG_MS = 120_000;      // re-read the room setting, so admin can change it live
const MEMBER_SYNC_MS = 3600_000;
const ROLE_SYNC_MS = 60_000;
const HOUR = 3600_000;

// The portal runs on SAST; keep the register on the same days as everything else.
const sastDate = (ms) => new Date(ms + 2 * HOUR).toISOString().slice(0, 10);
const now = () => Date.now();

/** channel ids that count as the lecture room; empty = every voice channel. */
let trackedChannels = [];

/**
 * portal level -> Discord role NAME. Matched by name rather than id so the
 * roles can be renamed or rebuilt without anyone editing a config.
 */
let roleMap = { bootcamp_beginner: 'BEGINNER BOOTCAMP', bootcamp_advanced: 'ADVANCED BOOTCAMP' };
let syncRolesOn = true;
/**
 * Removing roles is OFF by default, and should stay off unless you are sure.
 * Several people hold the bootcamp roles in Discord but have no portal account
 * at all; a tidy-up pass would quietly strip them.
 */
let stripRoles = false;

async function loadConfig() {
  try {
    const { data } = await db.from('pm_settings').select('value').eq('key', 'attendance').maybeSingle();
    const cfg = data?.value ? JSON.parse(data.value) : {};
    trackedChannels = Array.isArray(cfg.channel_ids) ? cfg.channel_ids.map(String) : [];
    if (cfg.roles && typeof cfg.roles === 'object') roleMap = cfg.roles;
    if (typeof cfg.sync_roles === 'boolean') syncRolesOn = cfg.sync_roles;
    if (typeof cfg.strip_roles === 'boolean') stripRoles = cfg.strip_roles;
  } catch (e) {
    console.error('config read failed, keeping previous', e?.message || e);
  }
}

const counts = (id) => trackedChannels.length === 0 || trackedChannels.includes(String(id));

/**
 * Who is being timed right now.
 * discord_user_id -> { since: ms, date: 'YYYY-MM-DD', channelId }
 */
const live = new Map();

/**
 * Seconds measured but not yet written, keyed `discordId|date`.
 *
 * Measuring and writing are split on purpose. If they were one step, a write
 * that failed on the leave event would take the student's whole lecture with
 * it — the clock is already stopped, so nothing would ever retry it. Here the
 * clock only ever moves time into this ledger, and the ledger is cleared only
 * by a write that actually succeeded.
 */
const owed = new Map();

/** Move elapsed time into the ledger. Cannot fail, does no I/O. */
function tick(discordId, entry, stop) {
  const t = now();
  const secs = Math.max(0, Math.round((t - entry.since) / 1000));
  if (stop) live.delete(discordId); else entry.since = t;
  if (secs <= 0) return;
  const key = `${discordId}|${entry.date}`;
  const prev = owed.get(key);
  owed.set(key, { secs: (prev?.secs || 0) + secs, channelId: prev?.channelId || entry.channelId });
}

/** Write the ledger out. Anything that fails stays owed and is retried. */
async function settle() {
  for (const [key, entry] of [...owed.entries()]) {
    const secs = entry.secs;
    const [discordId, date] = key.split('|');
    const t = now();
    try {
      const { data: existing, error: readErr } = await db.from('pm_attendance')
        .select('id,seconds').eq('discord_user_id', discordId).eq('lecture_date', date).maybeSingle();
      if (readErr) throw readErr;

      if (existing) {
        const { error } = await db.from('pm_attendance').update({
          seconds: (existing.seconds || 0) + secs,
          last_seen: t,
          updated_at: t,
        }).eq('id', existing.id);
        if (error) throw error;
      } else {
        // First sighting this day. Attach the portal student if one already
        // claims this Discord account; if not, the row still stands and gets
        // picked up when the link is approved later.
        const { data: u } = await db.from('pm_users').select('id')
          .eq('discord_user_id', discordId).maybeSingle();
        const { error } = await db.from('pm_attendance').insert({
          id: 'att_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16),
          discord_user_id: discordId,
          user_id: u?.id || null,
          lecture_date: date,
          channel_id: entry.channelId || null,
          seconds: secs,
          first_seen: t - secs * 1000,
          last_seen: t,
          created_at: t,
          updated_at: t,
        });
        if (error) throw error;
      }
      // Only now is it safe to forget. Subtract rather than delete, in case
      // the clock added more while this write was in flight.
      const left = (owed.get(key)?.secs || 0) - secs;
      if (left > 0) owed.set(key, { ...owed.get(key), secs: left }); else owed.delete(key);
    } catch (e) {
      console.error(`settle failed for ${key} (${secs}s still owed)`, e?.message || e);
    }
  }
}

async function flushAll() {
  for (const [id, entry] of [...live.entries()]) tick(id, entry, false);
  await settle();
}

function startTiming(discordId, channelId) {
  if (live.has(discordId)) return;
  live.set(discordId, { since: now(), date: sastDate(now()), channelId: String(channelId) });
}

/** Refresh the roster the admin match screen reads. */
async function syncMembers(guild) {
  try {
    const members = await guild.members.fetch();
    const rows = [...members.values()].map((m) => ({
      discord_user_id: m.id,
      username: m.user?.username || null,
      display_name: m.displayName || m.user?.globalName || null,
      is_bot: !!m.user?.bot,
      synced_at: now(),
    }));
    for (let i = 0; i < rows.length; i += 200) {
      await db.from('pm_discord_members').upsert(rows.slice(i, i + 200), { onConflict: 'discord_user_id' });
    }
    console.log(`synced ${rows.length} members from ${guild.name}`);
  } catch (e) {
    // Almost always the Server Members Intent being off in the dev portal.
    console.error('member sync failed — is the Server Members Intent enabled?', e?.message || e);
  }
}

const warned = new Set();
const warnOnce = (key, msg) => { if (!warned.has(key)) { warned.add(key); console.error(msg); } };

/**
 * Give linked students the Discord role their portal level says they should
 * have. Add-only by default: see stripRoles above.
 */
async function syncRoles(guild) {
  if (!syncRolesOn || !roleMap || Object.keys(roleMap).length === 0) return;
  try {
    const { data: students } = await db.from('pm_users')
      .select('id,name,discord_user_id,levels')
      .eq('role', 'student').eq('status', 'approved')
      .not('discord_user_id', 'is', null);
    if (!students?.length) return;

    const byName = new Map();
    for (const r of guild.roles.cache.values()) byName.set(r.name.trim().toLowerCase(), r);
    const me = guild.members.me;

    let added = 0, removed = 0;
    for (const [level, roleName] of Object.entries(roleMap)) {
      const role = byName.get(String(roleName).trim().toLowerCase());
      if (!role) { warnOnce(`norole:${roleName}`, `No Discord role named "${roleName}" in ${guild.name}`); continue; }
      // Discord refuses a role at or above the bot's own highest role, so say
      // which it is rather than failing once per student every minute.
      if (me && role.comparePositionTo(me.roles.highest) >= 0) {
        warnOnce(`above:${role.id}`, `Cannot manage "${role.name}" — drag the bot's role above it in Server Settings > Roles`);
        continue;
      }
      for (const u of students) {
        const member = guild.members.cache.get(u.discord_user_id);
        if (!member) continue;
        const should = (u.levels || []).includes(level);
        const has = member.roles.cache.has(role.id);
        try {
          if (should && !has) { await member.roles.add(role, 'TaahaFX portal level'); added++; }
          else if (!should && has && stripRoles) { await member.roles.remove(role, 'Removed on the TaahaFX portal'); removed++; }
        } catch (e) {
          warnOnce(`member:${u.discord_user_id}:${role.id}`, `Could not change ${role.name} for ${u.name}: ${e?.message || e}`);
        }
      }
    }
    if (added || removed) console.log(`roles: +${added} -${removed}`);
  } catch (e) {
    console.error('role sync failed', e?.message || e);
  }
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildMembers],
});

client.once(Events.ClientReady, async (c) => {
  console.log(`attendance bot ready as ${c.user.tag}`);
  await loadConfig();

  // Anyone already sitting in the room when the bot starts is counted from
  // now. A restart mid-lecture costs at most one flush interval, not the class.
  for (const guild of c.guilds.cache.values()) {
    for (const ch of guild.channels.cache.values()) {
      if (!ch.isVoiceBased?.() || !counts(ch.id)) continue;
      for (const [memberId, m] of ch.members) {
        if (m.user?.bot) continue;
        startTiming(memberId, ch.id);
      }
    }
    await syncMembers(guild);
    await syncRoles(guild);
    setInterval(() => syncMembers(guild), MEMBER_SYNC_MS);
    // Roles are checked often so a student who links mid-lecture gets into the
    // room without waiting for the hourly roster sync.
    setInterval(() => syncRoles(guild), ROLE_SYNC_MS);
  }

  setInterval(flushAll, FLUSH_MS);
  setInterval(loadConfig, CONFIG_MS);
});

client.on(Events.VoiceStateUpdate, async (before, after) => {
  const member = after.member || before.member;
  if (!member || member.user?.bot) return;
  const id = member.id;

  const wasIn = before.channelId && counts(before.channelId);
  const isIn = after.channelId && counts(after.channelId);

  if (!wasIn && isIn) { startTiming(id, after.channelId); return; }
  if (wasIn && !isIn) { const e = live.get(id); if (e) { tick(id, e, true); await settle(); } return; }
  // Moved between two tracked rooms: keep the clock running.
});

// Bank what is owed before the process goes away, so a redeploy during a
// lecture does not cost the minutes since the last flush.
let closing = false;
async function shutdown(sig) {
  if (closing) return; closing = true;
  console.log(`${sig} — banking open sessions`);
  try { await flushAll(); } catch { /* best effort */ }
  try { await client.destroy(); } catch { /* best effort */ }
  process.exit(0);
}
if (!process.env.TAFX_BOT_NO_START) process.on('SIGTERM', () => shutdown('SIGTERM'));
if (!process.env.TAFX_BOT_NO_START) process.on('SIGINT', () => shutdown('SIGINT'));

if (!process.env.TAFX_BOT_NO_START) client.login(TOKEN);

export const __test = { live, owed, tick, settle, sastDate };
