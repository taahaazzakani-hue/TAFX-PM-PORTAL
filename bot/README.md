# TaahaFX attendance bot

Takes the bootcamp register from Discord voice presence and writes it to
`pm_attendance`. The portal reads that under **Admin → Register**.

Runs as its own Railway service with root directory `bot`.

## Environment

| Variable | Where it comes from |
|---|---|
| `DISCORD_TOKEN` | Discord Developer Portal → your app → Bot → Reset Token |
| `SUPABASE_URL` | same value the portal uses |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → service_role |

The service role key can read and write everything, so it belongs only in
Railway's variables — never in the frontend.

## Discord setup

1. Developer Portal → your application → **Bot**
2. Turn on **Server Members Intent** (the roster sync needs it) and
   **Server Voice States**
3. Invite with the `bot` scope and *View Channels* + *Connect* on the lecture
   room, so it can see who is in there. It never speaks or joins.

## Which room counts

`pm_settings` key `attendance`, as JSON:

```json
{ "channel_ids": ["123456789"] }
```

Empty or missing means every voice channel counts. The bot re-reads this every
two minutes, so changing the lecture room does not need a redeploy.

## Tests

```
npm install && node test.js
```

Covers the ledger: that a minute is never double-counted and never lost,
including when the database is unreachable at the moment a student leaves.
