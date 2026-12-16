"use server";

import { revalidateTaskPaths } from "@/lib/revalidation";
import { safeReturnTo, withReturnTo } from "@/lib/return-context";
import { withSuccessNotice } from "@/lib/mutation-feedback";
import { academicPeriodForDate } from "@/lib/academic-periods";
import { currentDenverWeek } from "@/lib/current-denver-week";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getAuthorizationContext } from "@/lib/authorization";
import { createClient } from "@/lib/supabase/server";
import { mutationError } from "@/lib/mutation-error";
import {
  formFailure,
  validationFailure,
  type FormActionState,
} from "@/lib/form-feedback";
import {
  canonicalRecurrenceRule,
  expandRecurrenceDates,
} from "@/lib/recurrence";
import {
  recurrenceMutation,
  recurrenceMutationError,
} from "@/lib/recurrence-mutation";
import { recurrenceInput } from "@/lib/recurrence-validation";
import {
  readNotificationSettings,
  taskSaveSettings,
} from "@/lib/notification-settings";
import {
  bulkTaskAssignmentInputSchema,
  createTaskInputSchema,
  removeTaskAssignmentInputSchema,
  taskRecordInputSchema,
  setTaskCompletionInputSchema,
  setTaskProgressInputSchema,
  taskDetailsInputSchema,
  taskEventIdsSchema,
  taskAssigneeIdsSchema,
  taskAssignmentScopeSchema,
} from "./validation";

const taskFormFields = [
  "title",
  "description",
  "task_type",
  "branch_id",
  "due_date",
  "due_time",
  "points",
  "event_ids",
  "officer_ids",
  "assignment_scope",
  "resource_links",
  "recurrence_frequency",
  "recurrence_interval",
  "recurrence_weekdays",
  "recurrence_end_mode",
  "recurrence_count",
  "recurrence_until",
  "notification_all_active",
  "notification_branches",
  "notification_positions",
  "reminder_offsets",
] as const;
const taskFieldErrors = taskFormFields;
const taskMultipleFields = [
  "recurrence_weekdays",
  "event_ids",
  "officer_ids",
  "notification_branches",
  "notification_positions",
] as const;

function validatedTaskEventIds(formData: FormData) {
  return taskEventIdsSchema.safeParse(
    formData
      .getAll("event_ids")
      .filter((value): value is string => typeof value === "string"),
  );
}

