"use client";

import { useActionState, useEffect } from "react";
import { ActionFeedback } from "@/components/ui";
import { AcademicPeriodWriteContextField } from "@/components/layout/academic-period-selector";
import { emitToast } from "@/components/ui/toast-region";
import { initialFormActionState } from "@/lib/form-feedback";
import { selfAssignTask, selfCompleteTaskAssignment } from "./actions";

export default function TaskSelfAssignForm({ taskId }: { taskId: number }) {
  const [state, action, pending] = useActionState(
    selfAssignTask,
    initialFormActionState,
  );
  useEffect(() => {
    if (state.success) emitToast(state.success, "success", { celebrate: true });
  }, [state.success]);

  return (
    <form
      action={action}
      className="flex w-fit max-w-none flex-wrap items-center gap-1"
    >
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="task_id" value={taskId} />
      <div className="segmented-control">
        <button
          className="compact-action-button compact-action-button--primary"
          data-tone="brand"
          type="submit"
          disabled={pending}
          aria-label="Assign this task to me"
        >
          {pending ? "Assigning…" : "Assign to me"}
        </button>
      </div>
      <ActionFeedback state={state} />
    </form>
  );
}

export function TaskSelfCompletionForm({
  taskId,
  pendingApproval = false,
  completed = false,
}: {
  taskId: number;
  pendingApproval?: boolean;
  completed?: boolean;
}) {
  const [state, action, pending] = useActionState(
    selfCompleteTaskAssignment,
    initialFormActionState,
  );
  useEffect(() => {
    if (state.success) emitToast(state.success, "success", { celebrate: true });
  }, [state.success]);

  if (pendingApproval)
    return <span className="text-sm text-muted">Awaiting approval</span>;
  if (completed) return <span>Completed</span>;
  return (
    <form
      action={action}
      className="flex w-fit max-w-none flex-wrap items-center gap-1"
    >
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="task_id" value={taskId} />
      <div className="segmented-control">
        <button
          className="compact-action-button compact-action-button--primary"
          data-tone="success"
          type="submit"
          disabled={pending}
          aria-label="Mark this task complete"
        >
          {pending ? "Sending…" : "Mark complete"}
        </button>
      </div>
      <ActionFeedback state={state} />
    </form>
  );
}
