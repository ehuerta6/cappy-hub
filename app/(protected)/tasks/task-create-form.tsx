"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { emitToast } from "@/components/ui/toast-region";
import type { Tables } from "@/lib/database.types";
import { formatLabel } from "@/lib/presentation";
import {
  initialFormActionState,
  submittedValue,
  submittedValues,
} from "@/lib/form-feedback";
import {
  ActionFeedback,
  Disclosure,
  FieldError,
  fieldLabelClassName,
} from "@/components/ui";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import {
  recurrencePointsImpact,
  type RecurrencePointsImpactOccurrence,
  taskPointsImpactMessage,
  type TaskPointsImpact,
} from "@/lib/points-impact";
import {
  RecurrenceScope,
  changedFormFields,
  type RecurrenceSeries,
} from "@/components/forms/recurrence-scope";
import { createTask, editRecurringTask, editStandaloneTask } from "./actions";
import { RecurrenceFields } from "@/components/forms/recurrence-fields";
import { TaskEventCombobox } from "@/components/forms/task-event-combobox";
import { AcademicPeriodWriteContextField } from "@/components/layout/academic-period-selector";
import { SearchableOfficerChecklist } from "@/components/forms/officer-checklist-filter";
import NotificationSettingsFields from "@/components/forms/notification-settings-fields";
import ResourceLinksEditor from "@/components/forms/resource-links-editor";
import {
  resourceLinksForForm,
  type ResourceLinkView,
} from "@/lib/resource-links";

