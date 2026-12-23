"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, Search, X } from "lucide-react";
import { buttonClassName, InlineEmpty } from "@/components/ui";
import { emitToast } from "@/components/ui/toast-region";

export type RosterRowItem = {
  id: number;
  participationType: "volunteer" | "attendee";
  email: string | null;
  searchText: string;
  attendanceStatus: "pending" | "checked_in" | "absent";
  row: ReactNode;
};

export default function EventRosterTableClient({
  rows,
  showTimeSlots,
  canCopyEmails,
  showAttendance,
}: {
  rows: RosterRowItem[];
  showTimeSlots: boolean;
  canCopyEmails: boolean;
  showAttendance?: boolean;
}) {
  const [filter, setFilter] = useState<"all" | "volunteer" | "attendee">("all");
  const [attendanceFilter, setAttendanceFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState(false);

  const volunteerCount = rows.filter(
    (r) => r.participationType === "volunteer",
  ).length;
  const attendeeCount = rows.length - volunteerCount;
  const hasActiveFilters =
    filter !== "all" || attendanceFilter !== "all" || search.trim() !== "";

  const filteredRows = rows.filter(
    (row) =>
      (filter === "all" || row.participationType === filter) &&
      (attendanceFilter === "all" ||
        row.attendanceStatus === attendanceFilter) &&
      row.searchText
        .toLocaleLowerCase()
        .includes(search.trim().toLocaleLowerCase()),
  );

  const emails = [
    ...new Set(
      filteredRows
        .map((r) => r.email?.trim())
        .filter((email): email is string => Boolean(email)),
    ),
  ];

  function clearFilters() {
    setFilter("all");
    setAttendanceFilter("all");
    setSearch("");
  }

  async function copyEmails() {
    if (!emails.length) return;
    try {
      await navigator.clipboard.writeText(emails.join(", "));
      setCopied(true);
      emitToast(
        `Copied ${emails.length} email${emails.length === 1 ? "" : "s"}`,
      );
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      emitToast("Could not copy emails", "error");
    }
  }

  return (
    <div className="space-y-3">
      {(rows.length > 1 ||
        (canCopyEmails && emails.length > 0) ||
        showAttendance) && (
        <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-surface-muted/35 p-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            {rows.length > 0 && (
              <div
                role="group"
                aria-label="Filter roster by participation type"
                className="segmented-control segmented-control--wrap"
              >
                {(
                  [
                    { id: "all", label: `All (${rows.length})` },
                    {
                      id: "volunteer",
                      label: `Volunteers (${volunteerCount})`,
                    },
                    { id: "attendee", label: `Attendees (${attendeeCount})` },
                  ] as const
                ).map((option) => {
                  const active = filter === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      data-tone="brand"
                      onClick={() => setFilter(option.id)}
                      className="segmented-control__item"
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {showAttendance && (
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary">
                  <span>Status</span>
                  <select
                    aria-label="Filter roster by attendance status"
                    value={attendanceFilter}
                    onChange={(event) =>
                      setAttendanceFilter(event.target.value)
                    }
                    className="h-9 min-h-9 w-auto rounded-md border border-border bg-surface px-2.5 py-1 text-xs text-foreground"
                  >
                    <option value="all">All</option>
                    <option value="pending">Pending</option>
                    <option value="checked_in">Checked in</option>
                    <option value="absent">Absent</option>
                  </select>
                </label>
              )}

              <div className="relative min-w-[12rem] flex-1 sm:flex-initial">
                <Search
                  aria-hidden="true"
                  size={14}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
                />
                <input
                  type="search"
                  aria-label="Search roster"
                  placeholder="Search officers"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="h-9 min-h-9 w-full rounded-md border border-border bg-surface py-1 pl-8 pr-8 text-xs text-foreground placeholder:text-muted"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Clear officer search"
                    onClick={() => setSearch("")}
                    className="absolute right-1.5 top-1/2 inline-flex h-6 min-h-0 w-6 -translate-y-1/2 items-center justify-center rounded border-0 bg-transparent p-0 text-muted hover:bg-hover hover:text-foreground"
                  >
                    <X aria-hidden="true" size={12} />
                  </button>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="compact-action-button compact-action-button--option"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {canCopyEmails && emails.length > 0 && (
            <button
              type="button"
              onClick={() => void copyEmails()}
              className={buttonClassName({
                variant: "secondary",
                className: "h-9 min-h-9 gap-1.5 px-2.5 py-1 text-xs",
              })}
            >
              {copied ? (
                <Check aria-hidden="true" size={13} className="text-success" />
              ) : (
                <Copy aria-hidden="true" size={13} />
              )}
              <span>
                {copied
                  ? "Copied"
                  : `Copy ${filter === "all" ? "roster" : filter} emails (${emails.length})`}
              </span>
            </button>
          )}
        </div>
      )}

      {filteredRows.length === 0 ? (
        <div className="space-y-2">
          <InlineEmpty>No matching Officers.</InlineEmpty>
          {hasActiveFilters && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={clearFilters}
                className={buttonClassName({
                  variant: "secondary",
                  className: "min-h-8 px-3 py-1 text-xs",
                })}
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      ) : (
        <div
          className="table-frame table-frame--compact table-frame--keyboard-scroll overflow-x-auto rounded-lg border border-border"
          role="region"
          aria-label="Event signups"
          tabIndex={0}
        >
          <table className="min-w-full">
            <thead>
              <tr>
                <th scope="col">Officer</th>
                {showTimeSlots && <th scope="col">Time Slots</th>}
                <th scope="col">Signup</th>
                {showAttendance && <th scope="col">Attendance</th>}
                {showAttendance && <th scope="col">Points</th>}
              </tr>
            </thead>
            <tbody>{filteredRows.map((item) => item.row)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
