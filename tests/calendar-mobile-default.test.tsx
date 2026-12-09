// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Route } from "next";

const replaceMock = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock }),
}));

import CalendarMobileDefault from "@/app/(protected)/calendar/calendar-mobile-default";

describe("CalendarMobileDefault", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    replaceMock.mockReset();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.unstubAllGlobals();
  });

  it("redirects to Agenda on mobile viewports when layout is not explicit", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));

    await act(async () => {
      root.render(
        <CalendarMobileDefault
          hasExplicitLayout={false}
          agendaHref={"/calendar?layout=agenda" as Route}
        />,
      );
    });

    expect(replaceMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenCalledWith("/calendar?layout=agenda");
  });

  it("does not redirect on desktop viewports or when layout is explicit", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));

    await act(async () => {
      root.render(
        <CalendarMobileDefault
          hasExplicitLayout={false}
          agendaHref={"/calendar?layout=agenda" as Route}
        />,
      );
    });
    expect(replaceMock).not.toHaveBeenCalled();

    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    await act(async () => {
      root.render(
        <CalendarMobileDefault
          hasExplicitLayout={true}
          agendaHref={"/calendar?layout=agenda" as Route}
        />,
      );
    });
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
