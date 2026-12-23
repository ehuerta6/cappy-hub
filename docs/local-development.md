# Local Development

Cappy Hub uses Supabase locally. Local and production databases have the same schema and database behavior, but different rows: local uses synthetic test data and production has real CIC data. Rows are never copied between them.

## First-time setup & single-command startup

Run:

```bash
npm run local:dev
```

`local:dev` starts the local Supabase services Cappy Hub uses (Postgres, Auth, PostgREST, and Kong), checks whether the Admin account is linked as a readiness sentinel, updates `.env.local`, and starts `npm run dev`. On a fresh database it runs `scripts/setup-local-dev.mjs` without resetting the database a second time. If other test accounts are missing, use `npm run local:reset` to recreate the complete set.

Optional flags:

- `npm run local:dev -- --reset`: force a clean database reset, re-seed, and recreate test accounts before starting Next.js.
- `npm run local:dev -- --studio`: also start local Supabase Studio (<http://localhost:54323>) and the rest of the full stack.

### Test check-in from a phone

The Event QR uses the origin of the page where it was opened. To make the QR reachable from a phone on the same Wi-Fi, open Cappy Hub on your computer using its LAN IP (for example, `http://192.168.1.20:3000`) and generate the QR there. The phone must use that same network. For local Officer sign-in from the phone, point the browser Supabase client at the computer's LAN IP too:

```bash
NEXT_PUBLIC_SUPABASE_URL=http://192.168.1.20:54321 npm run local:dev -- --reset
```

Replace the example IP with the computer's current LAN IP. The local login buttons support loopback and private LAN addresses, and Next.js allows that configured LAN host for development requests. Set the variable on the command even when resetting: `setup-local-dev.mjs` otherwise writes the default loopback URL to `.env.local`.

If you prefer running database setup separately from Next.js, run `npm run local:setup` followed by `npm run dev`. `local:setup` is an alias for `local:reset`: it resets the local database, reapplies migrations, loads the synthetic seed, recreates Auth accounts, and updates `.env.local`.

## Optional Google Calendar integration test

The local `CAPPYHUB TEST` Calendar publication test is optional and makes real Google Calendar API writes. Ordinary local development and mocked tests do not need Google Cloud access. See [Google Calendar local contributor setup](google-calendar.md#optional-local-contributor-test-against-cappyhub-test) for approved access, short-lived ADC impersonation, configuration, and troubleshooting. Never use the production CIC calendar. Restoring synthetic Events with `npm run local:reset` discards local database changes.

## Local test accounts

The setup script creates all accounts in local Supabase Auth with the local-only password `CappyLocal123!`. The login page currently offers quick sign-in buttons for six accounts. The other accounts are created for local fixtures and permission testing; the login page has no email/password form for signing into them.

| Account           | Local email                | Login page button |
| ----------------- | -------------------------- | ----------------- |
| Admin             | `admin@cappy.test`         | Yes               |
| President         | `president@cappy.test`     | Yes               |
| VP Operations     | `vp-operations@cappy.test` | No                |
| VP Academics      | `vp-academics@cappy.test`  | No                |
| Intro Lead        | `intro-lead@cappy.test`    | Yes               |
| ICPC Lead         | `icpc-lead@cappy.test`     | No                |
| Social Lead       | `social-lead@cappy.test`   | No                |
| Outreach Lead     | `outreach-lead@cappy.test` | No                |
| Multi Branch Lead | `multi-lead@cappy.test`    | Yes               |
| Secretary         | `secretary@cappy.test`     | No                |
| Officer           | `officer@cappy.test`       | Yes               |
| Inactive Officer  | `inactive@cappy.test`      | Yes               |

These synthetic accounts are created by `scripts/setup-local-dev.mjs`, called by `npm run local:dev` when setup is needed and by `npm run local:reset`. The setup script verifies password sign-in and Officer identity for every account. Never use this password or these accounts in production.

## Seeded demo scenarios

`supabase/seed.sql` adds a compact, structured set of synthetic records across Officers (with both UTEP and personal emails), Events, Volunteer Time Slots, Resource Links, Tasks, Task-Event links, Points, Warnings, Academic Periods, Notifications, and Google Calendar sync recovery. Names beginning with `Mock:` identify demo Events. The Time Slot examples are:

- `Mock: Equal Slots Volunteer Fair`: three equal shifts with capacities of 3, 2, and unlimited; existing selections demonstrate available and full shifts.
- `Mock: Custom Slots Outreach Booth`: custom shifts with a gap, a full first shift, and an available second shift.
- `Mock: Processed Slots Career Day`: a past Event with separate Point transactions for selected slots and one removed selection whose award remains in history.
- `Mock: Full Capacity Workshop`: both Time Slots are full; no Event-wide capacity is applied.
- `Mock: Event Capacity Workshop`: an unslotted Event that retains Event-wide Max volunteers.
- `Mock: Weekly Coding Workshop`: two recurring occurrences with independent slots and Officer selections.

The remaining seeded records cover past, upcoming, happening, cancelled, removed, and Session Events (with read-only historical presentation rows on `Demo: Fall 2026 Session`); Event and Task resource links (`Slides`, `Meeting notes`, `Signup sheet`, `Documentation`, and custom labels); Task-to-Event links; a synthetic Google Calendar sync failure on `Mock: Outreach Tabling`; realistic manual Point awards and corrections; legacy and current Warning states; and Tasks covering unassigned, single/multi-assignee, pending completion approval, timed due date, overdue **No longer needed** (`Archive legacy room reservation`), and soft-deleted (`Deleted draft flyer`) workflows. `officer@cappy.test` has a full synthetic notification inbox (unread, read, and reviewed notices; confirmations; important updates; and Event, Task, Points, and Warning links), audience combinations on mock Events and Tasks, and recurring reminder scope examples. Use the bell to open recent notices or select **Inbox** for notification history. Run `npm run local:reset` to restore these examples after changing local data. All fixtures are synthetic and must not be copied into production.

Seven dedicated Officers (`Mock: Two negative Points`, `Mock: Automatic Warning group`, `Mock: Two automatic Warning groups`, `Mock: Warning limit with extra Points`, `Mock: Third Warning notification`, `Mock: Mixed manual and automatic`, and `Mock: Negative Point leaderboard`) let each Negative Point and Automatic Warning lifecycle be reviewed independently, paired with `Mock: Volunteer & Attendee Awards`, `Mock: Choose Volunteer or Attend`, and the two separate missed-commitment Events. `npm run test:local-seed` checks that these synthetic cases remain present after seed edits; use `npm run local:reset` to reload them for UI review.

`npm run test:local-seed` loads and checks the seed in an empty migrations-only local database. It expects that database state and leaves the seed loaded; it does not create Auth accounts. Run `npm run db:reset` first, then `npm run local:reset` afterward if you want to return to the seeded app environment with sign-in accounts.

## Local UI validation and automated testing

When it materially improves confidence, an agent may use an already available supported browser-control tool for focused interactive validation of the local application with synthetic data. This is ad hoc automated browser interaction, not a permanent E2E suite. Use real clicks and controls, and inspect temporary console, network, or performance information as needed. Do not require it for every PR. Reuse the current local database when possible; `npm run local:reset` is destructive, so check whether its state must be preserved before using it. See [Rebuild local from scratch](#rebuild-local-from-scratch).

Do not add browser dependencies, committed E2E suites, CI/CD or deployment browser automation, or unapproved global browser configuration. Never use production data/accounts or automate production administrative workflows. Do not generate persistent screenshots automatically; temporary captures or observations may help during a specific investigation. Preview and Production smoke checks remain HTTP-only. Use the existing Vitest, PostgreSQL/pgTAP, migration, authorization, lint, format, type, and production build checks where applicable.

## Daily development

After pulling the latest code:

```bash
git pull
npm run local:dev
```

`local:start` (used by `local:dev`) starts only the core local Supabase services (Postgres, Auth, PostgREST, and Kong) for faster startup and lower resource usage. It does not reset the database. If you want the full stack including Studio, Mailpit, and Storage, run `npm run local:start:full` (or `npm run local:dev -- --studio`). If Supabase is already running and you need to apply newly added migrations, run:

```bash
npx supabase migration up --local
```

## Rebuild local from scratch

`npm run local:reset` is destructive to the local database. It ensures the lightweight local stack is running, resets the database in place from migrations (without tearing down containers), loads the synthetic seed, recreates Auth test accounts in parallel, and updates `.env.local`.

Use it (or `npm run local:dev -- --reset`) when you intentionally want to discard local changes and return to the synthetic development dataset. It does not affect production.

## Local Supabase Studio

Studio is excluded by default from `npm run local:dev` and `npm run local:start` to keep startup fast. To open Studio at <http://localhost:54323>, start with `npm run local:dev -- --studio` or `npm run local:start:full`. Use it only with the local database. If a schema change should become part of Cappy Hub, create a migration and commit it; do not rely on a manual Studio change.

## Environment variables and credentials

`npm run local:dev`, `npm run local:setup`, and `npm run local:reset` manage the public Supabase URL and publishable key in `.env.local`. The local setup script uses the local service-role key only on the server while creating test accounts. It does not write that key into browser environment variables.

Never commit `.env.local`, passwords, OAuth secrets, production database credentials, or Supabase service-role/secret keys.
