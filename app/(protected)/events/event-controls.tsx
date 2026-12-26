"use client";
import {
  ActionFeedback,
  buttonClassName,
  FieldError,
  InlineEmpty,
} from "@/components/ui";
import { AcademicPeriodWriteContextField } from "@/components/layout/academic-period-selector";
import { SearchableOfficerChecklist } from "@/components/forms/officer-checklist-filter";
import { emitToast } from "@/components/ui/toast-region";
import {
  initialFormActionState,
  submittedValue,
  submittedValues,
} from "@/lib/form-feedback";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { useActionState, useEffect, useState } from "react";
import type { Tables } from "@/lib/database.types";
import {
  bulkAddEventOfficers,
  changeSignup,
  selfSignup,
  restoreEvent,
  restoreDeletedEvent,
  deleteEvent,
  retryGoogleCalendarSync,
} from "./actions";
import { BulkAssignOfficersToSlotsForm } from "./time-slot-controls";

export function RetryGoogleCalendarSyncForm({
  eventId,
  compact = false,
  detailReturnTo,
}: {
  eventId: number;
  compact?: boolean;
  detailReturnTo?: string;
}) {
  const [state, action, pending] = useActionState(retryGoogleCalendarSync, {
    ...initialFormActionState,
  });
  useEffect(() => {
    if (state.success) emitToast(state.success, "success");
  }, [state.success]);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="event_id" value={eventId} />
      {detailReturnTo && (
        <input type="hidden" name="detail_return_to" value={detailReturnTo} />
      )}
      <button
        type="submit"
        disabled={pending}
        aria-label={
          compact ? `Retry Calendar sync for Event ${eventId}` : undefined
        }
        className={buttonClassName({ variant: "secondary" })}
      >
        {pending ? "Retrying…" : "Retry Calendar sync"}
      </button>
      <ActionFeedback state={state} />
    </form>
  );
}

export function SelfSignupForm({
  eventId,
  eventName,
  full = false,
  currentType,
  compact = false,
}: {
  eventId: number;
  eventName: string;
  full?: boolean;
  currentType?: "volunteer" | "attendee";
  compact?: boolean;
}) {
  const [state, action, pending] = useActionState(selfSignup, {
    ...initialFormActionState,
  });
  const [requestedType, setRequestedType] = useState<
    "volunteer" | "attendee" | undefined
  >(undefined);
  const effectiveType = pending ? (requestedType ?? currentType) : currentType;

  useEffect(() => {
    if (state.success) emitToast(state.success, "success", { celebrate: true });
  }, [state.success]);

  return (
    <form
      action={action}
      onSubmit={(event) => {
        const submitter = (event.nativeEvent as SubmitEvent)
          .submitter as HTMLButtonElement | null;
        const next = submitter?.value;
        if (next === "volunteer" || next === "attendee") setRequestedType(next);
      }}
      className={compact ? "compact-signup-form" : "space-y-2"}
    >
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="event_id" value={eventId} />
      <div
        role="group"
        aria-label={`Choose signup type for ${eventName}`}
        className="segmented-control"
      >
        <SignupTypeButtons
          eventName={eventName}
          currentType={effectiveType}
          pending={pending}
          full={full}
          compact={compact}
        />
      </div>
      {(!compact || state.error) && <ActionFeedback state={state} />}
    </form>
  );
}

