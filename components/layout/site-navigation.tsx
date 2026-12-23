"use client";

import {
  startTransition,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  Award,
  Bell,
  Calendar,
  CalendarDays,
  CheckSquare,
  Ellipsis,
  LayoutDashboard,
  Shield,
  Smartphone,
  Users,
  X,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  formatDateTime,
  formatNotificationDestination,
  formatNotificationMessage,
} from "@/lib/presentation";
import ThemeToggle from "@/components/layout/theme-toggle";
import AcademicPeriodSelector from "@/components/layout/academic-period-selector";
import { emitToast } from "@/components/ui/toast-region";
import { CappyMascot } from "@/components/mascot/cappy-mascot";
import type { AcademicPeriodData } from "@/lib/academic-periods";
import styles from "./site-navigation.module.css";
import { withPeriodParam } from "@/lib/period-url";
import {
  markAllNotificationsRead,
  openNotification,
} from "@/app/(protected)/notifications/actions";

const links = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/events", label: "Events", icon: CalendarDays },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/officers", label: "Officers", icon: Users },
  { href: "/points", label: "Points", icon: Award },
] as const;

const adminLinks = [
  ...links,
  { href: "/admin" as Route, label: "Admin", icon: Shield },
] as const;

const mobileMoreRoutes = new Set([
  "/events",
  "/tasks",
  "/officers",
  "/points",
  "/admin",
]);

function isIosSafariNotStandalone(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  const ua = navigator.userAgent;
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isSafari =
    /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);
  if (!isIos || !isSafari) return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  const standalone =
    nav.standalone === true ||
    window.matchMedia?.("(display-mode: standalone)").matches === true;
  return !standalone;
}

const emptySubscribe = () => () => {};

