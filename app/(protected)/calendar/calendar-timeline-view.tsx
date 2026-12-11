"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { ArrowUpRight, History, Link2, MapPin, Search, X } from "lucide-react";
import { Badge, CatalogValueBadge } from "@/components/ui";
import { emitToast } from "@/components/toast-region";
import {
  formatEventPointsSummary,
  formatPoints,
  formatPointsAria,
} from "@/lib/participation";
import {
  formatCalendarDate,
  formatLabel,
  formatRelativeDayCue,
  formatTaskDueTime,
} from "@/lib/presentation";
import { withPeriodParam } from "@/lib/period-url";
import {
  buildTimelineEntries,
  findTimelineThrowback,
  formatTimelineEventTime,
  groupTimelineByMonth,
  positionTimelineBuckets,
  type TimelineBranchTag,
  type TimelineEntry,
  type TimelineEventRecord,
  type TimelineKindFilter,
  type TimelineTaskRecord,
} from "./calendar-timeline";
import styles from "./calendar-timeline.module.css";

export default function CalendarTimelineView({
  events,
  tasks,
  todayIso,
  periodQuery,
  initialKind = "all",
  initialFocusedItemId,
  canCreateEvent = false,
  canCreateTask = false,
}: {
  events: Omit<TimelineEventRecord, "linkedTasks">[];
  tasks: TimelineTaskRecord[];
  todayIso: string;
  periodQuery?: string;
  initialKind?: TimelineKindFilter;
  initialFocusedItemId?: string;
  canCreateEvent?: boolean;
  canCreateTask?: boolean;
}) {
  const router = useRouter();
  const kind = initialKind;
  function setKind(next: TimelineKindFilter) {
    if (next === kind) return;
    const query = new URLSearchParams(window.location.search);
    if (next === "all") query.delete("kind");
    else query.set("kind", next);
    query.delete("focus");
    router.replace(`/calendar?${query}`, { scroll: false });
  }
  const [search, setSearch] = useState("");
  const [branchId, setBranchId] = useState<number | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(
    initialFocusedItemId ?? null,
  );
  const [liveStatus, setLiveStatus] = useState("");
  const titleLinkRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());

  const availableBranches = useMemo<TimelineBranchTag[]>(() => {
    const map = new Map<number, TimelineBranchTag>();
    for (const event of events) {
      for (const branch of event.branches) {
        map.set(branch.id, branch);
      }
    }
    for (const task of tasks) {
      if (task.branch) map.set(task.branch.id, task.branch);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [events, tasks]);

  const allEntries = useMemo(
    () => buildTimelineEntries({ events, tasks, kind: "all" }),
    [events, tasks],
  );

  const entries = useMemo(
    () =>
      buildTimelineEntries({
        events,
        tasks,
        kind,
        search,
        branchId,
      }),
    [events, tasks, kind, search, branchId],
  );

  const buckets = useMemo(() => groupTimelineByMonth(entries), [entries]);
  const positionedBuckets = useMemo(
    () => positionTimelineBuckets(buckets),
    [buckets],
  );

  const hasActiveFilters =
    kind !== "all" || search.trim().length > 0 || branchId !== null;

  const throwback = useMemo(
    () =>
      hasActiveFilters ? null : findTimelineThrowback(allEntries, todayIso),
    [allEntries, hasActiveFilters, todayIso],
  );

  const eventCount = entries.filter((entry) => entry.kind === "event").length;
  const taskCount = entries.length - eventCount;

  const focusEntry = (entryId: string) => {
    setFocusedId(entryId);
    const cardEl = cardRefs.current.get(entryId);
    const linkEl = titleLinkRefs.current.get(entryId);
    cardEl?.scrollIntoView?.({
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "center",
    });
    linkEl?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!initialFocusedItemId) return;
    const cardEl = cardRefs.current.get(initialFocusedItemId);
    const linkEl = titleLinkRefs.current.get(initialFocusedItemId);
    if (!cardEl && !linkEl) return;
    cardEl?.scrollIntoView?.({
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "center",
    });
    linkEl?.focus({ preventScroll: true });
  }, [initialFocusedItemId]);

  const jumpToMonth = (monthKey: string) => {
    const el = document.getElementById(`timeline-month-${monthKey}`);
    el?.scrollIntoView?.({
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "start",
    });
  };

  const copyEntryLink = async (entryId: string, entryTitle: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("layout", "timeline");
    url.searchParams.set("focus", entryId);
    url.searchParams.set(
      "kind",
      entryId.startsWith("task-") ? "task" : "event",
    );
    try {
      await navigator.clipboard.writeText(url.toString());
      emitToast("Timeline link copied");
      setLiveStatus(`Copied timeline link for ${entryTitle}`);
    } catch {
      emitToast("Could not copy link");
      setLiveStatus("Could not copy timeline link");
    }
  };

  const clearFilters = () => {
    setKind("all");
    setSearch("");
    setBranchId(null);
  };

  const renderDateSide = (entry: TimelineEntry, side: "left" | "right") => {
    const relCue = formatRelativeDayCue(entry.sortDate);
    const timeLabel =
      entry.kind === "event"
        ? formatTimelineEventTime(entry.event.startsAt, entry.event.endsAt)
        : entry.task.dueTime
          ? `Due ${formatTaskDueTime(entry.task.dueTime)}`
          : "Due date";
    return (
      <div
        className={`${styles.dateSide} ${side === "left" ? styles.dateSideLeft : styles.dateSideRight}`}
      >
        <span className={styles.datePrimary}>
          {formatCalendarDate(entry.sortDate)}
        </span>
        {relCue && <span className={styles.dateCue}>{relCue}</span>}
        <span className={styles.dateTime}>{timeLabel}</span>
      </div>
    );
  };

  const renderCard = (entry: TimelineEntry) => {
    const isEvent = entry.kind === "event";
    const isFocused = focusedId === entry.id;
    const entryTitle = isEvent ? entry.event.name : entry.task.title;
    const href = withPeriodParam(
      (isEvent
        ? `/events/${entry.event.id}`
        : `/tasks/${entry.task.id}`) as Route,
      periodQuery,
    );
    const mobileTimeLabel = isEvent
      ? formatTimelineEventTime(entry.event.startsAt, entry.event.endsAt)
      : entry.task.dueTime
        ? `Due ${formatTaskDueTime(entry.task.dueTime)}`
        : "Due date";

    const eventPoints = isEvent
      ? formatEventPointsSummary(
          entry.event.startsAt,
          entry.event.endsAt,
          entry.event.points,
        )
      : null;
    const hasTaskPoints =
      !isEvent &&
      typeof entry.task.points === "number" &&
      Number.isFinite(entry.task.points) &&
      entry.task.points > 0;
    const pointsLabel = isEvent
      ? eventPoints?.label
      : hasTaskPoints
        ? formatPoints(entry.task.points)
        : undefined;
    const pointsTitle = isEvent
      ? eventPoints?.title
      : hasTaskPoints
        ? `${formatPoints(entry.task.points)} on completion`
        : undefined;
    const pointsAriaLabel = isEvent
      ? eventPoints?.ariaLabel
      : hasTaskPoints
        ? `${formatPointsAria(entry.task.points)} on completion`
        : undefined;

    const footerMeta = isEvent
      ? mobileTimeLabel
      : entry.task.dueTime
        ? `Due ${formatTaskDueTime(entry.task.dueTime)}`
        : "Due date";

    const hasMetaRow = isEvent
      ? Boolean(entry.event.location) || entry.event.branches.length > 0
      : Boolean(entry.task.branch);

    return (
      <article
        ref={(node) => {
          if (node) cardRefs.current.set(entry.id, node);
          else cardRefs.current.delete(entry.id);
        }}
        data-timeline-id={entry.id}
        className={`${styles.card} ${isEvent ? styles.cardEvent : styles.cardTask} ${isFocused ? styles.cardFocused : ""}`}
      >
        <div className={styles.cardHeader}>
          <div className={styles.cardBadges}>
            <Badge tone={isEvent ? "blue" : "amber"}>
              {isEvent ? "Event" : "Task"}
            </Badge>
            {isEvent && entry.event.eventType && (
              <CatalogValueBadge color={entry.event.eventType.color}>
                {formatLabel(entry.event.eventType.name)}
              </CatalogValueBadge>
            )}
            {!isEvent && (
              <Badge tone="neutral">{formatLabel(entry.task.taskType)}</Badge>
            )}
          </div>
          {pointsLabel && (
            <span
              title={pointsTitle}
              aria-label={pointsAriaLabel}
              className={styles.pointsValue}
            >
              {pointsLabel}
            </span>
          )}
        </div>

        <p className={styles.mobileDate}>
          <span>{formatCalendarDate(entry.sortDate)}</span>
          <span aria-hidden="true">·</span>
          <span>{mobileTimeLabel}</span>
        </p>

        <h3 className={styles.cardTitle}>
          <Link
            ref={(node) => {
              if (node) titleLinkRefs.current.set(entry.id, node);
              else titleLinkRefs.current.delete(entry.id);
            }}
            href={href}
            className={styles.cardTitleLink}
          >
            {entryTitle}
          </Link>
        </h3>

        {hasMetaRow && (
          <div className={styles.cardMeta}>
            {isEvent && entry.event.location && (
              <span className={styles.metaItem}>
                <MapPin aria-hidden="true" size={13} />
                <span>{entry.event.location}</span>
              </span>
            )}
            {isEvent &&
              entry.event.branches.map((branch) => (
                <CatalogValueBadge key={branch.id} color={branch.color}>
                  {formatLabel(branch.name)}
                </CatalogValueBadge>
              ))}
            {!isEvent && entry.task.branch && (
              <CatalogValueBadge color={entry.task.branch.color}>
                {formatLabel(entry.task.branch.name)}
              </CatalogValueBadge>
            )}
          </div>
        )}

        {isEvent && entry.event.linkedTasks.length > 0 && (
          <div className={styles.nestedTasks}>
            <p className={styles.nestedTasksTitle}>
              Linked Tasks ({entry.event.linkedTasks.length})
            </p>
            <ul className={styles.nestedTaskList}>
              {entry.event.linkedTasks.map((task) => (
                <li key={task.id}>
                  <Link
                    href={withPeriodParam(
                      `/tasks/${task.id}` as Route,
                      periodQuery,
                    )}
                    className={styles.nestedTaskLink}
                  >
                    <span className="min-w-0 truncate font-medium">
                      {task.title}
                    </span>
                    <span className={styles.nestedTaskMeta}>
                      <span>Due {formatCalendarDate(task.dueDate)}</span>
                      {typeof task.points === "number" &&
                        Number.isFinite(task.points) &&
                        task.points > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              aria-label={`${formatPointsAria(task.points)} on completion`}
                              className={styles.nestedTaskPoints}
                            >
                              {formatPoints(task.points)}
                            </span>
                          </>
                        )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className={styles.cardFooter}>
          <span className={styles.cardFooterMeta}>{footerMeta}</span>
          <div className={styles.cardActions}>
            <button
              type="button"
              onClick={() => void copyEntryLink(entry.id, entryTitle)}
              className={styles.actionBtn}
              aria-label={`Copy timeline link for ${entryTitle}`}
            >
              <Link2 aria-hidden="true" size={12} />
              <span>Link</span>
            </button>
            <Link href={href} className={styles.actionOpenLink}>
              <span>Open</span>
              <ArrowUpRight aria-hidden="true" size={12} />
            </Link>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className={styles.timelineRoot}>
      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>

      {throwback && (
        <div
          className={styles.throwback}
          role="region"
          aria-label="Club throwback"
        >
          <div className={styles.throwbackCopy}>
            <History
              aria-hidden="true"
              size={14}
              className="shrink-0 text-brand"
            />
            <span className={styles.throwbackLabel}>{throwback.agoLabel}</span>
            <span aria-hidden="true" className="text-muted">
              ·
            </span>
            <span className={styles.throwbackTitle}>{throwback.title}</span>
            <span className="text-xs text-muted">({throwback.dateLabel})</span>
          </div>
          <button
            type="button"
            onClick={() => focusEntry(throwback.entryId)}
            className={styles.throwbackBtn}
          >
            Jump to event
          </button>
        </div>
      )}

      <div className={styles.toolbar}>
        <div className={styles.toolbarTop}>
          <div className={styles.toolbarControls}>
            <div className={styles.searchWrap}>
              <Search
                aria-hidden="true"
                size={14}
                className={styles.searchIcon}
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search Events and Tasks…"
                aria-label="Search Timeline entries"
                className={styles.searchInput}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className={styles.searchClear}
                >
                  <X aria-hidden="true" size={13} />
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Filter Timeline entries"
              className={styles.segmentedGroup}
            >
              {(
                [
                  { value: "all", label: "All" },
                  { value: "event", label: "Events" },
                  { value: "task", label: "Tasks" },
                ] as const
              ).map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={kind === item.value}
                  onClick={() => setKind(item.value)}
                  className={`${styles.segmentedBtn} ${kind === item.value ? styles.segmentedBtnActive : ""}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <p className={styles.toolbarCount}>
            {eventCount} event{eventCount === 1 ? "" : "s"} · {taskCount} task
            {taskCount === 1 ? "" : "s"}
          </p>
        </div>

        {availableBranches.length > 1 && (
          <div
            role="group"
            aria-label="Filter Timeline by branch"
            className={styles.branchRow}
          >
            <span className={styles.branchLabel}>Branch</span>
            <button
              type="button"
              aria-pressed={branchId === null}
              onClick={() => setBranchId(null)}
              className={`${styles.branchChip} ${branchId === null ? styles.branchChipActive : ""}`}
            >
              All branches
            </button>
            {availableBranches.map((branch) => (
              <button
                key={branch.id}
                type="button"
                aria-pressed={branchId === branch.id}
                onClick={() =>
                  setBranchId((current) =>
                    current === branch.id ? null : branch.id,
                  )
                }
                className={`${styles.branchChip} ${branchId === branch.id ? styles.branchChipActive : ""}`}
              >
                {formatLabel(branch.name)}
              </button>
            ))}
          </div>
        )}
      </div>

      {buckets.length > 1 && (
        <nav aria-label="Jump to month" className={styles.jumpBar}>
          <span className={styles.jumpLabel}>Jump to</span>
          {buckets.map((bucket) => (
            <button
              key={bucket.monthKey}
              type="button"
              onClick={() => jumpToMonth(bucket.monthKey)}
              className={styles.jumpChip}
            >
              <span>{bucket.label}</span>
              <span className={styles.jumpCount}>{bucket.entries.length}</span>
            </button>
          ))}
        </nav>
      )}

      {buckets.length === 0 ? (
        <div className={styles.emptyState}>
          <p className={styles.emptyTitle}>
            {hasActiveFilters
              ? "No Events or Tasks match your current Timeline filters."
              : "No Events or Task due dates in this Timeline view yet."}
          </p>
          <div className={styles.emptyActions}>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className={`button-secondary ${styles.emptyClearBtn}`}
              >
                Clear filters
              </button>
            )}
            {search.trim().length > 0 && canCreateEvent && (
              <Link
                href={withPeriodParam("/events/new", periodQuery)}
                className="button-primary inline-flex min-h-9 items-center rounded-md px-3 py-1.5 text-xs font-medium"
              >
                + New event
              </Link>
            )}
            {search.trim().length > 0 && canCreateTask && (
              <Link
                href={withPeriodParam("/tasks/new", periodQuery)}
                className="button-secondary inline-flex min-h-9 items-center rounded-md border px-3 py-1.5 text-xs font-medium"
              >
                + New task
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className={styles.timeline}>
          <div className={styles.spine} aria-hidden="true" />
          {positionedBuckets.map((bucket) => (
            <section
              key={bucket.monthKey}
              id={`timeline-month-${bucket.monthKey}`}
              aria-label={bucket.label}
              className={styles.monthSection}
            >
              <div className={styles.monthFlagRow}>
                <h2 className={styles.monthFlag}>
                  <span>{bucket.label}</span>
                  <span className={styles.monthFlagCount}>
                    {bucket.items.length}
                  </span>
                </h2>
              </div>

              {bucket.items.map(({ entry, side }) => (
                <div
                  key={entry.id}
                  className={`${styles.item} ${side === "left" ? styles.itemLeft : styles.itemRight}`}
                >
                  <div className={styles.slotLeft}>
                    {side === "left"
                      ? renderCard(entry)
                      : renderDateSide(entry, "left")}
                  </div>
                  <div className={styles.nodeCol} aria-hidden="true">
                    <span
                      className={`${styles.dot} ${entry.kind === "event" ? styles.dotEvent : styles.dotTask}`}
                    />
                  </div>
                  <div className={styles.slotRight}>
                    {side === "right"
                      ? renderCard(entry)
                      : renderDateSide(entry, "right")}
                  </div>
                </div>
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
