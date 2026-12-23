"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { formatDateTime } from "@/lib/presentation";
import { emitToast } from "@/components/ui/toast-region";
import { Badge } from "@/components/ui";

type AttendanceTarget = "checked_in" | "absent" | "pending";

export default function EventAttendanceCell({
  eventId,
  officerId,
  slotId,
  checkedInAt,
  absentAt,
  canCorrect,
  pending,
}: {
  eventId: number;
  officerId: number;
  slotId: number | null;
  checkedInAt: string | null;
  absentAt: string | null;
  canCorrect: boolean;
  pending: boolean;
}) {
  const router = useRouter();
  const [busyTarget, setBusyTarget] = useState<AttendanceTarget | null>(null);
  const [error, setError] = useState("");

  const state: AttendanceTarget = checkedInAt
    ? "checked_in"
    : absentAt || !pending
      ? "absent"
      : "pending";

  async function setStatus(target: AttendanceTarget) {
    if (busyTarget !== null) return;
    setBusyTarget(target);
    setError("");
    const { error: rpcError } = await createClient().rpc(
      "set_event_attendance",
      {
        p_event_id: eventId,
        p_officer_id: officerId,
        ...(target === "pending"
          ? {}
          : { p_checked_in: target === "checked_in" }),
        ...(slotId === null ? {} : { p_slot_id: slotId }),
      },
    );
    setBusyTarget(null);
    if (rpcError) {
      setError("Could not save attendance.");
    } else {
      emitToast(
        target === "checked_in"
          ? "Marked checked in"
          : target === "absent"
            ? "Marked absent"
            : "Marked pending",
      );
      router.refresh();
    }
  }

  const options: {
    target: AttendanceTarget;
    label: string;
    tone: "success" | "brand" | "danger";
  }[] = [
    { target: "checked_in", label: "Checked in", tone: "success" },
    ...(pending
      ? [
          {
            target: "pending" as const,
            label: "Pending",
            tone: "brand" as const,
          },
        ]
      : []),
    { target: "absent", label: "Absent", tone: "danger" },
  ];

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        {canCorrect ? (
          <div
            role="group"
            aria-label="Attendance status"
            className="segmented-control"
          >
            {options.map(({ target, label, tone }) => {
              const active = state === target;
              return (
                <button
                  key={target}
                  type="button"
                  disabled={busyTarget !== null || active}
                  aria-pressed={active}
                  aria-busy={busyTarget === target}
                  onClick={() => void setStatus(target)}
                  className="segmented-control__item"
                  data-tone={tone}
                >
                  {busyTarget === target ? "Saving…" : label}
                </button>
              );
            })}
          </div>
        ) : state === "checked_in" ? (
          <Badge tone="green">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 aria-hidden="true" size={12} />
              <span>Checked in</span>
            </span>
          </Badge>
        ) : state === "absent" ? (
          <Badge tone="red">
            <span className="inline-flex items-center gap-1">
              <XCircle aria-hidden="true" size={12} />
              <span>Absent</span>
            </span>
          </Badge>
        ) : (
          <Badge tone="blue">
            <span className="inline-flex items-center gap-1">
              <Clock aria-hidden="true" size={12} />
              <span>Pending</span>
            </span>
          </Badge>
        )}

        {checkedInAt && (
          <span className="text-xs tabular-nums text-muted">
            {formatDateTime(checkedInAt)}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
