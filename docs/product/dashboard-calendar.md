# Dashboard and internal Calendar

## Dashboard and internal Calendar

### Dashboard — current / shipped

The Dashboard's approved personal action surface is defined by [Notifications and reminders](notifications.md). It includes incomplete assigned Tasks (with inline **Mark complete** / **Awaiting approval** controls backed by the existing Task completion workflow), signed-up upcoming Events, attached reminders, unreviewed important Event or Task updates, and leadership Warning-threshold notices that request review of an Officer record, alongside a **Needs your review** queue for Leads and Admins with pending Task completion approvals, the current-period summaries, upcoming Event discovery list, and recent Point activity described below. Informational Point and personal Warning notices stay in the inbox and do not require Dashboard follow-up. Inbox read status does not change Dashboard action items. This behavior shipped in [PR #405](https://github.com/ehuerta6/cappy-hub/pull/405); production deployment status is tracked separately.

For a selected past or future academic period, the Dashboard shows that period's active Event count, active Task count, net Points, and ranking (with restrained top-three visual markers and a period leaderboard CSV export). Past-period views are read-only. A date gap shows “No current period” and keeps the normal unfiltered workflows available.

### Mobile PWA shell — current / shipped

Cappy Hub is installable as a standalone mobile PWA (`app/manifest.ts`, PWA icons, and a minimal network-only Service Worker in `public/sw.js` with a static `/offline.html` fallback that never caches authenticated data). Opening the installed PWA lands on the personal Dashboard. Below `1024px`, primary navigation uses a fixed bottom bar (**Home, Calendar, Inbox, More**) respecting iOS safe areas; **More** opens a bottom sheet with **Events**, **Tasks**, **Officers**, **Points**, **Admin** (for Admins), the Academic Period selector, theme toggle, profile/sign-out controls, and an iOS install hint when running in Safari outside standalone mode.

### Calendar — current / shipped

The internal Calendar is a read-only combined view of non-cancelled, non-removed Event occurrences and non-removed Task due dates from their source records. It supports **Month**, **Agenda**, and **Timeline** layouts (defaulting to **Month** on desktop and **Agenda** on mobile viewports when no explicit `layout` query parameter is set), quick-view scopes (`All club`, `My schedule`, and `My branch`/`My branches`), and consistent Event/Task visibility filters (`kind=all|event|task|none`) preserved when switching between layouts. A selected academic period filters Events by Event date and Tasks by due date. Selecting an item opens its canonical Event or Task. Timeline groups entries by month and shows linked Tasks within visible Event cards. A Task remains independently accessible from the Tasks filter, and a matching Task with no visible linked Event appears as its own card. Display filters change only what is shown. Calendar is not a second source of scheduling truth and does not synchronize to Google Calendar.