function SignupTypeButtons({
  eventName,
  currentType,
  pending,
  full,
  compact = false,
}: {
  eventName: string;
  currentType?: "volunteer" | "attendee";
  pending: boolean;
  full: boolean;
  compact?: boolean;
}) {
  return (
    <>
      <button
        type="submit"
        name="participation_type"
        value="volunteer"
        disabled={pending || full || currentType === "volunteer"}
        aria-pressed={currentType === "volunteer"}
        aria-label={`${currentType === "volunteer" ? "Signed up as Volunteer for" : "Sign Up as Volunteer for"} ${eventName} (2 Points per hour)`}
        data-tone="brand"
        className={`segmented-control__item${compact ? "" : " h-9 min-h-9 px-3.5"}`}
      >
        {pending
          ? "Saving…"
          : currentType === "volunteer"
            ? "Signed up"
            : "Sign Up"}
      </button>
      <button
        type="submit"
        name="participation_type"
        value="attendee"
        disabled={pending || full || currentType === "attendee"}
        aria-pressed={currentType === "attendee"}
        aria-label={`${currentType === "attendee" ? "Attending as an Attendee at" : "Attend as an Attendee at"} ${eventName} (1 Point per hour)`}
        data-tone="teal"
        className={`segmented-control__item${compact ? "" : " h-9 min-h-9 px-3.5"}`}
      >
        {pending
          ? "Saving…"
          : currentType === "attendee"
            ? "Attending"
            : "Attend"}
      </button>
    </>
  );
}
export function RosterSignupTypeForm({
  eventId,
  officerId,
  officerName,
  currentType,
}: {
  eventId: number;
  officerId: number;
  officerName: string;
  currentType: "volunteer" | "attendee";
}) {
  const [state, action, pending] = useActionState(changeSignup, {
    ...initialFormActionState,
  });
  const [requestedType, setRequestedType] = useState<
    "volunteer" | "attendee" | undefined
  >(undefined);
  const effectiveType = pending ? (requestedType ?? currentType) : currentType;

  useEffect(() => {
    if (state.success) emitToast(state.success, "success");
  }, [state.success]);

  return (
    <form
      action={action}
      onSubmit={(event) => {
        const submitter = (event.nativeEvent as SubmitEvent)
          .submitter as HTMLButtonElement | null;
        const next = submitter?.value;
        if (next === "volunteer" || next === "attendee") setRequestedType(next);
      }}
      className="compact-signup-form"
    >
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="officer_id" value={officerId} />
      <input type="hidden" name="remove" value="false" />
      <div
        role="group"
        aria-label={`Change signup type for ${officerName}`}
        className="segmented-control"
      >
        {(
          [
            ["volunteer", "Volunteer"],
            ["attendee", "Attend"],
          ] as const
        ).map(([value, label]) => {
          const active = effectiveType === value;
          return (
            <button
              key={value}
              type="submit"
              name="participation_type"
              value={value}
              disabled={pending || active}
              aria-pressed={active}
              data-tone={value === "attendee" ? "teal" : "brand"}
              className="segmented-control__item"
            >
              {pending && requestedType === value ? "Saving…" : label}
            </button>
          );
        })}
      </div>
      {state.error && <ActionFeedback state={state} />}
    </form>
  );
}

