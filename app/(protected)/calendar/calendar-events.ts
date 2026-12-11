import type { EventInput } from "@fullcalendar/react";
import {
  formatEventPointsSummary,
  formatPoints,
  formatPointsAria,
} from "@/lib/participation";
import { formatCalendarDate, formatEventSchedule } from "@/lib/presentation";

export type CalendarEntryKind = "event" | "task";
export type CalendarEntry = EventInput & {
  extendedProps: {
    kind: CalendarEntryKind;
    description: string;
    pointsLabel?: string;
    pointsCompactLabel?: string;
    pointsTitle?: string;
    pointsAriaLabel?: string;
  };
};

export function filterCalendarEntries(
  entries: CalendarEntry[],
  visible: Record<CalendarEntryKind, boolean>,
) {
  return entries.filter((entry) => visible[entry.extendedProps.kind]);
}

export type CalendarEventOccurrence = {
  id: number;
  name: string;
  starts_at: string;
  ends_at: string;
  participation_points_per_hour_at_end?: number | null;
  participation_rate_version?: string;
  event_time_slots?: readonly { id: number }[] | null;
};

export type CalendarTaskOccurrence = {
  id: number;
  title: string;
  due_date: string;
  points?: number | null;
};

/** Maps canonical Events (or future event occurrences) into calendar entries. */
export function mapEventOccurrences(
  events: CalendarEventOccurrence[],
): CalendarEntry[] {
  return events.map((event) => {
    const pts = formatEventPointsSummary(event.starts_at, event.ends_at, event);
    return {
      id: `event-${event.id}-${event.starts_at}`,
      title: event.name,
      start: event.starts_at,
      end: event.ends_at,
      allDay: false,
      url: `/events/${event.id}`,
      className: "calendar-entry-event",
      color: "var(--info-bg)",
      contrastColor: "var(--info)",
      extendedProps: {
        kind: "event",
        description: `Event: ${event.name}, ${formatEventSchedule(event.starts_at, event.ends_at)} (America/Denver)${pts ? `, ${pts.ariaLabel}` : ""}`,
        pointsLabel: pts?.label,
        pointsCompactLabel: pts?.compactLabel,
        pointsTitle: pts?.title,
        pointsAriaLabel: pts?.ariaLabel,
      },
    };
  });
}

/** Maps canonical Tasks (or future task occurrences) without parsing SQL dates. */
export function mapTaskOccurrences(
  tasks: CalendarTaskOccurrence[],
): CalendarEntry[] {
  return tasks.map((task) => {
    const hasPoints =
      typeof task.points === "number" &&
      Number.isFinite(task.points) &&
      task.points > 0;
    const pointsLabel = hasPoints ? formatPoints(task.points!) : undefined;
    const pointsCompactLabel = hasPoints
      ? `+${task.points!.toLocaleString("en-US", { maximumFractionDigits: 2 })}p`
      : undefined;
    const pointsAriaLabel = hasPoints
      ? `${formatPointsAria(task.points!)} on completion`
      : undefined;
    return {
      id: `task-${task.id}-${task.due_date}`,
      title: task.title,
      start: task.due_date,
      allDay: true,
      url: `/tasks/${task.id}`,
      className: "calendar-entry-task",
      color: "var(--surface-muted)",
      contrastColor: "var(--foreground)",
      extendedProps: {
        kind: "task",
        description: `Task: ${task.title}, due ${formatCalendarDate(task.due_date)}${pointsAriaLabel ? `, ${pointsAriaLabel}` : ""}`,
        pointsLabel,
        pointsCompactLabel,
        pointsTitle: pointsLabel ? `${pointsLabel} on completion` : undefined,
        pointsAriaLabel,
      },
    };
  });
}
