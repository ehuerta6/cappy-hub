"use client";

import { useActionState, useEffect } from "react";
import { ActionFeedback, FieldError } from "@/components/ui";
import { initialFormActionState, submittedValue } from "@/lib/form-feedback";
import { changeParticipationRate } from "./actions";
import { AcademicPeriodWriteContextField } from "@/components/layout/academic-period-selector";
import { emitToast } from "@/components/ui/toast-region";

export default function RateForm({ rate }: { rate: number }) {
  const [state, action, pending] = useActionState(
    changeParticipationRate,
    initialFormActionState,
  );
  const fieldErrors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.success) emitToast(state.success, "success");
    else if (state.error) emitToast(state.error, "error");
  }, [state]);

  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <AcademicPeriodWriteContextField />
      <label>
        Participation points per hour
        <input
          name="rate"
          type="number"
          step="any"
          required
          aria-invalid={Boolean(fieldErrors.rate)}
          aria-describedby={
            fieldErrors.rate ? "participation-rate-error" : undefined
          }
          defaultValue={submittedValue(state.values, "rate", String(rate))}
        />
        <FieldError id="participation-rate-error">
          {fieldErrors.rate}
        </FieldError>
      </label>
      <button disabled={pending} aria-busy={pending}>
        {pending ? "Saving…" : "Save rate"}
      </button>
      <ActionFeedback state={state} />
    </form>
  );
}