export async function createTask(
  _previous: FormActionState,
  formData: FormData,
) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: formData.get("writable_period"),
  });
  const rawTaskInput = {
    title: formData.get("title") ?? "",
    description: formData.get("description") ?? "",
    task_type: formData.get("task_type") ?? "",
    branch_id: formData.get("branch_id") ?? "",
    due_date: formData.get("due_date") ?? "",
    points: formData.get("points") ?? "",
    resource_links: formData.get("resource_links") ?? "[]",
    recurrence_frequency: formData.get("recurrence_frequency") ?? "none",
    recurrence_request_key:
      formData.get("recurrence_request_key") ?? crypto.randomUUID(),
    recurrence_interval: formData.get("recurrence_interval") ?? "1",
    recurrence_weekdays: formData.getAll("recurrence_weekdays"),
    recurrence_end_mode: formData.get("recurrence_end_mode") ?? "count",
    recurrence_count: formData.get("recurrence_count") ?? "12",
    recurrence_until: formData.get("recurrence_until") ?? "2099-12-31",
  };
  const notificationSettings = readNotificationSettings(formData, [1440]);
  if (!notificationSettings.success)
    return formFailure(
      notificationSettings.error.issues[0]?.message ??
        "Review reminder settings",
      formData,
      taskFormFields,
      undefined,
      taskMultipleFields,
    );
  const dueTime = String(formData.get("due_time") ?? "");
  if (dueTime && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(dueTime))
    return formFailure("Enter a valid due time", formData, taskFormFields);
  const validationResult = createTaskInputSchema.safeParse(rawTaskInput);
  if (!validationResult.success)
    return validationFailure(
      validationResult.error,
      formData,
      taskFieldErrors,
      taskMultipleFields,
    );
  const validatedTaskInput = validationResult.data;
  const eventIds = validatedTaskEventIds(formData);
  if (!eventIds.success)
    return validationFailure(
      eventIds.error,
      formData,
      taskFormFields,
      taskMultipleFields,
    );
  const assigneeIds = taskAssigneeIdsSchema.safeParse(
    formData
      .getAll("officer_ids")
      .filter((value): value is string => typeof value === "string"),
  );
  if (!assigneeIds.success)
    return validationFailure(
      assigneeIds.error,
      formData,
      taskFormFields,
      taskMultipleFields,
    );
  const assignmentScope = taskAssignmentScopeSchema.safeParse(
    formData.get("assignment_scope") ?? "occurrence",
  );
  if (assigneeIds.data.length && !assignmentScope.success)
    return validationFailure(
      assignmentScope.error,
      formData,
      taskFormFields,
      taskMultipleFields,
    );
  const supabase = await createClient();
  const recurrence = recurrenceInput(validatedTaskInput);
  if (recurrence) {
    let dates: string[];
    try {
      dates = expandRecurrenceDates(validatedTaskInput.due_date, recurrence);
    } catch (error) {
      return formFailure(
        error instanceof Error ? error.message : "Invalid recurrence",
        formData,
        taskFormFields,
        undefined,
        taskMultipleFields,
      );
    }
    const { data, error } = await supabase.rpc(
      "create_recurring_task_with_resources_atomic",
      {
        p_save_settings: taskSaveSettings(
          formData,
          notificationSettings.data,
          true,
          dueTime,
        ),
        p_title: validatedTaskInput.title,
        p_description: validatedTaskInput.description,
        p_task_type: validatedTaskInput.task_type,
        p_branch_id: validatedTaskInput.branch_id,
        p_points: validatedTaskInput.points,
        p_approval_required: false,
        p_request_key: validatedTaskInput.recurrence_request_key,
        p_recurrence_rule: canonicalRecurrenceRule(recurrence),
        p_due_dates: dates,
        p_event_ids: eventIds.data,
        p_resource_links: validatedTaskInput.resource_links,
        ...(assigneeIds.data.length
          ? {
              p_officer_ids: assigneeIds.data,
              p_roster_scope: assignmentScope.data,
            }
          : {}),
      },
    );
    if (error)
      return formFailure(
        mutationError(error.message),
        formData,
        taskFormFields,
        undefined,
        taskMultipleFields,
      );
    revalidateTaskPaths(data);
    redirect(withSuccessNotice(`/tasks#task-${data}`, "task-created"));
  }
  const { data, error } = await supabase.rpc(
    "save_task_with_resources_atomic",
    {
      p_request_key: validatedTaskInput.recurrence_request_key,
      p_save_settings: taskSaveSettings(
        formData,
        notificationSettings.data,
        true,
        dueTime,
      ),
      p_title: validatedTaskInput.title,
      p_description: validatedTaskInput.description,
      p_task_type: validatedTaskInput.task_type,
      p_branch_id: validatedTaskInput.branch_id,
      p_due_date: validatedTaskInput.due_date,
      p_points: validatedTaskInput.points,
      p_approval_required: false,
      p_event_ids: eventIds.data,
      p_resource_links: validatedTaskInput.resource_links,
      ...(assigneeIds.data.length ? { p_officer_ids: assigneeIds.data } : {}),
    },
  );
  if (error)
    return formFailure(
      mutationError(error.message),
      formData,
      taskFormFields,
      undefined,
      taskMultipleFields,
    );
  revalidateTaskPaths(data);
  redirect(withSuccessNotice(`/tasks#task-${data}`, "task-created"));
}

