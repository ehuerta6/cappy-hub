import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));

const harness = vi.hoisted(() => ({
  renders: 0,
  lastInitialKind: undefined as string | undefined,
  mobileDefaultProps: undefined as
    { hasExplicitLayout: boolean; agendaHref: string } | undefined,
}));

vi.mock("@/lib/academic-periods", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/academic-periods")>()),
  getAcademicPeriodData: async () => ({
    periods: [],
    currentDate: "2026-11-01",
    currentPeriodId: null,
  }),
}));

vi.mock("@/app/(protected)/calendar/calendar-mobile-default", () => ({
  default: (props: { hasExplicitLayout: boolean; agendaHref: string }) => {
    harness.mobileDefaultProps = props;
    return null;
  },
}));

vi.mock("@/app/(protected)/calendar/calendar-view", () => ({
  default: (props: { initialKind?: string }) => {
    harness.renders += 1;
    harness.lastInitialKind = props.initialKind;
    return null;
  },
}));

import CalendarPage from "@/app/(protected)/calendar/page";

it("renders the Calendar shell without loading records outside the visible range", async () => {
  harness.renders = 0;
  harness.lastInitialKind = undefined;
  harness.mobileDefaultProps = undefined;
  const html = renderToStaticMarkup(await CalendarPage({}));

  expect(html).toContain("Calendar");
  expect(html).toContain("Events and Task due dates");
  expect(harness.renders).toBe(1);
  expect(harness.lastInitialKind).toBe("all");
  expect(harness.mobileDefaultProps).toEqual({
    hasExplicitLayout: false,
    agendaHref: "/calendar?layout=agenda",
  });
});

it.each(["task", "none"])(
  "preserves %s across Month and Agenda links",
  async (kind) => {
    harness.renders = 0;
    harness.lastInitialKind = undefined;
    harness.mobileDefaultProps = undefined;
    renderToStaticMarkup(
      await CalendarPage({
        searchParams: Promise.resolve({ layout: "month", kind }),
      }),
    );

    expect(harness.lastInitialKind).toBe(kind);
    expect(harness.mobileDefaultProps).toBeDefined();
    const mobileDefaultProps = harness.mobileDefaultProps!;
    expect(mobileDefaultProps.hasExplicitLayout).toBe(true);
    const agendaUrl = new URL(
      mobileDefaultProps.agendaHref,
      "https://cappyhub.local",
    );
    expect(agendaUrl.pathname).toBe("/calendar");
    expect(agendaUrl.searchParams.get("kind")).toBe(kind);
    expect(agendaUrl.searchParams.get("layout")).toBe("agenda");
  },
);

it("keeps CalendarView mounted with the same key when kind filter changes", async () => {
  const allTree = await CalendarPage({
    searchParams: Promise.resolve({ layout: "month" }),
  });
  const taskTree = await CalendarPage({
    searchParams: Promise.resolve({ layout: "month", kind: "task" }),
  });

  const findCalendarKey = (node: unknown): string | null => {
    if (!node || typeof node !== "object") return null;
    if (Array.isArray(node)) {
      for (const child of node) {
        const found = findCalendarKey(child);
        if (found) return found;
      }
      return null;
    }
    const element = node as {
      key?: string | null;
      props?: { initialKind?: string; children?: unknown };
    };
    if (element.props && "initialKind" in element.props) {
      return element.key ?? null;
    }
    return findCalendarKey(element.props?.children);
  };

  expect(findCalendarKey(allTree)).toBeTruthy();
  expect(findCalendarKey(allTree)).toBe(findCalendarKey(taskTree));
});
