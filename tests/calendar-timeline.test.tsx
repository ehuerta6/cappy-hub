// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildTimelineEntries,
  findTimelineThrowback,
  groupTimelineByMonth,
  type TimelineEventRecord,
  type TimelineTaskRecord,
} from "@/app/(protected)/calendar/calendar-timeline";
import CalendarTimelineView from "@/app/(protected)/calendar/calendar-timeline-view";

const navigation = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/ui/toast-region", () => ({
  emitToast: vi.fn(),
}));

const sampleEvents: Omit<TimelineEventRecord, "linkedTasks">[] = [
  {
    id: 10,
    name: "Winter Mock Interviews",
    eventDate: "2026-12-10",
    startsAt: "2026-12-11T00:00:00.000Z", // 5:00 PM America/Denver on Dec 10
    endsAt: "2026-12-11T01:30:00.000Z",
    location: "CCSB 1.0202",
    eventType: { name: "workshop", color: "#3b82f6" },
    branches: [{ id: 1, name: "technical", color: "#0ea5e9" }],
  },
  {
    id: 5,
    name: "Fall Kickoff Meeting",
    eventDate: "2026-09-12",
    startsAt: "2026-09-12T23:00:00.000Z",
    endsAt: "2026-09-13T00:00:00.000Z",
    location: "Union East",
    eventType: { name: "general_meeting", color: "#6366f1" },
    branches: [{ id: 2, name: "operations", color: "#10b981" }],
  },
];

const sampleTasks: TimelineTaskRecord[] = [
  {
    id: 21,
    title: "Print interviewer rubrics",
    dueDate: "2026-12-09",
    dueTime: "18:00:00",
    points: 2,
    taskType: "event_prep",
    branch: { id: 1, name: "technical", color: "#0ea5e9" },
    linkedEventIds: [10],
  },
  {
    id: 22,
    title: "Publish monthly newsletter",
    dueDate: "2026-11-28",
    dueTime: null,
    points: 3,
    taskType: "marketing",
    branch: { id: 2, name: "operations", color: "#10b981" },
    linkedEventIds: [],
  },
  {
    id: 23,
    title: "Task linked to hidden event",
    dueDate: "2026-11-15",
    dueTime: null,
    points: 1,
    taskType: "logistics",
    branch: { id: 2, name: "operations", color: "#10b981" },
    linkedEventIds: [999], // Event 999 not in visible events
  },
];

describe("Calendar Timeline data model", () => {
  it("deduplicates event-linked tasks in All view, keeps unlinked/orphan tasks, and shows all tasks in Tasks view", () => {
    const allEntries = buildTimelineEntries({
      events: sampleEvents,
      tasks: sampleTasks,
      kind: "all",
    });

    // Reverse chronological order: Dec 10 event, Nov 28 task, Nov 15 orphan-linked task, Sep 12 event
    expect(allEntries.map((entry) => entry.id)).toEqual([
      "event-10",
      "task-22",
      "task-23",
      "event-5",
    ]);

    // Task 21 is nested inside Event 10 rather than duplicated standalone
    const decEvent = allEntries[0];
    expect(decEvent.kind).toBe("event");
    if (decEvent.kind === "event") {
      expect(decEvent.event.linkedTasks.map((task) => task.id)).toEqual([21]);
    }

    // In Tasks-only view, every task renders standalone so nothing is hidden
    const taskOnlyEntries = buildTimelineEntries({
      events: sampleEvents,
      tasks: sampleTasks,
      kind: "task",
    });
    expect(taskOnlyEntries.map((entry) => entry.id)).toEqual([
      "task-21",
      "task-22",
      "task-23",
    ]);
  });

  it("keeps a matching linked Task standalone when its Event is outside the selected branch", () => {
    const entries = buildTimelineEntries({
      events: sampleEvents,
      tasks: sampleTasks,
      kind: "all",
      branchId: 2,
      search: "rubrics",
    });
    expect(entries).toEqual([]);
    const task = { ...sampleTasks[0], branch: sampleEvents[1].branches[0] };
    expect(
      buildTimelineEntries({
        events: sampleEvents,
        tasks: [task],
        kind: "all",
        branchId: 2,
        search: "rubrics",
      }).map((entry) => entry.id),
    ).toEqual(["task-21"]);
  });

  it("groups entries into MonthBuckets without timezone shifts and finds a past Throwback event", () => {
    const entries = buildTimelineEntries({
      events: sampleEvents,
      tasks: sampleTasks,
      kind: "all",
    });
    const buckets = groupTimelineByMonth(entries);

    expect(buckets.map((bucket) => [bucket.monthKey, bucket.label])).toEqual([
      ["2026-12", "December 2026"],
      ["2026-11", "November 2026"],
      ["2026-09", "September 2026"],
    ]);

    const throwback = findTimelineThrowback(entries, "2026-12-11");
    expect(throwback).toEqual({
      entryId: "event-5",
      title: "Fall Kickoff Meeting",
      dateLabel: "Sep 12, 2026",
      agoLabel: "3 months ago",
    });
  });
});