export async function selfAssignTask(
  _previous: FormActionState,
  form: FormData,
) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: form.get("writable_period"),
  });
  const validation = taskRecordInputSchema.safeParse({
    task_id: form.get("task_id") ?? "",
  });
  if (!validation.success)
    return validationFailure(validation.error, form, ["task_id"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("self_assign_task", {
    p_task_id: validation.data.task_id,
  });
  if (error)
    return formFailure(mutationError(error.message), form, ["task_id"]);
  revalidateTaskPaths(validation.data.task_id);
  return { error: "", success: "Task assignment saved" };
}

export async function selfCompleteTaskAssignment(
  _previous: FormActionState,
  form: FormData,
) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: form.get("writable_period"),
  });
  const validation = taskRecordInputSchema.safeParse({
    task_id: form.get("task_id") ?? "",
  });
  if (!validation.success)
    return validationFailure(validation.error, form, ["task_id"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("self_complete_task_assignment", {
    p_task_id: validation.data.task_id,
    p_period_context: String(form.get("writable_period") ?? ""),
  });
  if (error)
    return formFailure(mutationError(error.message), form, ["task_id"]);
  revalidateTaskPaths(validation.data.task_id);
  return { error: "", success: "Task completion updated" };
}

export async function setOwnTaskAssignmentProgress(
  _previous: FormActionState,
  form: FormData,
) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: form.get("writable_period"),
  });
  const validation = setTaskProgressInputSchema.safeParse({
    task_id: form.get("task_id") ?? "",
    started: form.get("started") ?? "",
  });
  if (!validation.success)
    return validationFailure(validation.error, form, ["task_id", "started"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_own_task_assignment_progress", {
    p_task_id: validation.data.task_id,
    p_started: validation.data.started,
    p_period_context: String(form.get("writable_period") ?? ""),
  });
  if (error)
    return formFailure(mutationError(error.message), form, [
      "task_id",
      "started",
    ]);
  revalidateTaskPaths(validation.data.task_id);
  return {
    error: "",
    success: validation.data.started
      ? "Task moved to In progress"
      : "Task moved to To do",
  };
}

export async function setTaskNeedStatus(
  _previous: FormActionState,
  form: FormData,
) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: form.get("writable_period"),
  });
  const validation = taskRecordInputSchema.safeParse({
    task_id: form.get("task_id") ?? "",
  });
  const value = form.get("no_longer_needed");
  if (!validation.success)
    return validationFailure(validation.error, form, ["task_id"]);
  if (value !== "true" && value !== "false")
    return formFailure("Select a Task status", form, ["task_id"]);
  const periodContext = form.get("writable_period");
  if (typeof periodContext !== "string")
    return formFailure("Select a writable academic period", form, ["task_id"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_task_need_status", {
    p_task_id: validation.data.task_id,
    p_no_longer_needed: value === "true",
    p_period_context: periodContext,
  });
  if (error)
    return formFailure(mutationError(error.message), form, ["task_id"]);
  revalidateTaskPaths(validation.data.task_id);
  return {
    error: "",
    success:
      value === "true"
        ? "Task marked no longer needed"
        : "Task restored to Needed",
  };
}

async function reviewTaskCompletion(
  form: FormData,
  rpc:
    "approve_task_assignment_completion" | "reject_task_assignment_completion",
) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: form.get("writable_period"),
  });
  const validation = setTaskCompletionInputSchema
    .omit({ completed: true })
    .safeParse({
      task_id: form.get("task_id") ?? "",
      officer_id: form.get("officer_id") ?? "",
    });
  if (!validation.success)
    return validationFailure(validation.error, form, ["task_id", "officer_id"]);
  const periodContext = form.get("writable_period");
  if (typeof periodContext !== "string")
    return formFailure("Select a writable academic period", form, ["task_id"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc(rpc, {
    p_task_id: validation.data.task_id,
    p_officer_id: validation.data.officer_id,
    p_period_context: periodContext,
  });
  if (error)
    return formFailure(mutationError(error.message), form, ["task_id"]);
  revalidateTaskPaths(validation.data.task_id);
  return {
    error: "",
    success:
      rpc === "approve_task_assignment_completion"
        ? "Completion approved"
        : "Completion rejected",
  };
}

export async function approveTaskAssignmentCompletion(
  _previous: FormActionState,
  form: FormData,
) {
  return reviewTaskCompletion(form, "approve_task_assignment_completion");
}

export async function rejectTaskAssignmentCompletion(
  _previous: FormActionState,
  form: FormData,
) {
  return reviewTaskCompletion(form, "reject_task_assignment_completion");
}

export async function bulkAssignTaskOfficers(
  _previous: FormActionState,
  form: FormData,
) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: form.get("writable_period"),
  });
  const validation = bulkTaskAssignmentInputSchema.safeParse({
    task_id: form.get("task_id") ?? "",
    officer_ids: form.getAll("officer_ids"),
  });
  if (!validation.success)
    return validationFailure(
      validation.error,
      form,
      ["task_id", "officer_ids"],
      ["officer_ids"],
    );
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("bulk_assign_task_officers", {
    p_task_id: validation.data.task_id,
    p_officer_ids: validation.data.officer_ids,
  });
  if (error)
    return formFailure(
      mutationError(error.message),
      form,
      ["task_id", "officer_ids"],
      undefined,
      ["officer_ids"],
    );
  const result = data as {
    added_officer_ids?: number[];
    already_assigned_officer_ids?: number[];
  };
  revalidateTaskPaths(validation.data.task_id);
  const added = result.added_officer_ids?.length ?? 0;
  const existing = result.already_assigned_officer_ids?.length ?? 0;
  return {
    error: "",
    success: `${added} ${added === 1 ? "officer added" : "officers added"}${existing ? `; ${existing} already assigned` : ""}`,
  };
}

