"use client";

import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { useActionState, useEffect } from "react";
import { ActionFeedback } from "@/components/ui";
import { AcademicPeriodWriteContextField } from "@/components/layout/academic-period-selector";
import { emitToast } from "@/components/ui/toast-region";
import { initialFormActionState } from "@/lib/form-feedback";
import { removeTask, restoreTask, setTaskNeedStatus } from "./actions";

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

function recurrenceInputs(
  series?: { id: number; revision: number },
  requestKey?: string,
) {
  if (!series) return null;
  return (
    <>
      <input type="hidden" name="recurrence_series_id" value={series.id} />
      <input type="hidden" name="recurrence_revision" value={series.revision} />
      <input type="hidden" name="mutation_request_key" value={requestKey} />
    </>
  );
}

export function TaskDeleteForm({
  taskId,
  series,
  requestKey,
}: {
  taskId: number;
  series?: { id: number; revision: number };
  requestKey?: string;
}) {
  const [state, action, pending] = useActionState(
    removeTask,
    initialFormActionState,
  );
  useEffect(() => {
    if (state.success) emitToast(state.success, "success");
  }, [state.success]);
  return (
    <form action={action}>
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="task_id" value={taskId} />
      {recurrenceInputs(series, requestKey)}
      <ActionFeedback state={state} />
      <ConfirmationDialog
        title={series ? "Delete recurring Tasks?" : "Delete Task?"}
        description="The selected scope leaves active lists and suspends eligible automatic Points. Assignments, completion, recurrence identity, and history remain available if restored."
        triggerLabel={pending ? "Deleting…" : "Delete Task"}
        confirmLabel="Delete Task"
        destructive
        context={series ? lifecycleScopeContext : undefined}
        pending={pending}
        triggerClassName="button-secondary button-danger"
      >
        {series && <RecurrenceLifecycleScope />}
      </ConfirmationDialog>
    </form>
  );
}

export function TaskNeedStatusForm({
  taskId,
  noLongerNeeded,
}: {
  taskId: number;
  noLongerNeeded: boolean;
}) {
  const [state, action, pending] = useActionState(
    setTaskNeedStatus,
    initialFormActionState,
  );
  useEffect(() => {
    if (state.success) emitToast(state.success, "success");
  }, [state.success]);
  const nextValue = !noLongerNeeded;
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="task_id" value={taskId} />
      <input type="hidden" name="no_longer_needed" value={String(nextValue)} />
      <button type="submit" className="button-secondary" disabled={pending}>
        {pending
          ? "Saving…"
          : noLongerNeeded
            ? "Restore to Needed"
            : "Mark no longer needed"}
      </button>
      {!pending && <ActionFeedback state={state} />}
    </form>
  );
}

export function TaskRestoreForm({
  taskId,
  series,
  requestKey,
}: {
  taskId: number;
  series?: { id: number; revision: number };
  requestKey?: string;
}) {
  const [state, action, pending] = useActionState(
    restoreTask,
    initialFormActionState,
  );
  useEffect(() => {
    if (state.success) emitToast(state.success, "success");
  }, [state.success]);
  return (
    <form action={action}>
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="task_id" value={taskId} />
      {recurrenceInputs(series, requestKey)}
      <ActionFeedback state={state} />
      {series ? (
        <ConfirmationDialog
          title="Restore recurring Tasks?"
          description="Only occurrences deleted by the same Delete action are eligible. Independently deleted occurrences remain deleted, and assignments, completion, Points, and history are preserved."
          triggerLabel={pending ? "Restoring…" : "Restore Task"}
          confirmLabel="Restore selected scope"
          context={lifecycleScopeContext}
          pending={pending}
        >
          <RecurrenceLifecycleScope />
        </ConfirmationDialog>
      ) : (
        <button type="submit" disabled={pending} className="button-secondary">
          {pending ? "Restoring…" : "Restore Task"}
        </button>
      )}
    </form>
  );
}
