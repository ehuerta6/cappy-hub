// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navState = vi.hoisted(() => ({
  pathname: "/",
  searchParams: new URLSearchParams(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navState.pathname,
  useRouter: () => ({ refresh: navState.refresh, push: vi.fn() }),
  useSearchParams: () => navState.searchParams,
}));

vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={props.alt ?? ""} />
  ),
}));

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

vi.mock("@/components/layout/theme-toggle", () => ({
  default: () => <button type="button">Theme</button>,
}));

vi.mock("@/components/layout/academic-period-selector", () => ({
  default: () => <div data-testid="period-selector">Period</div>,
}));

vi.mock("@/app/(protected)/notifications/actions", () => ({
  markAllNotificationsRead: vi.fn(),
  openNotification: vi.fn(),
}));

import SiteNavigation from "@/components/layout/site-navigation";

describe("Mobile bottom navigation and More sheet", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  let desktopListeners: Array<(event: MediaQueryListEvent) => void>;

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    document.body.style.overflow = "";
    desktopListeners = [];
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: (
        _type: string,
        listener: (event: MediaQueryListEvent) => void,
      ) => {
        if (query === "(min-width: 1024px)") desktopListeners.push(listener);
      },
      removeEventListener: (
        _type: string,
        listener: (event: MediaQueryListEvent) => void,
      ) => {
        desktopListeners = desktopListeners.filter((item) => item !== listener);
      },
    }));
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    document.body.style.overflow = "";
    vi.unstubAllGlobals();
  });

  it("renders the 4-item mobile bottom bar, propagates period, and scopes Admin by role", async () => {
    navState.pathname = "/";
    navState.searchParams = new URLSearchParams("period=2");

    await act(async () => {
      root.render(
        <SiteNavigation
          isAdmin={false}
          unreadNotificationCount={4}
          account={<div>Account</div>}
        />,
      );
    });

    const mobileNav = container.querySelector(
      'nav[aria-label="Mobile navigation"]',
    );
    expect(mobileNav).not.toBeNull();
    expect(mobileNav?.textContent).toContain("Home");
    expect(mobileNav?.textContent).toContain("Calendar");
    expect(mobileNav?.textContent).toContain("Inbox");
    expect(mobileNav?.textContent).toContain("More");

    const inboxLink = mobileNav?.querySelector(
      'a[aria-label="Inbox, 4 unread"]',
    );
    expect(inboxLink?.getAttribute("href")).toBe("/notifications");
    expect(
      mobileNav?.querySelector('a[href="/calendar?period=2"]'),
    ).not.toBeNull();

    const moreNav = container.querySelector(
      'nav[aria-label="More destinations"]',
    );
    expect(moreNav?.querySelector('a[href="/events?period=2"]')).not.toBeNull();
    expect(moreNav?.querySelector('a[href="/tasks?period=2"]')).not.toBeNull();
    expect(moreNav?.querySelector('a[href="/admin"]')).toBeNull();

    await act(async () => {
      root.render(
        <SiteNavigation
          isAdmin={true}
          unreadNotificationCount={0}
          account={<div>Admin Account</div>}
        />,
      );
    });
    expect(moreNav?.querySelector('a[href="/admin?period=2"]')).not.toBeNull();
  });

  it("opens and closes the More sheet via Escape, locks scroll, and restores focus", async () => {
    navState.pathname = "/";
    navState.searchParams = new URLSearchParams();

    await act(async () => {
      root.render(
        <SiteNavigation
          isAdmin={false}
          unreadNotificationCount={0}
          account={<div>Account</div>}
        />,
      );
    });

    const moreButton = container.querySelector(
      'button[aria-controls="shell-controls"]',
    ) as HTMLButtonElement;
    const sheet = container.querySelector("#shell-controls") as HTMLElement;

    expect(moreButton.getAttribute("aria-expanded")).toBe("false");
    expect(sheet.getAttribute("role")).toBeNull();

    await act(async () => {
      moreButton.click();
    });

    expect(moreButton.getAttribute("aria-expanded")).toBe("true");
    expect(sheet.getAttribute("role")).toBe("dialog");
    expect(document.body.style.overflow).toBe("hidden");

    const closeButton = sheet.querySelector(
      'button[aria-label="Close More menu"]',
    ) as HTMLButtonElement;
    expect(document.activeElement).toBe(closeButton);

    // Shift+Tab from Close wraps to the last focusable control inside the sheet
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Tab",
          shiftKey: true,
          cancelable: true,
        }),
      );
    });
    expect(sheet.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(closeButton);

    // Tab from the last focusable control wraps back to Close
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Tab",
          cancelable: true,
        }),
      );
    });
    expect(document.activeElement).toBe(closeButton);

    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", cancelable: true }),
      );
    });

    expect(moreButton.getAttribute("aria-expanded")).toBe("false");
    expect(sheet.getAttribute("role")).toBeNull();
    expect(document.body.style.overflow).toBe("");
    expect(document.activeElement).toBe(moreButton);
  });

  it("closes More on desktop viewport resize and does not reopen when navigating back", async () => {
    navState.pathname = "/";
    navState.searchParams = new URLSearchParams();

    await act(async () => {
      root.render(
        <SiteNavigation
          isAdmin={false}
          unreadNotificationCount={0}
          account={<div>Account</div>}
        />,
      );
    });

    const moreButton = container.querySelector(
      'button[aria-controls="shell-controls"]',
    ) as HTMLButtonElement;

    // Open on "/" then resize to desktop >= 1024px
    await act(async () => {
      moreButton.click();
    });
    expect(moreButton.getAttribute("aria-expanded")).toBe("true");

    await act(async () => {
      for (const listener of desktopListeners) {
        listener({ matches: true } as MediaQueryListEvent);
      }
    });
    expect(moreButton.getAttribute("aria-expanded")).toBe("false");

    // Reopen on "/", navigate to "/calendar", then back to "/" — must stay closed
    await act(async () => {
      moreButton.click();
    });
    expect(moreButton.getAttribute("aria-expanded")).toBe("true");

    navState.pathname = "/calendar";
    await act(async () => {
      root.render(
        <SiteNavigation
          isAdmin={false}
          unreadNotificationCount={0}
          account={<div>Account</div>}
        />,
      );
    });
    expect(moreButton.getAttribute("aria-expanded")).toBe("false");

    navState.pathname = "/";
    await act(async () => {
      root.render(
        <SiteNavigation
          isAdmin={false}
          unreadNotificationCount={0}
          account={<div>Account</div>}
        />,
      );
    });
    expect(moreButton.getAttribute("aria-expanded")).toBe("false");
  });
});
