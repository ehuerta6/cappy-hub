import type { SupabaseClient } from "@supabase/supabase-js";
import type { CalendarEventOccurrence } from "./calendar-events";
import type { Database } from "@/lib/database.types";

export const CALENDAR_QUERY_PAGE_SIZE = 500;

type CalendarPage<T> = {
  data: T[] | null;
  error: unknown;
};

/** Fetches every row from a query factory using bounded, contiguous ranges. */
export async function fetchAllCalendarPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<CalendarPage<T>>,
): Promise<T[]> {
  const rows: T[] = [];

  for (let from = 0; ; from += CALENDAR_QUERY_PAGE_SIZE) {
    const { data, error } = await fetchPage(
      from,
      from + CALENDAR_QUERY_PAGE_SIZE - 1,
    );

    if (error || data === null)
      throw new Error("Failed to load calendar entries");

    rows.push(...data);
    if (data.length < CALENDAR_QUERY_PAGE_SIZE) return rows;
  }
}

export function fetchCalendarRecords(supabase: SupabaseClient<Database>) {
  return Promise.all([
    fetchAllCalendarPages((from, to) =>
      supabase
        .from("events")
        .select(
          "id,name,starts_at,ends_at,participation_points_per_hour_at_end,participation_rate_version,event_time_slots(id)",
        )
        .is("deleted_at", null)
        .neq("status", "cancelled")
        .order("starts_at")
        .order("id")
        .range(from, to),
    ),
    fetchAllCalendarPages((from, to) =>
      supabase
        .from("tasks")
        .select("id,title,due_date,points")
        .is("removed_at", null)
        .is("no_longer_needed_at", null)
        .order("due_date")
        .order("id")
        .range(from, to),
    ),
  ]);
}

export type CalendarScopeFilter = {
  officerId?: number;
  branchIds?: number[];
};

export function fetchCalendarRecordsForRange(
  supabase: SupabaseClient<Database>,
  range: { start: string; end: string; startDate: string; endDate: string },
  period?: { from: string; through: string },
  scopeFilter?: CalendarScopeFilter,
) {
  const filterByOfficer = scopeFilter?.officerId !== undefined;
  const filterByBranches =
    !filterByOfficer &&
    scopeFilter?.branchIds !== undefined &&
    scopeFilter.branchIds.length > 0;
  return Promise.all([
    fetchAllCalendarPages((from, to) => {
      const select = filterByOfficer
        ? "id,name,starts_at,ends_at,participation_points_per_hour_at_end,participation_rate_version,event_time_slots(id),my_signup:event_officers!inner(officer_id,removed_at)"
        : filterByBranches
          ? "id,name,starts_at,ends_at,participation_points_per_hour_at_end,participation_rate_version,event_time_slots(id),scope_branch:event_branches!inner(branch_id)"
          : "id,name,starts_at,ends_at,participation_points_per_hour_at_end,participation_rate_version,event_time_slots(id)";
      let query = supabase
        .from("events")
        .select(select)
        .is("deleted_at", null)
        .neq("status", "cancelled")
        .lt("starts_at", range.end)
        .gt("ends_at", range.start)
        .order("starts_at")
        .order("id");
      if (filterByOfficer) {
        query = query
          .eq("my_signup.officer_id", scopeFilter.officerId!)
          .is("my_signup.removed_at", null);
      } else if (filterByBranches) {
        query = query.in("scope_branch.branch_id", scopeFilter.branchIds!);
      }
      if (period)
        query = query
          .gte("event_date", period.from)
          .lte("event_date", period.through);
      return query.range(from, to) as PromiseLike<
        CalendarPage<CalendarEventOccurrence>
      >;
    }),
    fetchAllCalendarPages((from, to) => {
      const select = filterByOfficer
        ? "id,title,due_date,points,my_assignment:task_officer_assignments!inner(officer_id,removed_at)"
        : "id,title,due_date,points";
      let query = supabase
        .from("tasks")
        .select(select)
        .is("removed_at", null)
        .is("no_longer_needed_at", null)
        .gte("due_date", range.startDate)
        .lt("due_date", range.endDate)
        .order("due_date")
        .order("id");
      if (filterByOfficer) {
        query = query
          .eq("my_assignment.officer_id", scopeFilter.officerId!)
          .is("my_assignment.removed_at", null);
      } else if (filterByBranches) {
        query = query.in("branch_id", scopeFilter.branchIds!);
      }
      if (period)
        query = query
          .gte("due_date", period.from)
          .lte("due_date", period.through);
      return query.range(from, to) as PromiseLike<
        CalendarPage<{
          id: number;
          title: string;
          due_date: string;
          points?: number | null;
        }>
      >;
    }),
  ]);
}

type RawTimelineEventRow = {
  id: number;
  name: string;
  event_date: string;
  starts_at: string;
  ends_at: string;
  location: string | null;
  participation_points_per_hour_at_end?: number | null;
  participation_rate_version?: string;
  event_time_slots?: { id: number }[] | null;
  event_types:
    { name: string; color: string } | { name: string; color: string }[] | null;
  event_branches:
    | {
        branches:
          | { id: number; name: string; color: string }
          | { id: number; name: string; color: string }[]
          | null;
      }[]
    | null;
};