export function SignupForm({
  eventId,
  officers,
  remove = false,
  officerId,
  compact = false,
}: {
  eventId: number;
  officers?: Pick<Tables<"officers">, "id" | "name">[];
  remove?: boolean;
  officerId?: number;
  compact?: boolean;
}) {
  const [state, action, pending] = useActionState(changeSignup, {
    ...initialFormActionState,
  });
  const fieldErrors = state.fieldErrors ?? {};
  useEffect(() => {
    if (state.success) emitToast(state.success, "success");
  }, [state.success]);
  return (
    <form
      action={action}
      className={compact ? "compact-signup-form" : undefined}
    >
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="remove" value={String(remove)} />
      {remove ? (
        <input type="hidden" name="officer_id" value={officerId} />
      ) : (
        <label>
          Officer
          <select
            name="officer_id"
            required
            aria-invalid={Boolean(fieldErrors.officer_id)}
            aria-describedby={
              fieldErrors.officer_id ? "signup-officer-error" : undefined
            }
            defaultValue={submittedValue(state.values, "officer_id")}
          >
            <option value="">Select officer</option>
            {officers?.map((officer) => (
              <option key={officer.id} value={officer.id}>
                {officer.name}
              </option>
            ))}
          </select>
          <FieldError id="signup-officer-error">
            {fieldErrors.officer_id}
          </FieldError>
        </label>
      )}
      {!remove && (
        <label>
          Signup type
          <select
            name="participation_type"
            defaultValue="volunteer"
            disabled={pending}
          >
            <option value="volunteer">Volunteer</option>
            <option value="attendee">Attend</option>
          </select>
        </label>
      )}
      {(!compact || state.error) && <ActionFeedback state={state} />}
      {compact ? (
        <div className="segmented-control">
          <button
            type="submit"
            disabled={pending}
            className={`compact-action-button ${remove ? "compact-action-button--remove" : "compact-action-button--primary"}`}
          >
            {pending
              ? remove
                ? "Removing…"
                : "Adding…"
              : remove
                ? "Remove signup"
                : "Add officer"}
          </button>
        </div>
      ) : (
        <button
          type="submit"
          disabled={pending}
          className={remove ? "button-secondary" : ""}
        >
          {pending
            ? remove
              ? "Removing…"
              : "Adding…"
            : remove
              ? "Remove signup"
              : "Add officer"}
        </button>
      )}
    </form>
  );
}
export function BulkAddOfficersForm({
  eventId,
  officers,
  past = false,
  attendanceEnabled = false,
  pointsPerOfficer,
  timeSlots,
  pointsPerHour,
}: {
  eventId: number;
  officers: (Pick<Tables<"officers">, "id" | "name"> & {
    branches?: string[];
  })[];
  past?: boolean;
  attendanceEnabled?: boolean;
  pointsPerOfficer?: number;
  timeSlots?: (Pick<
    Tables<"event_time_slots">,
    "id" | "starts_at" | "ends_at" | "capacity"
  > & { registeredCount: number })[];
  pointsPerHour?: number | null;
}) {
  const [state, action, pending] = useActionState(bulkAddEventOfficers, {
    ...initialFormActionState,
  });
  useEffect(() => {
    if (state.success) emitToast(state.success, "success");
  }, [state.success]);
  if (timeSlots) {
    return (
      <div className="mt-4 space-y-3">
        {past && attendanceEnabled && (
          <p className="text-sm text-muted">
            Points require confirmed attendance for each shift.
          </p>
        )}
        {past && !attendanceEnabled && (
          <p className="text-sm text-muted">
            Each selected slot receives its own duration based award
            {pointsPerHour === null || pointsPerHour === undefined
              ? " using the Event rate saved when processing starts."
              : ` using the saved rate of ${pointsPerHour} Points/hour.`}
          </p>
        )}
        <BulkAssignOfficersToSlotsForm
          eventId={eventId}
          officers={officers}
          slots={timeSlots}
        />
      </div>
    );
  }
  const selectedOfficers = submittedValues(state.values, "officer_ids");
  const fieldErrors = state.fieldErrors ?? {};
  return (
    <form
      action={action}
      onReset={(event) => event.preventDefault()}
      className="mt-4 space-y-3"
    >
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="event_id" value={eventId} />
      <label>
        Signup type
        <select
          name="participation_type"
          defaultValue="volunteer"
          disabled={pending}
        >
          <option value="volunteer">Volunteer</option>
          <option value="attendee">Attend</option>
        </select>
      </label>
      <fieldset
        aria-invalid={Boolean(fieldErrors.officer_ids)}
        aria-describedby={
          fieldErrors.officer_ids ? "bulk-officers-error" : undefined
        }
      >
        <legend>{past ? "Select attendees" : "Select officers to add"}</legend>
        {officers.length ? (
          <div className="mt-2">
            <SearchableOfficerChecklist
              key={state.success || "idle"}
              officers={officers}
              initialSelectedIds={selectedOfficers.map(Number)}
              disabled={pending}
            />
          </div>
        ) : (
          <InlineEmpty>No active officers are available to add.</InlineEmpty>
        )}
        <FieldError id="bulk-officers-error">
          {fieldErrors.officer_ids}
        </FieldError>
      </fieldset>
      {past && attendanceEnabled && (
        <p className="text-sm text-muted">
          Points require confirmed attendance for this Event.
        </p>
      )}
      {past && !attendanceEnabled && pointsPerOfficer !== undefined && (
        <p className="text-sm text-muted">
          Each new award: {pointsPerOfficer} points from this event’s saved
          participation rate.
        </p>
      )}
      {past && !attendanceEnabled && pointsPerOfficer === undefined && (
        <p className="text-sm text-muted">
          The participation rate will be saved when attendees are added.
        </p>
      )}
      <ActionFeedback state={state} />
      <button type="submit" disabled={pending || officers.length === 0}>
        {pending
          ? "Adding…"
          : past
            ? attendanceEnabled
              ? "Add attendees"
              : "Add attendees and award points"
            : "Add selected officers"}
      </button>
    </form>
  );
}
const lifecycleScopeContext = {
  label: "Scope",
  fieldName: "scope",
  values: {
    occurrence: "This occurrence only. Other deleted occurrences stay deleted.",
    following:
      "This occurrence and following occurrences from the same Delete action only.",
    series: "All occurrences from the same Delete action only.",
  },
  defaultValue: "occurrence",
} as const;

