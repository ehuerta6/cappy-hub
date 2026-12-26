import { denverParts } from "@/lib/event-time";
import { formatCalendarDate } from "@/lib/presentation";

export type TimelineBranchTag = {
  id: number;
  name: string;
  color: string;
};

export type TimelineTaskRecord = {
  id: number;
  title: string;
  dueDate: string; // YYYY-MM-DD pure SQL date
  dueTime: string | null; // HH:MM(:SS)
  points: number;
  taskType: string;
  taskTypeColor?: string | null;
  branch: TimelineBranchTag | null;
  linkedEventIds: number[];
};

export type TimelineEventRecord = {
  id: number;
  name: string;
  eventDate: string; // YYYY-MM-DD in America/Denver
  startsAt: string; // ISO instant
  endsAt: string; // ISO instant
  location: string | null;
  points?: Pick<
    import("./calendar-events").CalendarEventOccurrence,
    | "participation_points_per_hour_at_end"
    | "participation_rate_version"
    | "event_time_slots"
  >;
  eventType: { name: string; color: string } | null;
  branches: TimelineBranchTag[];
  linkedTasks: TimelineTaskRecord[];
};

export type TimelineEntry =
  | {
      kind: "event";
      id: string;
      sortDate: string; // YYYY-MM-DD
      sortTime: string; // HH:MM for deterministic tie-breaking
      event: TimelineEventRecord;
    }
  | {
      kind: "task";
      id: string;
      sortDate: string; // YYYY-MM-DD
      sortTime: string; // HH:MM
      task: TimelineTaskRecord;
    };

export interface TimelineMonthBucket {
  monthKey: string; // "2026-12"
  label: string; // "December 2026"
  entries: TimelineEntry[];
}

export interface TimelineThrowback {
  entryId: string;
  title: string;
  dateLabel: string;
  agoLabel: string;
}

export type TimelineKindFilter = "all" | "event" | "task" | "none";

const denverTimeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Denver",
});

/** Format only the Denver time range for an Event (e.g. "5:00–6:30 PM"). */
export function formatTimelineEventTime(
  startsAt: string,
  endsAt: string,
): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const startParts = denverTimeFormatter.formatToParts(start);
  const endParts = denverTimeFormatter.formatToParts(end);
  const samePeriod =
    startParts.find((part) => part.type === "dayPeriod")?.value ===
    endParts.find((part) => part.type === "dayPeriod")?.value;
  const startLabel = samePeriod
    ? startParts
        .filter((part) => part.type !== "dayPeriod")
        .map((part) => part.value)
        .join("")
        .trim()
    : denverTimeFormatter.format(start);
  return `${startLabel}–${denverTimeFormatter.format(end)}`;
}

/** Format a YYYY-MM month key without timezone shifts. */
export function formatTimelineMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return monthKey;
  return new Date(Date.UTC(year, month - 1, 15, 12)).toLocaleDateString(
    "en-US",
    {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    },
  );
}

function normalizeQuery(value: string): string {
  return value.trim().toLowerCase();
}

