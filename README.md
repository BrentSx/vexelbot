# NEXUS

A modular Discord-style bot platform built for [Vexel](https://vexel.pulsedmc.net/docs) (Discord-API-compatible).
This phase makes the bot core and moderation module production-reliable: TypeScript throughout
the bot, a centralized permission system with role-hierarchy checks, the full moderation
command set, richer guild configuration, and API hardening (pagination, consistent errors,
readiness checks). Every later module (economy, leveling, tickets, security, automation,
dashboard, ...) plugs into this same shape.

## Quick start (Windows, no Docker)

```powershell
start.bat
```

This is the fast path: Python venv + SQLite (`api/nexus.db`) + Redis caching disabled — nothing
to install or run besides Python and Node. It installs dependencies on first run, applies
database migrations, and opens the API and bot each in their own window. `stop.bat` closes
both. You still need `bot/.env` filled in first (copy from `bot/.env.example`, set
`VEXEL_TOKEN` from the Vexel Developer Portal) — `api/.env` is created automatically from its
example on first run.

Prefer real Postgres + Redis in Docker instead? Use `start-docker.bat` / `stop-docker.bat` —
see "Docker setup" below.

## Architecture

```
bot/   TypeScript bot (discord.js, pointed at Vexel's API/CDN). Commands and events are
       auto-discovered by file. Centralized Vexel config in bot/src/config.ts. Swap to
       vexel.js in bot/src/client.js once that package is available on npm — command/event
       files don't change.
api/   Python FastAPI backend. Owns the database (SQLite by default, Postgres optional) and
       an optional Redis cache. The bot and (later) the dashboard both talk to it over HTTP;
       the bot never touches the database directly.
```

Every feature module (moderation, economy, leveling, ...) gets a row in `module_settings`
(`guild_id`, `module`, `enabled`, `config` JSON) so each server can turn modules on/off and
configure them independently, without a new table per feature. Core moderation commands work
out of the box without needing the module enabled first. General per-guild settings (staff
roles, welcome, security, logging channels, ...) live in `guilds.settings` (JSON), patched via
`PATCH /guilds/:id/settings` with a shallow merge so one module's settings never clobber
another's.

## Why this stack split

- **Bot = TypeScript/Node.js (discord.js now, vexel.js later).** `vexel.js` isn't on the
  public npm registry yet, so the bot runs on `discord.js` with its REST/CDN base pointed at
  Vexel (confirmed working live — see Testing below). Swapping in `vexel.js` later only
  touches `bot/src/client.js`.
- **Backend/API = Python (FastAPI).** Matches the original spec, and it's also where
  CPU-heavier future work (analytics rollups, AI moderation scoring, automation engine)
  belongs rather than in the bot's event loop.
- **SQLite by default, Postgres optional.** The same SQLAlchemy models and Alembic migrations
  run against both (JSON columns use a Postgres-JSONB/SQLite-JSON variant type; the
  moderation_cases primary key uses a portable autoincrement type). Redis is a pure read-through
  cache — every call site fails open to the database, and setting `NEXUS_REDIS_ENABLED=false`
  skips it entirely instead of timing out on every request.

## Permission system

`bot/src/middleware/permissions.ts` is the single place permission logic lives:

- **Tiers**: every command declares `permission: "admin" | "moderator" | "any"`.
- **Admin tier**: Discord/Vexel Administrator permission, or a role listed in
  `guilds.settings.staff_roles.admin`.
- **Moderator tier**: admin tier, or a role listed in `guilds.settings.staff_roles.moderator`.
- **Role hierarchy**: for any command that targets a member (ban/kick/timeout/warn), the
  invoking moderator must outrank the target (unless they're the server owner), and the bot
  must outrank the target too — enforced by `canActOn`/`botCanActOn`, both pure functions with
  unit tests in `permissions.test.ts`.
- Checked centrally in `bot/src/events/interactionCreate.ts` before any command runs, so no
  individual command has to remember to call it.

## Docker setup (optional — Postgres + Redis for real)

```powershell
start-docker.bat
```

Builds and starts everything (Postgres, Redis, API, bot) via Docker Compose, runs migrations,
and leaves it running with `restart: unless-stopped`. Requires `api/.env` and `bot/.env` set up
for Postgres/Redis (see the commented-out section in `api/.env.example`). Use
`stop-docker.bat` to stop it, `logs.bat [service]` to tail logs.

## Manual setup (either DB)

### API

```powershell
cd api
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m alembic upgrade head
.venv\Scripts\python -m uvicorn app.main:app --reload
```

Copy `api/.env.example` to `api/.env`. The example's first (uncommented) block is the
SQLite/no-Redis fast path; the commented block below it is Postgres + Redis.

### Bot

```powershell
cd bot
npm install
```

Copy `bot/.env.example` to `bot/.env` and fill in:
- `VEXEL_TOKEN` — from the Vexel Developer Portal (Developer Portal → New application → copy token)
- `NEXUS_API_TOKEN` — must match `api/.env`'s `NEXUS_BOT_INTERNAL_TOKEN`

```powershell
npm run build
npm start
```

Or for development, `npm run dev` runs the bot directly from TypeScript via `tsx` (no build step).

On startup the bot registers its slash commands and, when added to a server, registers that
guild with the API (`guildCreate` event).

## Testing

```powershell
cd api && .venv\Scripts\python -m pytest
cd bot && npm run typecheck && npm test
```

API tests (13) run against an in-memory SQLite DB and cover guild config, module settings,
guild settings merge, moderation case numbering/pagination/filtering, clearing warnings, and
the consistent error-response shape.

Bot tests (11) cover: the command/event loaders discover every file with a valid shape; the
permission-hierarchy pure functions (admin/moderator tiers, role hierarchy, self/owner guards);
and the moderation-case API client against a **mocked `fetch`** (no live Vexel credentials or
running API needed) verifying the request payload and response parsing.

**Live-verified** (not part of the automated suite, but actually run): the bot logs into Vexel
with a real token, loads all 14 commands, and registers them as slash commands — confirmed via
`npm run dev` against the API running natively on SQLite. Re-run that whenever you want to
double check the connection still works; don't assume it from the code alone.

## What's implemented

**Moderation (14 commands)**: `/ban`, `/unban`, `/kick`, `/timeout`, `/untimeout`, `/warn`,
`/warnings`, `/clearwarnings`, `/purge`, `/slowmode`, `/lock`, `/unlock`, `/case`, `/history`.
Every command that takes a target member runs the permission + role-hierarchy checks before
acting, and every action records a case (moderator, target, reason, timestamp, action) via the
API. Warnings are "cleared" as a soft-delete (`active=false`) so history isn't lost.

**Bot infrastructure**: centralized Vexel config, auto-discovering command/event loaders, slash
command registration, centralized permission middleware, structured logging (pino), graceful
shutdown on SIGINT/SIGTERM, REST rate-limit logging, typed API client. On startup, every guild
the bot is already in gets synced to the API (not just newly-joined ones — discord.js only
fires `guildCreate` for a genuinely new join, not for hydrating the cache on login, so without
this, pre-existing guilds stayed unknown to the API — see `bot/src/services/guildSync.ts`).
Channel-permission commands (`/lock`, `/unlock`) check the bot's own permissions in that channel
first and reply with a clear message instead of an unhandled `DiscordAPIError`.

**API**:
- `PUT /guilds/:id`, `GET /guilds/:id`, `PATCH /guilds/:id/settings` (shallow-merged JSON config)
- `GET/PATCH /guilds/:id/modules/:module` with an optional Redis read-through cache (fails open
  to the database if Redis is down, and skips Redis entirely if `NEXUS_REDIS_ENABLED=false`)
- `POST /moderation/cases`, `GET /moderation/cases/:guild_id` (filterable by `user_id`/`action`,
  paginated via `limit`/`offset`), `GET /moderation/cases/:guild_id/:case_number`,
  `DELETE /moderation/cases/:guild_id/warnings/:user_id`
- `GET /health`, `GET /health/ready` (checks database connectivity, and Redis if enabled)
- Consistent `{"error": {"message": ...}}` shape for 4xx/5xx responses

**Invites (bonus tracking only — see below)**: `/invites [user]`, `/invite-leaderboard`,
`/invite-add`, `/invite-remove`, `/invite-reset` all genuinely work for manually-managed "bonus"
invites. `/inviter` and `/invite-info` are honest stubs. `/invite-add`/`/invite-remove`/
`/invite-reset` can be restricted to specific roles via the `invites` module's
`bonus_permission_role_ids` config (falls back to the normal "moderator" tier if empty) —
see `canManageInviteBonuses` in `bot/src/middleware/permissions.ts`.

### Why invite tracking is bonus-only right now

Real invite tracking (who invited whom, invite codes/uses, vanity URL joins) needs an API to
list/diff a server's invites and events for invite create/delete. **Vexel's documented REST API
has no invite endpoints at all, and its gateway sends no `INVITE_CREATE`/`INVITE_DELETE`
events** — checked directly against https://vexel.pulsedmc.net/docs, not assumed. There's no
indirect path either: Discord's own `GUILD_MEMBER_ADD` payload doesn't carry invite info (that's
why real trackers rely on the invite list/diff approach in the first place).

So this ships as scaffolding: `invite_bonuses` and `invite_stat_resets` (manual
adjustments/resets) are fully real and persisted. `invites` and `invite_joins` (real invite
metadata and join attribution) exist in the schema — migration `0003_invites.py` — but
nothing populates them. `/invites` and `/invite-leaderboard` report real numbers for regular/
left/fake/active (currently always 0) and bonus (real); `/inviter` and `/invite-info` reply with
`INVITE_TRACKING_UNAVAILABLE` from `bot/src/services/inviteAvailability.ts` instead of
pretending to know something nobody does. If Vexel adds invite support later, wiring up real
joins/leaves only needs new event handlers that write into `InviteJoin`/`Invite` — the stats
endpoints (`GET /invites/stats`, `GET /invites/leaderboard`) already compute from that data and
need no changes.

## Remaining issues / known gaps

- `/case` and `/history` are gated at "moderator" tier; there's no public-facing "check your own
  warnings" command yet.
- No welcome-message or security-module *behavior* yet — only the `guilds.settings` config
  surface (`welcome`, `security` keys) exists for future modules to read.
- `vexel.js` still isn't published to npm; re-check periodically and swap `bot/src/client.js`
  when it is, per the project's own note.
- SQLite is fine for development and small servers; if NEXUS ever needs to scale past one
  process or handle heavy concurrent writes, switch `NEXUS_DATABASE_URL` to Postgres (same
  models/migrations already support it) and set `NEXUS_REDIS_ENABLED=true`.

## Not implemented yet

Economy, ticket system, AI assistant, giveaways, leveling, automation engine, the Next.js
dashboard, and so on — intentionally deferred per the phased plan, one module at a time on top
of this now-hardened foundation.

Also note Vexel doesn't support threads, scheduled events, stage channels, or sharding yet,
so any future module should avoid depending on those.