export default function SiteNavigation({
  isAdmin,
  account,
  recentNotifications,
  unreadNotificationCount,
  academicPeriods = { periods: [], currentDate: "", currentPeriodId: null },
}: {
  isAdmin: boolean;
  account: ReactNode;
  recentNotifications?: {
    id: number;
    title: string;
    message: string;
    kind: string;
    entity_type: string;
    created_at: string;
    read_at: string | null;
  }[];
  unreadNotificationCount?: number;
  academicPeriods?: AcademicPeriodData;
}) {
  recentNotifications ??= [];
  unreadNotificationCount ??= 0;
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const periodQuery = searchParams.get("period");
  const withPeriod = (href: Route): Route => withPeriodParam(href, periodQuery);
  const visibleLinks = isAdmin ? adminLinks : links;
  const mobileMoreLinks = visibleLinks.filter((item) =>
    mobileMoreRoutes.has(item.href),
  );
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    if (moreOpen) setMoreOpen(false);
  }
  const showIosInstallHint = useSyncExternalStore(
    emptySubscribe,
    isIosSafariNotStandalone,
    () => false,
  );
  const [bulkReadRevision, setBulkReadRevision] = useState<string | null>(null);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [bulkReadError, setBulkReadError] = useState("");
  const previewRevision = `${unreadNotificationCount}:${recentNotifications.map(({ id, read_at }) => `${id}:${read_at ?? ""}`).join(",")}`;
  const locallyReadAll = bulkReadRevision === previewRevision;
  const displayUnreadCount = locallyReadAll ? 0 : unreadNotificationCount;
  const notificationMenuRef = useRef<HTMLDivElement>(null);
  const notificationBellRef = useRef<HTMLButtonElement>(null);
  const moreSheetRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const moreCloseButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!notificationsOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!notificationMenuRef.current?.contains(event.target as Node))
        setNotificationsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setNotificationsOpen(false);
      notificationBellRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [notificationsOpen]);

  useEffect(() => {
    if (!moreOpen) return;
    moreCloseButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (event.defaultPrevented) return;
        event.preventDefault();
        setMoreOpen(false);
        moreButtonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab" || !moreSheetRef.current) return;
      const focusables = Array.from(
        moreSheetRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => {
        const style = window.getComputedStyle(el);
        return (
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          !el.closest("[hidden]")
        );
      });
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const activeEl = document.activeElement as HTMLElement | null;
      if (event.shiftKey) {
        if (
          !activeEl ||
          activeEl === first ||
          !moreSheetRef.current.contains(activeEl)
        ) {
          event.preventDefault();
          last.focus();
        }
      } else if (
        !activeEl ||
        activeEl === last ||
        !moreSheetRef.current.contains(activeEl)
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    const desktopQuery = window.matchMedia?.("(min-width: 1024px)");
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setMoreOpen(false);
    };
    desktopQuery?.addEventListener?.("change", closeOnDesktop);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      desktopQuery?.removeEventListener?.("change", closeOnDesktop);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [moreOpen]);

  async function markAllRead() {
    const previousRevision = bulkReadRevision;
    setBulkReadError("");
    setMarkingAllRead(true);
    setBulkReadRevision(previewRevision);
    try {
      const result = await markAllNotificationsRead();
      if (!result.ok) {
        setBulkReadRevision(previousRevision);
        setBulkReadError(result.error);
        return;
      }
      emitToast("All notifications marked as read");
      startTransition(() => router.refresh());
    } catch {
      setBulkReadRevision(previousRevision);
      setBulkReadError("Could not mark notifications as read");
    } finally {
      setMarkingAllRead(false);
    }
  }

  const active = (href: string) => {
    if (
      pathname === "/officers/catalogs" ||
      pathname.startsWith("/officers/catalogs/")
    ) {
      return href === "/admin";
    }
    return href === "/"
      ? pathname === href
      : pathname === href || pathname.startsWith(href + "/");
  };

  const inboxActive = active("/notifications");
  const moreSectionActive = mobileMoreLinks.some((item) => active(item.href));

  return (
    <>
      <header className={styles.shell}>
        <div className={styles.inner}>
          <div className={styles.brandRow}>
            <Link href={withPeriod("/")} className={styles.brand}>
              <Image
                src="/favicon.ico"
                alt=""
                aria-hidden="true"
                width={26}
                height={26}
                className="size-[26px] shrink-0"
              />
              <span className={styles.brandName}>Cappy Hub</span>
            </Link>
          </div>
          <nav aria-label="Main navigation" className={styles.nav}>
            {visibleLinks.map(({ href, label, icon: Icon }) => {
              const isActive = active(href);
              return (
                <Link
                  key={href}
                  href={withPeriod(href)}
                  aria-current={isActive ? "page" : undefined}
                  className={isActive ? styles.navActive : styles.navLink}
                >
                  <Icon
                    aria-hidden="true"
                    size={16}
                    className={styles.navIcon}
                  />
                  {label}
                </Link>
              );
            })}
          </nav>

          {moreOpen && (
            <div
              className={styles.mobileSheetBackdrop}
              aria-hidden="true"
              onClick={() => {
                setMoreOpen(false);
                moreButtonRef.current?.focus();
              }}
            />
          )}

          <div
            ref={moreSheetRef}
            id="shell-controls"
            role={moreOpen ? "dialog" : undefined}
            aria-label={moreOpen ? "More destinations and account" : undefined}
            className={`${styles.controls} ${moreOpen ? styles.controlsExpanded : styles.controlsCollapsed}`}
          >
            <div className={styles.mobileSheetHeader}>
              <span className={styles.mobileSheetTitle}>More</span>
              <button
                ref={moreCloseButtonRef}
                type="button"
                className={styles.mobileSheetClose}
                aria-label="Close More menu"
                onClick={() => {
                  setMoreOpen(false);
                  moreButtonRef.current?.focus();
                }}
              >
                <X aria-hidden="true" size={16} />
              </button>
            </div>

            <nav
              aria-label="More destinations"
              className={styles.mobileMoreGrid}
            >
              {mobileMoreLinks.map(({ href, label, icon: Icon }) => {
                const isActive = active(href);
                return (
                  <Link
                    key={href}
                    href={withPeriod(href)}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setMoreOpen(false)}
                    className={
                      isActive
                        ? styles.mobileMoreLinkActive
                        : styles.mobileMoreLink
                    }
                  >
                    <Icon
                      aria-hidden="true"
                      size={18}
                      className={styles.navIcon}
                    />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className={styles.utilityRow}>
              <div
                className={styles.notificationMenu}
                ref={notificationMenuRef}
              >
                <button
                  ref={notificationBellRef}
                  className={styles.notificationBell}
                  type="button"
                  aria-expanded={notificationsOpen}
                  aria-controls="notification-preview"
                  aria-label={`Notifications${displayUnreadCount ? `, ${displayUnreadCount} unread` : ""}`}
                  onClick={() => setNotificationsOpen((open) => !open)}
                >
                  <Bell aria-hidden="true" size={17} />
                  {displayUnreadCount > 0 && (
                    <span className={styles.notificationCount}>
                      {displayUnreadCount > 99 ? "99+" : displayUnreadCount}
                    </span>
                  )}
                </button>
                {notificationsOpen && (
                  <div
                    id="notification-preview"
                    className={styles.notificationPopover}
                  >
                    <div className={styles.notificationPopoverTitle}>
                      <span className={styles.notificationPopoverHeading}>
                        <strong>Notifications</strong>
                        <span>
                          {displayUnreadCount === 0
                            ? "All caught up"
                            : `${displayUnreadCount} unread`}
                        </span>
                      </span>
                      <div className="flex items-center gap-3">
                        {displayUnreadCount > 0 && (
                          <button
                            type="button"
                            className={styles.markAllNotificationsRead}
                            disabled={markingAllRead}
                            onClick={() => void markAllRead()}
                          >
                            {markingAllRead ? "Updating…" : "Mark all as read"}
                          </button>
                        )}
                        <Link
                          href="/notifications"
                          onClick={() => setNotificationsOpen(false)}
                        >
                          Inbox
                        </Link>
                      </div>
                    </div>
                    {bulkReadError && (
                      <p className={styles.notificationError} role="alert">
                        {bulkReadError}
                      </p>
                    )}
                    {recentNotifications.length === 0 ? (
                      <div className="flex flex-col items-center gap-2 py-5 text-center">
                        <CappyMascot scene="nap" height={48} />
                        <p className={`${styles.notificationEmpty} py-0`}>
                          You’re all caught up.
                        </p>
                      </div>
                    ) : (
                      <ul className={styles.notificationPreviewList}>
                        {recentNotifications.map((notification) => (
                          <li key={notification.id}>
                            <form action={openNotification}>
                              <input
                                type="hidden"
                                name="notification_id"
                                value={notification.id}
                              />
                              <button
                                className={`${styles.notificationPreviewButton} ${notification.read_at || locallyReadAll ? "" : styles.notificationPreviewUnread}`}
                                type="submit"
                                onClick={() => setNotificationsOpen(false)}
                              >
                                <span
                                  className={styles.notificationPreviewTitle}
                                >
                                  {notification.title}
                                </span>
                                {!notification.read_at && !locallyReadAll && (
                                  <span
                                    className={styles.notificationUnreadLabel}
                                  >
                                    Unread
                                  </span>
                                )}
                                {notification.message && (
                                  <span
                                    className={
                                      styles.notificationPreviewMessage
                                    }
                                  >
                                    {formatNotificationMessage(
                                      notification.kind,
                                      notification.message,
                                    )}
                                  </span>
                                )}
                                <span
                                  className={styles.notificationPreviewMeta}
                                >
                                  <span>
                                    {formatNotificationDestination(
                                      notification.entity_type,
                                    )}
                                  </span>
                                  <time dateTime={notification.created_at}>
                                    {formatDateTime(notification.created_at)}
                                  </time>
                                </span>
                              </button>
                            </form>
                          </li>
                        ))}
                      </ul>
                    )}
                    <Link
                      className={styles.allNotifications}
                      href="/notifications"
                      onClick={() => setNotificationsOpen(false)}
                    >
                      View all notifications
                    </Link>
                  </div>
                )}
              </div>
              <ThemeToggle />
            </div>
            <div className={styles.periodWrap}>
              <AcademicPeriodSelector {...academicPeriods} />
            </div>
            <div className={styles.account}>{account}</div>
            {showIosInstallHint && (
              <p className={styles.mobileInstallHint}>
                <Smartphone
                  aria-hidden="true"
                  size={15}
                  className="mt-0.5 shrink-0"
                />
                <span>
                  Install Cappy Hub on iPhone or iPad: tap{" "}
                  <strong>Share</strong>, then{" "}
                  <strong>Add to Home Screen</strong>.
                </span>
              </p>
            )}
          </div>
        </div>
      </header>

      <nav aria-label="Mobile navigation" className={styles.mobileBottomNav}>
        <Link
          href={withPeriod("/")}
          aria-current={active("/") ? "page" : undefined}
          className={
            active("/") ? styles.mobileNavItemActive : styles.mobileNavItem
          }
          onClick={() => setMoreOpen(false)}
        >
          <LayoutDashboard aria-hidden="true" size={20} />
          <span>Home</span>
        </Link>
        <Link
          href={withPeriod("/calendar")}
          aria-current={active("/calendar") ? "page" : undefined}
          className={
            active("/calendar")
              ? styles.mobileNavItemActive
              : styles.mobileNavItem
          }
          onClick={() => setMoreOpen(false)}
        >
          <Calendar aria-hidden="true" size={20} />
          <span>Calendar</span>
        </Link>
        <Link
          href="/notifications"
          aria-current={inboxActive ? "page" : undefined}
          aria-label={`Inbox${displayUnreadCount > 0 ? `, ${displayUnreadCount} unread` : ""}`}
          className={
            inboxActive ? styles.mobileNavItemActive : styles.mobileNavItem
          }
          onClick={() => setMoreOpen(false)}
        >
          <span className={styles.mobileNavIconWrap}>
            <Bell aria-hidden="true" size={20} />
            {displayUnreadCount > 0 && (
              <span className={styles.mobileNavBadge} aria-hidden="true">
                {displayUnreadCount > 99 ? "99+" : displayUnreadCount}
              </span>
            )}
          </span>
          <span>Inbox</span>
        </Link>
        <button
          ref={moreButtonRef}
          type="button"
          aria-expanded={moreOpen}
          aria-controls="shell-controls"
          className={
            moreOpen || moreSectionActive
              ? styles.mobileNavItemActive
              : styles.mobileNavItem
          }
          onClick={() => setMoreOpen((open) => !open)}
        >
          <Ellipsis aria-hidden="true" size={20} />
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
