"use client";

import { useState, useTransition } from "react";
import { CheckInConfirmation } from "./member-check-in-form";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { formatDateTime } from "@/lib/presentation";
import { Badge, Disclosure, FormMessage } from "@/components/ui";
import {
  changeOfficerSignup,
  changeOfficerSlots,
  confirmAttendance,
} from "./actions";

import {
  overlappingSlotPairs,
  type TimedSlot,
} from "@/lib/time-slot-conflicts";

type Slot = TimedSlot & {
  label: string;
  checkedInAt: string | null;
  absentAt: string | null;
  registered: boolean;
};

const CAPACITY_GUIDANCE =
  "If the Event or a Time Slot is full, ask an Event manager to correct your registration from the roster.";

function AttendanceStatusLine({
  checkedInAt,
  absentAt,
  ended,
}: {
  checkedInAt: string | null;
  absentAt: string | null;
  ended: boolean;
}) {
  return (
    <div role="status" className="flex flex-wrap items-center gap-2">
      {checkedInAt ? (
        <>
          <Badge tone="green">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 aria-hidden="true" size={12} />
              <span>Checked in</span>
            </span>
          </Badge>
          <span className="text-xs tabular-nums text-muted">
            {formatDateTime(checkedInAt)}
          </span>
        </>
      ) : absentAt || ended ? (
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
    </div>
  );
}

export default function OfficerCheckInForm({
  eventId,
  token,
  eventSchedule,
  slots,
  registered,
  hasTimeSlots,
  participationType,
  checkedInAt,
  absentAt,
  ended: endedAtLoad,
}: {
  eventId: number;
  token: string;
  eventSchedule: string;
  slots: Slot[];
  registered: boolean;
  hasTimeSlots: boolean;
  participationType: string;
  checkedInAt: string | null;
  absentAt: string | null;
  ended: boolean;
}) {
  const router = useRouter();
  const [closedOnSubmit, setClosedOnSubmit] = useState(false);
  const ended = endedAtLoad || closedOnSubmit;
  const [confirmation, setConfirmation] = useState<{ cleared: boolean } | null>(
    null,
  );
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  const busy = isPending || confirmation !== null;

  const registeredSlots = slots.filter((slot) => slot.registered);
  const singleRegisteredSlot =
    registeredSlots.length === 1 ? registeredSlots[0] : null;
  const [selectedSlotIds, setSelectedSlotIds] = useState<number[]>(() =>
    registeredSlots.map((slot) => slot.id),
  );
  const conflicts = overlappingSlotPairs(
    slots.filter((slot) => selectedSlotIds.includes(slot.id)),
  );
  const [attendedSlotIds, setAttendedSlotIds] = useState<number[]>(() => {
    const checkedIn = registeredSlots
      .filter((slot) => slot.checkedInAt)
      .map((slot) => slot.id);
    if (checkedIn.length) return checkedIn;
    return singleRegisteredSlot ? [singleRegisteredSlot.id] : [];
  });
  const [noShiftsAttended, setNoShiftsAttended] = useState(false);

  function runSignup(type: string, remove = false) {
    if (busy) return;
    setError("");
    setPendingAction(remove ? "cancel" : `signup-${type}`);
    const formData = new FormData();
    formData.set("token", token);
    formData.set("participation_type", type);
    formData.set("remove", String(remove));
    startTransition(async () => {
      const result = await changeOfficerSignup(formData);
      setPendingAction(null);
      if (result.ok) router.refresh();
      else if ("closed" in result && result.closed) {
        setClosedOnSubmit(true);
        router.refresh();
      } else setError(`Could not save your signup. ${CAPACITY_GUIDANCE}`);
    });
  }

  function handleSlotSignupSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || ended || conflicts.length) return;
    const formData = new FormData(event.currentTarget);
    setError("");
    setPendingAction("slots");
    startTransition(async () => {
      const result = await changeOfficerSlots(formData);
      setPendingAction(null);
      if (result.ok) router.refresh();
      else if ("closed" in result && result.closed) {
        setClosedOnSubmit(true);
        router.refresh();
      } else
        setError(
          `Could not update your Time Slot signup. ${CAPACITY_GUIDANCE}`,
        );
    });
  }

  function runConfirmAttendance(formData: FormData, actionKey = "confirm") {
    if (busy) return;
    setError("");
    setPendingAction(actionKey);
    formData.set("token", token);
    startTransition(async () => {
      const result = await confirmAttendance(formData);
      if (result.ok) {
        setConfirmation(result);
      } else {
        setPendingAction(null);
        setError(
          "Attendance could not be confirmed. Check your signup and try again.",
        );
      }
    });
  }

  function handleConfirmSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runConfirmAttendance(new FormData(event.currentTarget), "confirm");
  }

  const slotSignupEditor = (
    <form className="space-y-3" onSubmit={handleSlotSignupSubmit}>
      <input type="hidden" name="token" value={token} />
      <fieldset className="space-y-2 border-0 p-0">
        <legend className="mb-2 text-sm font-medium text-secondary">
          Select Volunteer Time Slots
        </legend>
        {slots.map((slot) => {
          const checked = selectedSlotIds.includes(slot.id);
          return (
            <label
              key={slot.id}
              className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                checked
                  ? "border-brand-border bg-brand-bg/35 text-foreground"
                  : "border-border bg-surface-muted/35 text-secondary hover:border-border-strong"
              }`}
            >
              <input
                type="checkbox"
                name="slot_ids"
                value={slot.id}
                disabled={busy}
                checked={checked}
                onChange={(event) =>
                  setSelectedSlotIds((current) =>
                    event.target.checked
                      ? [...current, slot.id]
                      : current.filter((id) => id !== slot.id),
                  )
                }
                className="size-4 shrink-0 accent-[var(--brand)]"
              />
              <span className="flex flex-1 flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-foreground">
                  {slot.label}
                </span>
                {slot.checkedInAt ? (
                  <Badge tone="green">Checked in</Badge>
                ) : slot.absentAt ? (
                  <Badge tone="red">Absent</Badge>
                ) : null}
              </span>
            </label>
          );
        })}
      </fieldset>
      {conflicts.length > 0 && (
        <div role="alert" className="text-sm text-danger">
          Choose shifts that don’t overlap.
          {conflicts.map(([a, b]) => (
            <p key={a.id + "-" + b.id}>
              {a.label} overlaps {b.label}.
            </p>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          className="button-secondary min-h-11 flex-1 rounded-md border px-3 py-2 text-sm font-medium sm:flex-initial lg:min-h-0"
          type="button"
          disabled={busy}
          onClick={() =>
            setSelectedSlotIds(
              selectedSlotIds.length === slots.length
                ? []
                : slots.map((slot) => slot.id),
            )
          }
        >
          {selectedSlotIds.length === slots.length
            ? "Clear all shifts"
            : "Select all shifts"}
        </button>
        <button
          className="button-primary min-h-11 flex-1 rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60 sm:flex-initial lg:min-h-0"
          type="submit"
          disabled={busy || conflicts.length > 0}
          aria-busy={pendingAction === "slots"}
        >
          {pendingAction === "slots" ? "Saving signup…" : "Save signup"}
        </button>
      </div>
    </form>
  );

  if (confirmation)
    return (
      <CheckInConfirmation eventId={eventId} cleared={confirmation.cleared} />
    );

  return (
    <section aria-label="Officer attendance" className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">
          Officer attendance
        </h2>
        {ended && (
          <p className="text-sm text-muted">
            Signup is closed. Contact a Lead for roster changes.
          </p>
        )}
        {!ended && !registered && (
          <p className="text-sm text-muted">
            {hasTimeSlots
              ? "Sign up for one or more Volunteer Time Slots first to confirm your attendance."
              : "Sign up first to confirm your attendance for this Event."}
          </p>
        )}
      </div>

      {!ended && !registered && !hasTimeSlots && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            className="button-primary min-h-11 flex-1 rounded-md px-4 py-2.5 text-sm font-medium disabled:opacity-60"
            type="button"
            disabled={busy}
            aria-busy={pendingAction === "signup-volunteer"}
            onClick={() => runSignup("volunteer")}
          >
            {pendingAction === "signup-volunteer"
              ? "Signing up…"
              : "Sign Up (Volunteer)"}
          </button>
          <button
            className="button-secondary min-h-11 flex-1 rounded-md border px-4 py-2.5 text-sm font-medium disabled:opacity-60"
            type="button"
            disabled={busy}
            aria-busy={pendingAction === "signup-attendee"}
            onClick={() => runSignup("attendee")}
          >
            {pendingAction === "signup-attendee" ? "Signing up…" : "Attend"}
          </button>
        </div>
      )}

      {!ended && !registered && hasTimeSlots && slotSignupEditor}

      {!ended && registered && hasTimeSlots && registeredSlots.length === 0 && (
        <div className="space-y-3">
          <p className="text-sm text-muted">
            You have no assigned shifts. Select a shift to confirm attendance,
            or save an empty selection to cancel your signup.
          </p>
          {slotSignupEditor}
        </div>
      )}

      {registered && (!hasTimeSlots || registeredSlots.length > 0) && (
        <div className="space-y-4">
          <form className="space-y-4" onSubmit={handleConfirmSubmit}>
            {hasTimeSlots ? (
              singleRegisteredSlot ? (
                <div className="space-y-3">
                  <input
                    type="hidden"
                    name="slot_ids"
                    value={singleRegisteredSlot.id}
                  />
                  <div className="space-y-2 rounded-lg border border-border bg-surface-muted/40 px-3.5 py-3">
                    <p className="text-sm font-medium text-foreground">
                      {singleRegisteredSlot.label}
                    </p>
                    <AttendanceStatusLine
                      checkedInAt={singleRegisteredSlot.checkedInAt}
                      absentAt={singleRegisteredSlot.absentAt}
                      ended={ended}
                    />
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      className="button-primary min-h-11 flex-1 rounded-md px-4 py-2.5 text-sm font-medium disabled:opacity-60"
                      type="submit"
                      disabled={
                        busy || Boolean(singleRegisteredSlot.checkedInAt)
                      }
                      aria-busy={pendingAction === "confirm"}
                    >
                      {pendingAction === "confirm"
                        ? "Confirming…"
                        : singleRegisteredSlot.checkedInAt
                          ? "Already checked in"
                          : "Confirm attendance"}
                    </button>
                    <button
                      className="button-secondary min-h-11 rounded-md border px-3.5 py-2.5 text-sm font-medium disabled:opacity-60"
                      type="button"
                      disabled={busy}
                      aria-busy={pendingAction === "clear"}
                      onClick={() => {
                        const clearData = new FormData();

                        runConfirmAttendance(clearData, "clear");
                      }}
                    >
                      {pendingAction === "clear"
                        ? "Saving…"
                        : "I did not attend this shift"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <fieldset className="space-y-2 border-0 p-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <legend className="text-sm font-medium text-secondary">
                        Select the shifts you attended
                      </legend>
                      <button
                        className="button-secondary min-h-8 rounded-md border px-2.5 py-1 text-xs font-medium disabled:opacity-60"
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const ids = registeredSlots.map((slot) => slot.id);
                          setAttendedSlotIds(
                            ids.length === attendedSlotIds.length ? [] : ids,
                          );
                          setNoShiftsAttended(false);
                        }}
                      >
                        {attendedSlotIds.length === registeredSlots.length
                          ? "Clear all"
                          : "Select all"}
                      </button>
                    </div>
                    {registeredSlots.map((slot) => {
                      const checked = attendedSlotIds.includes(slot.id);
                      return (
                        <label
                          key={slot.id}
                          className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                            checked
                              ? "border-brand-border bg-brand-bg/35 text-foreground"
                              : "border-border bg-surface-muted/35 text-secondary hover:border-border-strong"
                          }`}
                        >
                          <input
                            type="checkbox"
                            name="slot_ids"
                            value={slot.id}
                            disabled={busy}
                            checked={checked}
                            onChange={(event) => {
                              setNoShiftsAttended(false);
                              setAttendedSlotIds((current) =>
                                event.target.checked
                                  ? [...current, slot.id]
                                  : current.filter((id) => id !== slot.id),
                              );
                            }}
                            className="mt-0.5 size-4 shrink-0 accent-[var(--brand)]"
                          />
                          <span className="flex flex-1 flex-col gap-1">
                            <span className="font-medium text-foreground">
                              {slot.label}
                            </span>
                            <AttendanceStatusLine
                              checkedInAt={slot.checkedInAt}
                              absentAt={slot.absentAt}
                              ended={ended}
                            />
                          </span>
                        </label>
                      );
                    })}
                  </fieldset>

                  <label className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-1 text-sm text-secondary">
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={noShiftsAttended}
                      onChange={(event) => {
                        setNoShiftsAttended(event.target.checked);
                        if (event.target.checked) setAttendedSlotIds([]);
                      }}
                      className="size-4 shrink-0 accent-[var(--brand)]"
                    />
                    <span>I did not attend any registered shifts</span>
                  </label>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs tabular-nums text-muted">
                      {attendedSlotIds.length} of {registeredSlots.length}{" "}
                      shifts selected
                    </p>
                    <button
                      className="button-primary min-h-11 w-full rounded-md px-4 py-2.5 text-sm font-medium disabled:opacity-50 sm:w-auto"
                      type="submit"
                      disabled={
                        busy ||
                        (attendedSlotIds.length === 0 && !noShiftsAttended)
                      }
                      aria-busy={pendingAction === "confirm"}
                    >
                      {pendingAction === "confirm"
                        ? "Confirming…"
                        : "Confirm attendance"}
                    </button>
                  </div>
                </div>
              )
            ) : (
              <div className="space-y-3">
                <div className="space-y-2 rounded-lg border border-border bg-surface-muted/40 px-3.5 py-3">
                  <p className="text-sm text-secondary">
                    Signed up as{" "}
                    <strong className="font-semibold text-foreground">
                      {participationType === "attendee"
                        ? "Attend"
                        : "Volunteer"}
                    </strong>{" "}
                    · {eventSchedule}
                  </p>
                  <AttendanceStatusLine
                    checkedInAt={checkedInAt}
                    absentAt={absentAt}
                    ended={ended}
                  />
                </div>
                <button
                  className="button-primary min-h-11 w-full rounded-md px-4 py-2.5 text-sm font-medium disabled:opacity-60"
                  type="submit"
                  disabled={busy || Boolean(checkedInAt)}
                  aria-busy={pendingAction === "confirm"}
                >
                  {pendingAction === "confirm"
                    ? "Confirming…"
                    : checkedInAt
                      ? "Already checked in"
                      : "Confirm attendance"}
                </button>
              </div>
            )}
          </form>

          {!ended && (
            <Disclosure
              summary="Manage signup"
              contentClassName="mt-3 space-y-3"
            >
              {hasTimeSlots ? (
                slotSignupEditor
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    role="group"
                    aria-label="Signup type"
                    className="segmented-control"
                  >
                    {(["volunteer", "attendee"] as const).map((type) => {
                      const isCurrent = participationType === type;
                      const label =
                        type === "volunteer" ? "Volunteer" : "Attend";
                      return (
                        <button
                          key={type}
                          type="button"
                          disabled={busy || isCurrent}
                          aria-pressed={isCurrent}
                          aria-busy={pendingAction === `signup-${type}`}
                          onClick={() => runSignup(type)}
                          className="segmented-control__item"
                          data-tone={type === "attendee" ? "teal" : "brand"}
                        >
                          {pendingAction === `signup-${type}`
                            ? "Updating…"
                            : label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="segmented-control">
                    <button
                      type="button"
                      disabled={busy}
                      aria-busy={pendingAction === "cancel"}
                      onClick={() => runSignup(participationType, true)}
                      className="compact-action-button compact-action-button--remove"
                    >
                      {pendingAction === "cancel"
                        ? "Cancelling…"
                        : "Cancel signup"}
                    </button>
                  </div>
                </div>
              )}
            </Disclosure>
          )}
        </div>
      )}

      {error && <FormMessage kind="error">{error}</FormMessage>}
    </section>
  );
}