export async function setTaskAssignmentCompletion(
  _previous: FormActionState,
  form: FormData,
) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: form.get("writable_period"),
  });
  const validation = setTaskCompletionInputSchema.safeParse({
    task_id: form.get("task_id") ?? "",
    officer_id: form.get("officer_id") ?? "",
    completed: form.get("completed") ?? "",
  });
  if (!validation.success)
    return validationFailure(validation.error, form, [
      "task_id",
      "officer_id",
      "completed",
    ]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_task_assignment_completion", {
    p_task_id: validation.data.task_id,
    p_officer_id: validation.data.officer_id,
    p_completed: validation.data.completed,
    p_period_context: String(form.get("writable_period") ?? ""),
  });
  if (error)
    return formFailure(mutationError(error.message), form, [
      "task_id",
      "officer_id",
      "completed",
    ]);
  revalidateTaskPaths(validation.data.task_id);
  return {
    error: "",
    success: validation.data.completed
      ? "Marked completed"
      : "Marked not completed",
  };
}

export async function approveAllPendingTaskCompletions(
  _previous: FormActionState,
  form: FormData,
) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: form.get("writable_period"),
  });
  const validation = bulkTaskAssignmentInputSchema.safeParse({
    task_id: form.get("task_id") ?? "",
    officer_ids: form.getAll("officer_ids"),
  });
  if (!validation.success)
    return validationFailure(
      validation.error,
      form,
      ["task_id", "officer_ids"],
      ["officer_ids"],
    );
  const periodContext = String(form.get("writable_period") ?? "");
  const uniqueOfficerIds = [...new Set(validation.data.officer_ids)];
  const supabase = await createClient();
  let approvedCount = 0;
  for (const officerId of uniqueOfficerIds) {
    const { error } = await supabase.rpc("set_task_assignment_completion", {
      p_task_id: validation.data.task_id,
      p_officer_id: officerId,
      p_completed: true,
      p_period_context: periodContext,
    });
    if (error) {
      if (approvedCount > 0) revalidateTaskPaths(validation.data.task_id);
      const detail = mutationError(error.message);
      const message =
        approvedCount > 0
          ? `Approved ${approvedCount} of ${uniqueOfficerIds.length} completions before an error occurred: ${detail}`
          : detail;
      return formFailure(message, form, ["task_id"]);
    }
    approvedCount += 1;
  }
  revalidateTaskPaths(validation.data.task_id);
  return {
    error: "",
    success: `${approvedCount} completion${approvedCount === 1 ? "" : "s"} approved`,
  };
}

export async function removeTaskAssignment(
  _previous: FormActionState,
  form: FormData,
) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: form.get("writable_period"),
  });
  const validation = removeTaskAssignmentInputSchema.safeParse({
    task_id: form.get("task_id") ?? "",
    officer_id: form.get("officer_id") ?? "",
  });
  if (!validation.success)
    return validationFailure(validation.error, form, ["task_id", "officer_id"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_task_assignment", {
    p_task_id: validation.data.task_id,
    p_officer_id: validation.data.officer_id,
  });
  if (error)
    return formFailure(mutationError(error.message), form, [
      "task_id",
      "officer_id",
    ]);
  revalidateTaskPaths(validation.data.task_id);
  return { error: "", success: "Officer removed from task" };
}

function recurringTaskLifecycleFields(form: FormData) {
  const seriesId = Number(form.get("recurrence_series_id"));
  const revision = Number(form.get("recurrence_revision"));
  const requestKey = String(form.get("mutation_request_key") ?? "");
  const scope = String(form.get("scope") ?? "occurrence");
  if (
    !Number.isSafeInteger(seriesId) ||
    seriesId < 1 ||
    !Number.isInteger(revision) ||
    revision < 0 ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      requestKey,
    ) ||
    !["occurrence", "following", "series"].includes(scope)
  )
    return null;
  return { seriesId, revision, requestKey, scope };
}