export default function TaskCreateForm({
  returnTo,
  branches,
  positions = [],
  taskTypes = [],
  officers = [],
  events = [],
  taskEventIds = [],
  recurrenceRequestKey,
  task,
  series,
  notificationSettings,
  resourceLinks = [],
  pointsImpact,
  pointsImpactOccurrences = [],
  defaultBranchId,
}: {
  returnTo?: string;
  branches: { id: number; name: string }[];
  positions?: { id: number; name: string }[];
  taskTypes?: { name: string }[];
  officers?: { id: number; name: string; branches?: string[] }[];
  events?: {
    id: number;
    name: string;
    event_date: string;
    status: string;
    deleted_at: string | null;
  }[];
  taskEventIds?: number[];
  recurrenceRequestKey: string;
  task?: Tables<"tasks">;
  series?: RecurrenceSeries;
  notificationSettings?: {
    allActive: boolean;
    branchIds: number[];
    positionIds: number[];
    reminderOffsets: number[];
  };
  resourceLinks?: ResourceLinkView[];
  pointsImpact?: TaskPointsImpact;
  pointsImpactOccurrences?: RecurrencePointsImpactOccurrence[];
  defaultBranchId?: number;
}) {
  const [state, action, pending] = useActionState(
    task ? (series ? editRecurringTask : editStandaloneTask) : createTask,
    initialFormActionState,
  );
  const fieldErrors = state.fieldErrors ?? {};
  const [editedFields, setEditedFields] = useState<string[]>([]);
  const [pointsImpactMessage, setPointsImpactMessage] = useState<string | null>(
    null,
  );
  const initialEventIds = submittedValues(
    state.values,
    "event_ids",
    taskEventIds.map(String),
  );
  const initialOfficerIds = new Set(
    submittedValues(state.values, "officer_ids").map(Number),
  );
  const selectedEventIds = useRef(initialEventIds);
  const initialResourceLinks = resourceLinksForForm(resourceLinks);
  const resourceLinksValue = submittedValue(
    state.values,
    "resource_links",
    JSON.stringify(initialResourceLinks),
  );
  const currentResourceLinks = useRef(resourceLinksValue);
  const originalDueTime = task?.due_time?.slice(0, 5) ?? "";
  const formRef = useRef<HTMLFormElement>(null);
  const original: Record<string, string | string[]> = task
    ? {
        title: task.title,
        description: task.description,
        task_type: task.task_type,
        branch_id: String(task.branch_id),
        due_date: task.due_date,
        due_time: originalDueTime,
        points: String(task.points),
        event_ids: taskEventIds.map(String),
        resource_links: JSON.stringify(initialResourceLinks),
      }
    : {};

  function updateEditedFields() {
    if (!task || !formRef.current) return;
    const changed = changedFormFields(formRef.current, original).filter(
      (field) => field !== "event_ids" && field !== "resource_links",
    );
    if (currentResourceLinks.current !== original.resource_links)
      changed.push("resource_links");
    const originalEventIds = [...(original.event_ids as string[])].sort();
    if (
      JSON.stringify([...selectedEventIds.current].sort()) !==
      JSON.stringify(originalEventIds)
    ) {
      changed.push("event_ids");
    }
    setEditedFields(changed);
  }

  function updatePointsImpact(form: HTMLFormElement) {
    if (!task || !pointsImpact) return;
    const values = new FormData(form);
    const scope = String(values.get("scope") ?? "occurrence");
    const recurrenceImpact = recurrencePointsImpact(
      pointsImpactOccurrences,
      scope,
      task.recurrence_key,
    );
    const scopedImpact = pointsImpactOccurrences.length
      ? { ...pointsImpact, ...recurrenceImpact }
      : pointsImpact;
    setPointsImpactMessage(
      taskPointsImpactMessage(
        { points: Number(task.points), due_date: task.due_date },
        {
          points: String(values.get("points") ?? ""),
          due_date: String(values.get("due_date") ?? ""),
        },
        scopedImpact,
        scope !== "occurrence" && values.get("change_recurrence") === "on",
        scope !== "occurrence",
      ),
    );
  }
  const submitLabel = pending
    ? task
      ? "Saving…"
      : "Creating…"
    : task
      ? "Save task"
      : "Create task";

  useEffect(() => {
    if (state.error) emitToast(state.error, "error");
  }, [state]);

  return (
    <form
      ref={formRef}
      action={action}
      aria-busy={pending}
      className="event-form task-form"
      onChange={(event) => {
        updateEditedFields();
        updatePointsImpact(event.currentTarget);
      }}
      onSubmit={(submitEvent) => {
        // Enter-key submission must not bypass the Points confirmation.
        const submitter = (submitEvent.nativeEvent as SubmitEvent).submitter;
        const confirmation = submitter?.closest("dialog");
        if (pointsImpactMessage && !confirmation?.open)
          submitEvent.preventDefault();
      }}
    >
      <AcademicPeriodWriteContextField />
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      {task && <input type="hidden" name="task_id" value={task.id} />}
      {series && task && (
        <>
          <input
            type="hidden"
            name="recurrence_original_date"
            value={task.due_date}
          />
          <input
            type="hidden"
            name="recurrence_original_key"
            value={task.recurrence_key ?? ""}
          />
        </>
      )}
      {editedFields.map((field) => (
        <input key={field} type="hidden" name="edited_fields" value={field} />
      ))}
      {series && (
        <div className="lg:col-span-2">
          <RecurrenceScope
            series={series}
            requestKey={recurrenceRequestKey}
            recordType="Task"
            editing
            selectedKey={task?.recurrence_key}
            selectedDate={task?.due_date}
            values={state.values}
            fieldErrors={fieldErrors}
          />
        </div>
      )}
      <input
        type="hidden"
        name="recurrence_request_key"
        value={recurrenceRequestKey}
      />
      <fieldset className="event-form-section">
        <legend>Task details</legend>
        <div className="event-form-fields">
          <label
            className={`task-form-title col-span-full self-start ${fieldLabelClassName}`}
          >
            Title
            <input
              name="title"
              required
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={
                fieldErrors.title ? "task-title-error" : undefined
              }
              defaultValue={submittedValue(
                state.values,
                "title",
                task?.title ?? "",
              )}
            />
            <FieldError id="task-title-error">{fieldErrors.title}</FieldError>
          </label>
          <label
            className={`task-form-description col-span-full self-start ${fieldLabelClassName}`}
          >
            Description
            <textarea
              name="description"
              required
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={
                fieldErrors.description ? "task-description-error" : undefined
              }
              defaultValue={submittedValue(
                state.values,
                "description",
                task?.description ?? "",
              )}
            />
            <FieldError id="task-description-error">
              {fieldErrors.description}
            </FieldError>
          </label>
          <label className={fieldLabelClassName}>
            Type
            <select
              name="task_type"
              required
              aria-invalid={Boolean(fieldErrors.task_type)}
              aria-describedby={
                fieldErrors.task_type ? "task-type-error" : undefined
              }
              defaultValue={submittedValue(
                state.values,
                "task_type",
                task?.task_type ?? "",
              )}
            >
              <option value="" disabled>
                Select task type
              </option>
              {task &&
                !taskTypes.some((type) => type.name === task.task_type) && (
                  <option value={task.task_type}>
                    {task.task_type} (Deleted)
                  </option>
                )}
              {taskTypes.map(({ name }) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <FieldError id="task-type-error">
              {fieldErrors.task_type}
            </FieldError>
          </label>
        </div>
      </fieldset>
      <fieldset className="event-form-section">
        <legend>Schedule and ownership</legend>
        <div className="event-form-fields">
          <label className={fieldLabelClassName}>
            Branch
            <select
              name="branch_id"
              required
              aria-invalid={Boolean(fieldErrors.branch_id)}
              aria-describedby={
                fieldErrors.branch_id ? "task-branch-error" : undefined
              }
              defaultValue={submittedValue(
                state.values,
                "branch_id",
                String(task?.branch_id ?? defaultBranchId ?? ""),
              )}
            >
              <option value="" disabled>
                Select branch
              </option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {formatLabel(branch.name)}
                </option>
              ))}
            </select>
            <FieldError id="task-branch-error">
              {fieldErrors.branch_id}
            </FieldError>
          </label>
          <label className={fieldLabelClassName}>
            Due date
            <input
              name="due_date"
              type="date"
              required
              aria-invalid={Boolean(fieldErrors.due_date)}
              aria-describedby={
                fieldErrors.due_date ? "task-due-date-error" : undefined
              }
              defaultValue={submittedValue(
                state.values,
                "due_date",
                task?.due_date ?? "",
              )}
            />
            <FieldError id="task-due-date-error">
              {fieldErrors.due_date}
            </FieldError>
          </label>
          <label className={fieldLabelClassName}>
            Due time (optional)
            <input
              name="due_time"
              type="time"
              defaultValue={submittedValue(
                state.values,
                "due_time",
                originalDueTime,
              )}
            />
          </label>
          <label className={fieldLabelClassName}>
            Points
            <input
              name="points"
              type="number"
              min="0"
              step="any"
              required
              aria-invalid={Boolean(fieldErrors.points)}
              aria-describedby={
                fieldErrors.points ? "task-points-error" : undefined
              }
              defaultValue={submittedValue(
                state.values,
                "points",
                task ? String(task.points) : "",
              )}
            />
            <FieldError id="task-points-error">{fieldErrors.points}</FieldError>
          </label>
          <TaskEventCombobox
            events={events}
            initialSelectedIds={initialEventIds}
            error={fieldErrors.event_ids}
            onSelectionChange={(ids) => {
              selectedEventIds.current = ids;
              updateEditedFields();
            }}
          />
        </div>
      </fieldset>
      <ResourceLinksEditor
        key={resourceLinksValue}
        initialValue={resourceLinksValue}
        error={fieldErrors.resource_links}
        onChange={(value) => {
          currentResourceLinks.current = value;
          updateEditedFields();
        }}
      />
      {!task && (
        <div className="lg:col-span-2">
          <RecurrenceFields
            recordType="Task"
            values={state.values}
            fieldErrors={fieldErrors}
            firstDate={submittedValue(state.values, "due_date", "")}
          />
        </div>
      )}
      {!task && (
        <fieldset className="event-form-section lg:col-span-2">
          <legend>Assign Officers (optional)</legend>
          <Disclosure
            variant="row"
            open={
              initialOfficerIds.size > 0 ||
              Boolean(fieldErrors.officer_ids || fieldErrors.assignment_scope)
            }
            contentClassName="mt-3 space-y-3 border-t border-border pt-3"
            summary={
              <>
                <span className="text-sm text-muted group-hover:text-foreground">
                  Pre-assign Officers when this Task is created
                  {initialOfficerIds.size > 0
                    ? ` (${initialOfficerIds.size} selected)`
                    : ""}
                </span>
                <span className="rounded border border-border-strong bg-surface-muted px-2.5 py-1 text-xs font-medium text-secondary">
                  Configure
                </span>
              </>
            }
          >
            <p className="event-form-section-description">
              Selected Officers will be assigned when this Task is created. For
              a recurring Task, choose whether to assign them to this occurrence
              or every occurrence in the series.
            </p>
            <SearchableOfficerChecklist
              officers={officers}
              initialSelectedIds={[...initialOfficerIds]}
              disabled={pending}
            />
            <FieldError id="task-officers-error">
              {fieldErrors.officer_ids}
            </FieldError>
            <label className={`max-w-xs ${fieldLabelClassName}`}>
              Apply assignments to
              <select
                name="assignment_scope"
                defaultValue={submittedValue(
                  state.values,
                  "assignment_scope",
                  "occurrence",
                )}
              >
                <option value="occurrence">This occurrence only</option>
                <option value="series">All occurrences in the series</option>
              </select>
              <FieldError id="task-assignment-scope-error">
                {fieldErrors.assignment_scope}
              </FieldError>
            </label>
          </Disclosure>
        </fieldset>
      )}
      <NotificationSettingsFields
        branches={branches}
        positions={positions}
        isEvent={false}
        editing={Boolean(task)}
        values={state.values}
        allActive={notificationSettings?.allActive}
        selectedBranchIds={notificationSettings?.branchIds}
        selectedPositionIds={notificationSettings?.positionIds}
        reminderOffsets={notificationSettings?.reminderOffsets}
      />
      <div className="lg:col-span-2 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
        <div className="min-w-0 flex-1">
          {(state.error || state.success) && <ActionFeedback state={state} />}
        </div>
        {pointsImpactMessage ? (
          <ConfirmationDialog
            title="Change awarded Task Points?"
            description={pointsImpactMessage}
            triggerLabel={submitLabel}
            confirmLabel="Save task"
            pending={pending}
            triggerClassName=""
            validateFormBeforeOpen
          />
        ) : (
          <button type="submit" disabled={pending}>
            {submitLabel}
          </button>
        )}
      </div>
    </form>
  );
}