function matchesEventFilter(
  event: Omit<TimelineEventRecord, "linkedTasks">,
  query: string,
  branchId: number | null,
): boolean {
  if (
    branchId !== null &&
    !event.branches.some((branch) => branch.id === branchId)
  ) {
    return false;
  }
  if (!query) return true;
  const haystack = [
    event.name,
    event.location ?? "",
    event.eventType?.name ?? "",
    ...event.branches.map((branch) => branch.name),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function matchesTaskFilter(
  task: TimelineTaskRecord,
  query: string,
  branchId: number | null,
): boolean {
  if (branchId !== null && task.branch?.id !== branchId) {
    return false;
  }
  if (!query) return true;
  const haystack = [task.title, task.taskType, task.branch?.name ?? ""]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

/**
 * Unifies Events and Tasks into a single reverse-chronological TimelineEntry
 * list sorted by pure calendar YYYY-MM-DD date (most recent first).
 *
 * Deduplication rule:
 * - In "all" view, Tasks linked to a visible Event via task_events are nested
 *   inside that Event card (`event.linkedTasks`) and excluded as standalone
 *   Task cards so the feed stays clean.
 * - In "task" view, every matching Task renders as a standalone card so the
 *   filter is completely faithful.
 * - If a Task is linked to an Event that is not visible (e.g. filtered out by
 *   scope or search), it remains visible as a standalone Task card.
 */
export function buildTimelineEntries({
  events,
  tasks,
  kind = "all",
  search = "",
  branchId = null,
}: {
  events: Omit<TimelineEventRecord, "linkedTasks">[];
  tasks: TimelineTaskRecord[];
  kind?: TimelineKindFilter;
  search?: string;
  branchId?: number | null;
}): TimelineEntry[] {
  if (kind === "none") return [];
  const query = normalizeQuery(search);

  const matchingTasks = tasks.filter((task) =>
    matchesTaskFilter(task, query, branchId),
  );
  const matchingTaskIds = new Set(matchingTasks.map((task) => task.id));

  // Build map of eventId -> linked tasks (sorted by dueDate asc inside the card)
  const tasksByEventId = new Map<number, TimelineTaskRecord[]>();
  for (const task of tasks) {
    // Only attach tasks that pass branch filter (and if searching, either the
    // task itself or its parent event matches).
    if (branchId !== null && task.branch?.id !== branchId) continue;
    for (const eventId of task.linkedEventIds) {
      const bucket = tasksByEventId.get(eventId) ?? [];
      bucket.push(task);
      tasksByEventId.set(eventId, bucket);
    }
  }
  for (const bucket of tasksByEventId.values()) {
    bucket.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id - b.id);
  }

  const visibleEvents =
    kind === "task"
      ? []
      : events.filter((event) => {
          if (matchesEventFilter(event, query, branchId)) return true;
          if (
            branchId !== null &&
            !event.branches.some((branch) => branch.id === branchId)
          )
            return false;
          // In "all" view with a search query, keep an event if one of its linked tasks matched
          if (kind === "all" && query) {
            const linked = tasksByEventId.get(event.id) ?? [];
            return linked.some((task) => matchingTaskIds.has(task.id));
          }
          return false;
        });

  const visibleEventIds = new Set(visibleEvents.map((event) => event.id));

  const entries: TimelineEntry[] = [];

  for (const event of visibleEvents) {
    const startParts = denverParts(event.startsAt);
    const sortDate = /^\d{4}-\d{2}-\d{2}$/.test(event.eventDate)
      ? event.eventDate
      : startParts.date;
    const linked = (tasksByEventId.get(event.id) ?? []).filter(
      (task) =>
        !query ||
        matchingTaskIds.has(task.id) ||
        matchesEventFilter(event, query, branchId),
    );
    entries.push({
      kind: "event",
      id: `event-${event.id}`,
      sortDate,
      sortTime: startParts.time,
      event: {
        ...event,
        eventDate: sortDate,
        linkedTasks: linked,
      },
    });
  }

  if (kind !== "event") {
    for (const task of matchingTasks) {
      // Deduplicate in "all" view when at least one linked Event is already visible
      const nestedUnderVisibleEvent =
        kind === "all" &&
        task.linkedEventIds.some((eventId) => visibleEventIds.has(eventId));
      if (nestedUnderVisibleEvent) continue;
      entries.push({
        kind: "task",
        id: `task-${task.id}`,
        sortDate: task.dueDate,
        sortTime: task.dueTime ? task.dueTime.slice(0, 5) : "23:59",
        task,
      });
    }
  }

  entries.sort((a, b) => {
    const dateDiff = b.sortDate.localeCompare(a.sortDate);
    if (dateDiff !== 0) return dateDiff;
    const timeDiff = b.sortTime.localeCompare(a.sortTime);
    if (timeDiff !== 0) return timeDiff;
    return b.id.localeCompare(a.id);
  });

  return entries;
}

export interface PositionedTimelineItem {
  entry: TimelineEntry;
  side: "left" | "right";
}

export interface PositionedTimelineMonthBucket {
  monthKey: string;
  label: string;
  items: PositionedTimelineItem[];
}

/** Assigns continuous alternating left/right sides across MonthBuckets. */
export function positionTimelineBuckets(
  buckets: TimelineMonthBucket[],
): PositionedTimelineMonthBucket[] {
  const positioned: PositionedTimelineMonthBucket[] = [];
  let runningIndex = 0;
  for (const bucket of buckets) {
    const items: PositionedTimelineItem[] = [];
    for (const entry of bucket.entries) {
      items.push({
        entry,
        side: runningIndex % 2 === 0 ? "left" : "right",
      });
      runningIndex += 1;
    }
    positioned.push({
      monthKey: bucket.monthKey,
      label: bucket.label,
      items,
    });
  }
  return positioned;
}

/** Groups consecutive TimelineEntries into MonthBuckets (YYYY-MM). */
export function groupTimelineByMonth(
  entries: TimelineEntry[],
): TimelineMonthBucket[] {
  const buckets: TimelineMonthBucket[] = [];
  for (const entry of entries) {
    const monthKey = entry.sortDate.slice(0, 7);
    const last = buckets[buckets.length - 1];
    if (last && last.monthKey === monthKey) {
      last.entries.push(entry);
    } else {
      buckets.push({
        monthKey,
        label: formatTimelineMonthLabel(monthKey),
        entries: [entry],
      });
    }
  }
  return buckets;
}

function isoDateToUtcDays(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return null;
  return Math.floor(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) /
      86_400_000,
  );
}

function formatAgoLabel(daysAgo: number): string {
  if (daysAgo >= 335 && daysAgo <= 395) return "1 year ago";
  if (daysAgo > 395) {
    const years = Math.round(daysAgo / 365);
    return years === 1 ? "1 year ago" : `${years} years ago`;
  }
  if (daysAgo >= 45) {
    const months = Math.round(daysAgo / 30);
    return months === 1 ? "1 month ago" : `${months} months ago`;
  }
  const weeks = Math.max(1, Math.round(daysAgo / 7));
  return weeks === 1 ? "1 week ago" : `${weeks} weeks ago`;
}

/**
 * Finds a notable past Event (>= 28 days before todayIso) to highlight in the
 * optional Throwback banner when no filters are active.
 */
export function findTimelineThrowback(
  entries: TimelineEntry[],
  todayIso: string,
): TimelineThrowback | null {
  const todayDays = isoDateToUtcDays(todayIso);
  if (todayDays === null) return null;

  const pastEvents = entries
    .filter((entry): entry is Extract<TimelineEntry, { kind: "event" }> => {
      if (entry.kind !== "event") return false;
      const entryDays = isoDateToUtcDays(entry.sortDate);
      return entryDays !== null && todayDays - entryDays >= 28;
    })
    .map((entry) => {
      const daysAgo = todayDays - (isoDateToUtcDays(entry.sortDate) ?? 0);
      return { entry, daysAgo };
    });

  if (pastEvents.length === 0) return null;

  // Prefer an event closest to ~1 year ago (335–395d), otherwise the most recent past milestone >= 28d
  const anniversary = pastEvents
    .filter((item) => item.daysAgo >= 335 && item.daysAgo <= 395)
    .sort((a, b) => Math.abs(a.daysAgo - 365) - Math.abs(b.daysAgo - 365))[0];
  const chosen = anniversary ?? pastEvents[0];

  return {
    entryId: chosen.entry.id,
    title: chosen.entry.event.name,
    dateLabel: formatCalendarDate(chosen.entry.sortDate),
    agoLabel: formatAgoLabel(chosen.daysAgo),
  };
}