export async function removeTask(_previous: FormActionState, form: FormData) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: form.get("writable_period"),
  });
  const validation = taskRecordInputSchema.safeParse({
    task_id: form.get("task_id") ?? "",
  });
  if (!validation.success)
    return { error: validation.error.issues[0].message, success: "" };
  const supabase = await createClient();
  const lifecycle = recurringTaskLifecycleFields(form);
  const result = lifecycle
    ? await supabase.rpc("mutate_recurring_task_lifecycle", {
        p_selected_id: validation.data.task_id,
        p_scope: lifecycle.scope,
        p_operation: "delete",
        p_request_key: lifecycle.requestKey,
        p_series_id: lifecycle.seriesId,
        p_revision: lifecycle.revision,
      })
    : await supabase.rpc("remove_task", {
        p_task_id: validation.data.task_id,
      });
  const { error } = result;
  if (error) return { error: mutationError(error.message), success: "" };
  revalidateTaskPaths(validation.data.task_id);
  return { error: "", success: "Task deleted" };
}

export async function restoreTask(_previous: FormActionState, form: FormData) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: form.get("writable_period"),
  });
  const validation = taskRecordInputSchema.safeParse({
    task_id: form.get("task_id") ?? "",
  });
  if (!validation.success)
    return { error: validation.error.issues[0].message, success: "" };
  const supabase = await createClient();
  const lifecycle = recurringTaskLifecycleFields(form);
  const result = lifecycle
    ? await supabase.rpc("mutate_recurring_task_lifecycle", {
        p_selected_id: validation.data.task_id,
        p_scope: lifecycle.scope,
        p_operation: "restore",
        p_request_key: lifecycle.requestKey,
        p_series_id: lifecycle.seriesId,
        p_revision: lifecycle.revision,
      })
    : await supabase.rpc("restore_task", {
        p_task_id: validation.data.task_id,
      });
  const { error } = result;
  if (error) return { error: mutationError(error.message), success: "" };
  revalidateTaskPaths(validation.data.task_id);
  return { error: "", success: "Task restored" };
}

export async function editStandaloneTask(
  _previous: FormActionState,
  form: FormData,
) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: form.get("writable_period"),
  });
  const id = taskRecordInputSchema.safeParse({ task_id: form.get("task_id") });
  const validation = taskDetailsInputSchema.safeParse({
    ...Object.fromEntries(form.entries()),
  });
  const eventIds = validatedTaskEventIds(form);
  if (!id.success)
    return formFailure(id.error.issues[0].message, form, [
      "task_id",
      ...taskFormFields,
    ]);
  if (!validation.success)
    return validationFailure(validation.error, form, [
      "task_id",
      ...taskFormFields.slice(0, 6),
    ]);
  if (!eventIds.success)
    return validationFailure(
      eventIds.error,
      form,
      ["task_id", ...taskFormFields],
      taskMultipleFields,
    );
  const notificationSettings = readNotificationSettings(form, [1440]);
  if (!notificationSettings.success)
    return formFailure(
      notificationSettings.error.issues[0]?.message ??
        "Review reminder settings",
      form,
      taskFormFields,
      undefined,
      taskMultipleFields,
    );
  const dueTime = String(form.get("due_time") ?? "");
  if (dueTime && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(dueTime))
    return formFailure("Enter a valid due time", form, taskFormFields);
  const supabase = await createClient();
  const { error } = await supabase.rpc(
    "update_task_details_with_resources_atomic",
    {
      p_save_settings: taskSaveSettings(
        form,
        notificationSettings.data,
        false,
        dueTime,
      ),
      p_task_id: id.data.task_id,
      p_title: validation.data.title,
      p_description: validation.data.description,
      p_task_type: validation.data.task_type,
      p_branch_id: validation.data.branch_id,
      p_due_date: validation.data.due_date,
      p_points: validation.data.points,
      p_event_ids: eventIds.data,
      p_resource_links: validation.data.resource_links,
    },
  );
  if (error)
    return formFailure(mutationError(error.message), form, [
      "task_id",
      ...taskFormFields.slice(0, 6),
    ]);
  revalidateTaskPaths(id.data.task_id);
  redirect(
    withSuccessNotice(
      await resolveTaskDetailPath(
        supabase,
        id.data.task_id,
        form.get("returnTo"),
      ),
      "task-updated",
    ),
  );
}