describe("CalendarTimelineView interactions", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("renders Month Flags, Jump to bar, Throwback banner, nested Tasks, and filters faithfully", async () => {
    await act(async () => {
      root.render(
        <CalendarTimelineView
          events={sampleEvents}
          tasks={sampleTasks}
          todayIso="2026-12-11"
          canCreateEvent={true}
          canCreateTask={true}
        />,
      );
    });

    // Jump to bar has all 3 months
    const jumpNav = container.querySelector('nav[aria-label="Jump to month"]');
    expect(jumpNav?.textContent).toContain("December 2026");
    expect(jumpNav?.textContent).toContain("November 2026");
    expect(jumpNav?.textContent).toContain("September 2026");

    // Throwback banner is visible with Jump to event CTA
    const throwback = container.querySelector('[aria-label="Club throwback"]');
    expect(throwback?.textContent).toContain("Fall Kickoff Meeting");
    expect(throwback?.textContent).toContain("3 months ago");

    // Linked task is nested inside Event 10 card with both event and task points visible
    const eventCard = container.querySelector('[data-timeline-id="event-10"]');
    expect(eventCard?.textContent).toContain("+1.5–3 pts");
    expect(eventCard?.textContent).toContain("Linked Tasks (1)");
    expect(eventCard?.textContent).toContain("Print interviewer rubrics");
    expect(eventCard?.textContent).toContain("+2 pts");
    expect(container.querySelector('[data-timeline-id="task-21"]')).toBeNull();

    // Switching to Tasks filter reveals Task 21 as a standalone card and hides Throwback
    const tasksBtn = Array.from(
      container.querySelectorAll(
        '[aria-label="Filter Timeline entries"] button',
      ),
    ).find((btn) => btn.textContent === "Tasks") as HTMLButtonElement;

    await act(async () => {
      window.history.replaceState(
        null,
        "",
        "/calendar?layout=timeline&scope=mine",
      );
      tasksBtn.click();
    });
    expect(navigation.replace).toHaveBeenCalledWith(
      "/calendar?layout=timeline&scope=mine&kind=task",
      { scroll: false },
    );
    await act(async () => {
      root.render(
        <CalendarTimelineView
          events={sampleEvents}
          tasks={sampleTasks}
          todayIso="2026-12-11"
          initialKind="task"
          canCreateEvent={true}
          canCreateTask={true}
        />,
      );
    });

    expect(
      container.querySelector('[data-timeline-id="task-21"]'),
    ).not.toBeNull();
    expect(container.querySelector('[aria-label="Club throwback"]')).toBeNull();

    // Searching with no matches renders contextual empty state with Clear filters & create CTAs
    const searchInput = container.querySelector(
      'input[aria-label="Search Timeline entries"]',
    ) as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      setter?.call(searchInput, "nonexistent-workshop");
      searchInput.dispatchEvent(new Event("input", { bubbles: true }));
    });

    expect(container.textContent).toContain("Clear filters");
    expect(container.textContent).toContain("+ New event");
  });

  it("focuses the entry link directly and scrolls to initialFocusedItemId on mount", async () => {
    await act(async () => {
      root.render(
        <CalendarTimelineView
          events={sampleEvents}
          tasks={sampleTasks}
          todayIso="2026-12-11"
          initialFocusedItemId="event-5"
        />,
      );
    });

    const focusedCard = container.querySelector('[data-timeline-id="event-5"]');
    const titleLink = focusedCard?.querySelector("h3 a");
    expect(document.activeElement).toBe(titleLink);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it("renders Task Type using CatalogValueBadge with its catalog color", async () => {
    await act(async () => {
      root.render(
        <CalendarTimelineView
          events={[]}
          tasks={[
            {
              ...sampleTasks[1],
              taskType: "Marketing",
              taskTypeColor: "#eb34ef",
            },
          ]}
          todayIso="2026-12-11"
        />,
      );
    });

    const taskCard = container.querySelector('[data-timeline-id="task-22"]');
    const badges = Array.from(
      taskCard?.querySelectorAll(".catalog-value-badge") ?? [],
    ) as HTMLElement[];
    const typeBadge = badges.find((el) => el.textContent === "Marketing");
    expect(typeBadge).toBeDefined();
    expect(typeBadge?.style.getPropertyValue("--catalog-value-color")).toBe(
      "#eb34ef",
    );
  });
});