type RawTimelineTaskRow = {
  id: number;
  title: string;
  due_date: string;
  due_time: string | null;
  points: number;
  task_type: string;
  task_types:
    { name: string; color: string } | { name: string; color: string }[] | null;
  branches:
    | { id: number; name: string; color: string }
    | { id: number; name: string; color: string }[]
    | null;
  task_events: { event_id: number }[] | null;
};

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

/**
 * Fetches rich Event and Task records for the Calendar Visual Timeline,
 * including Event/Task types, branches, points, and task_events links for deduplication.
 */
export async function fetchTimelineRecords(
  supabase: SupabaseClient<Database>,
  period?: { from: string; through: string },
  scopeFilter?: CalendarScopeFilter,
) {
  const filterByOfficer = scopeFilter?.officerId !== undefined;
  const filterByBranches =
    !filterByOfficer &&
    scopeFilter?.branchIds !== undefined &&
    scopeFilter.branchIds.length > 0;

  const [rawEvents, rawTasks] = await Promise.all([
    fetchAllCalendarPages((from, to) => {
      const baseSelect =
        "id,name,event_date,starts_at,ends_at,location,participation_points_per_hour_at_end,participation_rate_version,event_time_slots(id),event_types(name,color),event_branches(branches(id,name,color))";
      const select = filterByOfficer
        ? `${baseSelect},my_signup:event_officers!inner(officer_id,removed_at)`
        : filterByBranches
          ? `${baseSelect},scope_branch:event_branches!inner(branch_id)`
          : baseSelect;
      let query = supabase
        .from("events")
        .select(select)
        .is("deleted_at", null)
        .neq("status", "cancelled")
        .order("starts_at", { ascending: false })
        .order("id", { ascending: false });
      if (filterByOfficer) {
        query = query
          .eq("my_signup.officer_id", scopeFilter.officerId!)
          .is("my_signup.removed_at", null);
      } else if (filterByBranches) {
        query = query.in("scope_branch.branch_id", scopeFilter.branchIds!);
      }
      if (period) {
        query = query
          .gte("event_date", period.from)
          .lte("event_date", period.through);
      }
      return query.range(from, to) as PromiseLike<
        CalendarPage<RawTimelineEventRow>
      >;
    }),
    fetchAllCalendarPages((from, to) => {
      const baseSelect =
        "id,title,due_date,due_time,points,task_type,task_types(name,color),branches(id,name,color),task_events(event_id)";
      const select = filterByOfficer
        ? `${baseSelect},my_assignment:task_officer_assignments!inner(officer_id,removed_at)`
        : baseSelect;
      let query = supabase
        .from("tasks")
        .select(select)
        .is("removed_at", null)
        .is("no_longer_needed_at", null)
        .order("due_date", { ascending: false })
        .order("id", { ascending: false });
      if (filterByOfficer) {
        query = query
          .eq("my_assignment.officer_id", scopeFilter.officerId!)
          .is("my_assignment.removed_at", null);
      } else if (filterByBranches) {
        query = query.in("branch_id", scopeFilter.branchIds!);
      }
      if (period) {
        query = query
          .gte("due_date", period.from)
          .lte("due_date", period.through);
      }
      return query.range(from, to) as PromiseLike<
        CalendarPage<RawTimelineTaskRow>
      >;
    }),
  ]);

  const events = rawEvents.map((row) => {
    const eventType = unwrapSingle(row.event_types);
    const seenBranches = new Map<
      number,
      { id: number; name: string; color: string }
    >();
    for (const link of row.event_branches ?? []) {
      const branch = unwrapSingle(link.branches);
      if (branch) seenBranches.set(branch.id, branch);
    }
    return {
      id: row.id,
      name: row.name,
      eventDate: row.event_date,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      location: row.location,
      points: {
        participation_points_per_hour_at_end:
          row.participation_points_per_hour_at_end,
        participation_rate_version: row.participation_rate_version,
        event_time_slots: row.event_time_slots,
      },
      eventType: eventType
        ? { name: eventType.name, color: eventType.color }
        : null,
      branches: [...seenBranches.values()],
    };
  });

  const tasks = rawTasks.map((row) => {
    const branch = unwrapSingle(row.branches);
    const taskTypeObj = unwrapSingle(row.task_types);
    return {
      id: row.id,
      title: row.title,
      dueDate: row.due_date,
      dueTime: row.due_time,
      points: row.points,
      taskType: taskTypeObj?.name ?? row.task_type,
      taskTypeColor: taskTypeObj?.color ?? null,
      branch: branch
        ? { id: branch.id, name: branch.name, color: branch.color }
        : null,
      linkedEventIds: (row.task_events ?? []).map((link) => link.event_id),
    };
  });

  return { events, tasks };
}