export async function editRecurringTask(
  _previous: FormActionState,
  form: FormData,
) {
  await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: form.get("writable_period"),
  });
  const id = taskRecordInputSchema.safeParse({ task_id: form.get("task_id") });
  const validation = createTaskInputSchema.safeParse({
    ...Object.fromEntries(form.entries()),
    recurrence_weekdays: form.getAll("recurrence_weekdays"),
  });
  const eventIds = validatedTaskEventIds(form);
  if (!id.success)
    return formFailure(
      id.error.issues[0].message,
      form,
      ["task_id", ...taskFormFields],
      undefined,
      taskMultipleFields,
    );
  if (!validation.success)
    return validationFailure(
      validation.error,
      form,
      ["task_id", ...taskFieldErrors],
      taskMultipleFields,
    );
  if (!eventIds.success)
    return validationFailure(
      eventIds.error,
      form,
      ["task_id", ...taskFieldErrors],
      taskMultipleFields,
    );
  const notificationSettings = readNotificationSettings(form, [1440]);
  if (!notificationSettings.success)
    return formFailure(
      notificationSettings.error.issues[0]?.message ??
        "Review reminder settings",
      form,
      taskFormFields,
      undefined,
      taskMultipleFields,
    );
  const dueTime = String(form.get("due_time") ?? "");
  if (dueTime && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(dueTime))
    return formFailure("Enter a valid due time", form, taskFormFields);
  const supabase = await createClient();
  try {
    const recurrenceForm = new FormData();
    for (const [name, value] of form.entries()) {
      if (name !== "edited_fields") recurrenceForm.append(name, value);
      else if (
        ![
          "event_ids",
          "resource_links",
          "notification_audience",
          "reminder_offsets",
          "due_time",
        ].includes(String(value))
      )
        recurrenceForm.append(name, value);
    }
    const args = await recurrenceMutation(
      "task",
      id.data.task_id,
      recurrenceForm,
      "edit",
      validation.data,
    );
    const eventLinksChanged = form
      .getAll("edited_fields")
      .includes("event_ids");
    const resourceLinksChanged = form
      .getAll("edited_fields")
      .includes("resource_links");
    const { error } = await supabase.rpc(
      "mutate_recurring_task_with_resources_atomic",
      {
        ...args,
        p_save_settings: taskSaveSettings(
          form,
          notificationSettings.data,
          false,
          dueTime,
        ),
        ...(eventLinksChanged ? { p_event_ids: eventIds.data } : {}),
        ...(resourceLinksChanged
          ? { p_resource_links: validation.data.resource_links }
          : {}),
      },
    );
    if (error)
      return formFailure(
        mutationError(error.message),
        form,
        ["task_id", ...taskFormFields],
        undefined,
        taskMultipleFields,
      );
  } catch (error) {
    return formFailure(
      recurrenceMutationError(error),
      form,
      ["task_id", ...taskFormFields],
      undefined,
      taskMultipleFields,
    );
  }
  revalidateTaskPaths(id.data.task_id);
  const destination =
    form.get("scope") === "series"
      ? (safeReturnTo(form.get("returnTo")) ?? "/tasks")
      : await resolveTaskDetailPath(
          supabase,
          id.data.task_id,
          form.get("returnTo"),
        );
  redirect(withSuccessNotice(destination, "task-updated"));
}

async function resolveTaskDetailPath(
  supabase: Awaited<ReturnType<typeof createClient>>,
  taskId: number,
  returnTo: FormDataEntryValue | null,
): Promise<Route> {
  const [task, periods] = await Promise.all([
    supabase.from("tasks").select("due_date").eq("id", taskId).maybeSingle(),
    supabase.from("academic_periods").select("id,starts_on,ends_on"),
  ]);
  const href = new URL(
    withReturnTo(`/tasks/${taskId}`, returnTo),
    "https://cappy.invalid",
  );
  const date = task.data?.due_date;
  const availablePeriods =
    !periods.error && Array.isArray(periods.data) ? periods.data : [];
  const matching =
    !task.error && date
      ? academicPeriodForDate(date, availablePeriods)
      : undefined;
  const { today } = currentDenverWeek(new Date());
  const current = academicPeriodForDate(today, availablePeriods);
  href.searchParams.delete("period");
  if (availablePeriods.length > 0) {
    if (!matching) href.searchParams.set("period", "none");
    else if (matching.id !== current?.id)
      href.searchParams.set("period", String(matching.id));
  }
  return `${href.pathname}${href.search}` as Route;
}