function RecurrenceLifecycleScope() {
  return (
    <fieldset className="space-y-2 text-sm">
      <legend className="font-medium">Choose occurrences</legend>
      {[
        ["occurrence", "This occurrence"],
        ["following", "This and following occurrences"],
        ["series", "All occurrences"],
      ].map(([value, label]) => (
        <label key={value} className="flex items-center gap-2">
          <input
            type="radio"
            name="scope"
            value={value}
            defaultChecked={value === "occurrence"}
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

function lifecycleInputs({
  seriesId,
  revision,
  requestKey,
}: {
  seriesId?: number;
  revision?: number;
  requestKey?: string;
}) {
  if (seriesId === undefined || revision === undefined) return null;
  return (
    <>
      <input type="hidden" name="recurrence_series_id" value={seriesId} />
      <input type="hidden" name="recurrence_revision" value={revision} />
      <input type="hidden" name="mutation_request_key" value={requestKey} />
    </>
  );
}

export function RestoreDeletedEventForm({
  eventId,
  seriesId,
  revision,
  requestKey,
}: {
  eventId: number;
  seriesId?: number;
  revision?: number;
  requestKey?: string;
}) {
  const [state, action, pending] = useActionState(restoreDeletedEvent, {
    ...initialFormActionState,
  });
  useEffect(() => {
    if (state.success) emitToast(state.success, "success");
  }, [state.success]);
  return (
    <form action={action}>
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="event_id" value={eventId} />
      {lifecycleInputs({ seriesId, revision, requestKey })}
      <ActionFeedback state={state} />
      {seriesId !== undefined ? (
        <ConfirmationDialog
          title="Restore recurring Event?"
          description="Only occurrences deleted by the same Delete action are eligible. Independently deleted occurrences remain deleted, and signups, Volunteer Time Slots, Points, and occurrence history are preserved."
          triggerLabel={pending ? "Restoring…" : "Restore Event"}
          confirmLabel="Restore selected scope"
          context={lifecycleScopeContext}
          pending={pending}
        >
          <RecurrenceLifecycleScope />
        </ConfirmationDialog>
      ) : (
        <button
          type="submit"
          disabled={pending}
          className={buttonClassName({ variant: "secondary" })}
        >
          {pending ? "Restoring…" : "Restore Event"}
        </button>
      )}
    </form>
  );
}

export function RestoreCancelledEventForm({ eventId }: { eventId: number }) {
  const [state, action, pending] = useActionState(restoreEvent, {
    ...initialFormActionState,
  });
  useEffect(() => {
    if (state.success) emitToast(state.success, "success");
  }, [state.success]);
  return (
    <form action={action}>
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="event_id" value={eventId} />
      <ActionFeedback state={state} />
      <button
        type="submit"
        disabled={pending}
        className={buttonClassName({ variant: "secondary" })}
      >
        {pending ? "Restoring…" : "Restore cancellation"}
      </button>
    </form>
  );
}

export function DeleteEventForm({
  eventId,
  seriesId,
  revision,
  requestKey,
}: {
  eventId: number;
  seriesId?: number;
  revision?: number;
  requestKey?: string;
}) {
  const [state, action, pending] = useActionState(deleteEvent, {
    ...initialFormActionState,
  });
  useEffect(() => {
    if (state.success) emitToast(state.success, "success");
  }, [state.success]);
  return (
    <form action={action}>
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="event_id" value={eventId} />
      {lifecycleInputs({ seriesId, revision, requestKey })}
      <ActionFeedback state={state} />
      <ConfirmationDialog
        title={
          seriesId === undefined ? "Delete Event?" : "Delete recurring Events?"
        }
        description="The selected scope leaves active lists and operations. Signups, Volunteer Time Slots, recurrence identity, and history are preserved. Event linked Points stop counting in active totals until eligible occurrences are restored."
        triggerLabel={pending ? "Deleting…" : "Delete Event"}
        confirmLabel="Delete Event"
        destructive
        context={seriesId !== undefined ? lifecycleScopeContext : undefined}
        pending={pending}
        triggerClassName="button-secondary button-danger"
      >
        {seriesId !== undefined && <RecurrenceLifecycleScope />}
      </ConfirmationDialog>
    </form>
  );
}
