"use client";

import { useCallback, useRef, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { GripVertical, Lock, X } from "lucide-react";
import {
  Badge,
  BranchBadges,
  CatalogValueBadge,
  StatusBadge,
} from "@/components/ui";
import { emitToast } from "@/components/toast-region";
import {
  formatLabel,
  formatRelativeDayCue,
  formatTaskDeadline,
} from "@/lib/presentation";
import { formatPoints, formatPointsAria } from "@/lib/participation";
import { withReturnTo } from "@/lib/return-context";
import { initialFormActionState } from "@/lib/form-feedback";
import {
  PERSONAL_BOARD_COLUMNS,
  SHARED_BOARD_COLUMNS,
  activeAssignments,
  applyOptimisticPersonalMove,
  derivePersonalTaskColumn,
  deriveSharedTaskSummary,
  personalMoveActions,
  resolvePersonalDropAction,
  type BoardAssignment,
  type BoardTaskRecord,
  type PersonalBoardColumn,
  type PersonalMoveAction,
  type SharedBoardColumn,
} from "@/lib/task-board";
import {
  approveAllPendingTaskCompletions,
  approveTaskAssignmentCompletion,
  rejectTaskAssignmentCompletion,
  removeTaskAssignment,
  selfAssignTask,
  selfCompleteTaskAssignment,
  setOwnTaskAssignmentProgress,
  setTaskAssignmentCompletion,
} from "./actions";
import { useKanbanPointerDrag } from "./use-kanban-pointer-drag";

export type BoardOfficerOption = {
  id: number;
  name: string;
  status: string;
};

type TasksBoardViewProps = {
  mode: "personal" | "shared";
  tasks: BoardTaskRecord[];
  actorId: number;
  canReviewAllBranches: boolean;
  actorBranchIds: number[];
  isLead: boolean;
  isHistorical: boolean;
  today: string;
  returnTo: string;
  officers: BoardOfficerOption[];
  scopeNotice?: string | null;
};

const COLUMN_DOT_STYLES: Record<
  PersonalBoardColumn | SharedBoardColumn,
  string
> = {
  available: "border border-dashed border-muted bg-transparent",
  todo: "bg-muted",
  in_progress: "bg-info",
  in_review: "bg-warning",
  done: "bg-success",
};

function canActorReviewBranch(
  branchId: number,
  {
    canReviewAllBranches,
    isLead,
    actorBranchIds,
  }: {
    canReviewAllBranches: boolean;
    isLead: boolean;
    actorBranchIds: number[];
  },
) {
  return canReviewAllBranches || (isLead && actorBranchIds.includes(branchId));
}

function assignmentStatusLabel(assignment: BoardAssignment): {
  label: string;
  tone: "amber" | "green" | "blue" | "neutral";
  rank: number;
} {
  if (assignment.completion_approval_pending) {
    return { label: "In review", tone: "amber", rank: 0 };
  }
  if (assignment.completed_at != null) {
    return { label: "Done", tone: "green", rank: 3 };
  }
  if (assignment.started_at != null) {
    return { label: "In progress", tone: "blue", rank: 1 };
  }
  return { label: "To do", tone: "neutral", rank: 2 };
}

export default function TasksBoardView({
  mode,
  tasks: serverTasks,
  actorId,
  canReviewAllBranches,
  actorBranchIds,
  isLead,
  isHistorical,
  today,
  returnTo,
  officers,
  scopeNotice,
}: TasksBoardViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const writablePeriod = searchParams?.get("period") ?? "current";
  const [optimisticMap, setOptimisticMap] = useState<
    Record<number, { task: BoardTaskRecord; base: BoardTaskRecord[] }>
  >({});
  const tasks = useMemo(
    () =>
      serverTasks.map((task) => {
        const entry = optimisticMap[task.id];
        return entry && entry.base === serverTasks ? entry.task : task;
      }),
    [optimisticMap, serverTasks],
  );
  const [busyTaskIds, setBusyTaskIds] = useState<Record<number, boolean>>({});
  const [boardError, setBoardError] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [rosterTaskId, setRosterTaskId] = useState<number | null>(null);
  const [rosterBusyKey, setRosterBusyKey] = useState<string | null>(null);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const [selectedMobileColumn, setSelectedMobileColumn] = useState<
    string | null
  >(null);
  const [, startRefreshTransition] = useTransition();

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const showRoster = useCallback((dialog: HTMLDialogElement | null) => {
    dialogRef.current = dialog;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const officerMap = useMemo(() => {
    const map = new Map<number, BoardOfficerOption>();
    for (const officer of officers) map.set(officer.id, officer);
    return map;
  }, [officers]);

  const personalColumns = useMemo(() => {
    const grouped: Record<PersonalBoardColumn, BoardTaskRecord[]> = {
      available: [],
      todo: [],
      in_progress: [],
      in_review: [],
      done: [],
    };
    if (mode !== "personal") return grouped;
    for (const task of tasks) {
      const col = derivePersonalTaskColumn(task, actorId);
      if (col && !(isHistorical && col === "available"))
        grouped[col].push(task);
    }
    return grouped;
  }, [actorId, isHistorical, mode, tasks]);

  const sharedColumns = useMemo(() => {
    const grouped: Record<
      SharedBoardColumn,
      {
        task: BoardTaskRecord;
        summary: ReturnType<typeof deriveSharedTaskSummary>;
      }[]
    > = {
      todo: [],
      in_progress: [],
      in_review: [],
      done: [],
    };
    if (mode !== "shared") return grouped;
    for (const task of tasks) {
      const summary = deriveSharedTaskSummary(task, {
        today,
        actorId,
        isHistorical,
      });
      grouped[summary.column].push({ task, summary });
    }
    return grouped;
  }, [actorId, isHistorical, mode, tasks, today]);

  const rosterTask = useMemo(
    () =>
      rosterTaskId === null
        ? null
        : (tasks.find((task) => task.id === rosterTaskId) ?? null),
    [rosterTaskId, tasks],
  );

  const clearOptimisticTask = useCallback((taskId: number) => {
    setOptimisticMap((prev) => {
      const next = { ...prev };
      delete next[taskId];
      return next;
    });
  }, []);

  const executePersonalAction = useCallback(
    async (task: BoardTaskRecord, action: PersonalMoveAction) => {
      if (busyTaskIds[task.id]) return;
      setBoardError(null);
      const optimistic = applyOptimisticPersonalMove(
        task,
        actorId,
        action,
        new Date().toISOString(),
      );
      setBusyTaskIds((prev) => ({ ...prev, [task.id]: true }));
      setOptimisticMap((prev) => ({
        ...prev,
        [task.id]: { task: optimistic, base: serverTasks },
      }));
      const targetColumnLabel =
        PERSONAL_BOARD_COLUMNS.find((col) => col.id === action.target)?.label ??
        action.target;
      setLiveAnnouncement(`Moving "${task.title}" to ${targetColumnLabel}.`);

      const formData = new FormData();
      formData.set("writable_period", writablePeriod);
      formData.set("task_id", String(task.id));

      try {
        let result: { error?: string; success?: string };
        if (action.kind === "self_assign") {
          result = await selfAssignTask(initialFormActionState, formData);
        } else if (action.kind === "start") {
          formData.set("started", "true");
          result = await setOwnTaskAssignmentProgress(
            initialFormActionState,
            formData,
          );
        } else if (action.kind === "stop") {
          formData.set("started", "false");
          result = await setOwnTaskAssignmentProgress(
            initialFormActionState,
            formData,
          );
        } else if (action.kind === "unassign") {
          formData.set("officer_id", String(actorId));
          result = await removeTaskAssignment(initialFormActionState, formData);
        } else {
          result = await selfCompleteTaskAssignment(
            initialFormActionState,
            formData,
          );
        }

        if (result.error) {
          setLiveAnnouncement("");
          clearOptimisticTask(task.id);
          setBoardError(result.error);
          emitToast(result.error, "error");
          startRefreshTransition(() => router.refresh());
          return;
        }

        setSelectedMobileColumn(action.target);
        setLiveAnnouncement(`Moved "${task.title}" to ${targetColumnLabel}.`);
        if (result.success) {
          emitToast(result.success, "success", {
            celebrate:
              action.kind === "self_complete" || action.kind === "self_assign",
          });
        }
        startRefreshTransition(() => router.refresh());
      } catch {
        setLiveAnnouncement("");
        clearOptimisticTask(task.id);
        const message =
          "Could not update this task right now. Refresh and try again.";
        setBoardError(message);
        emitToast(message, "error");
        startRefreshTransition(() => router.refresh());
      } finally {
        setBusyTaskIds((prev) => {
          const next = { ...prev };
          delete next[task.id];
          return next;
        });
      }
    },
    [
      actorId,
      busyTaskIds,
      clearOptimisticTask,
      router,
      serverTasks,
      writablePeriod,
    ],
  );

  const handleKanbanDrop = useCallback(
    (
      taskId: number,
      fromColumn: PersonalBoardColumn,
      toColumn: PersonalBoardColumn,
    ) => {
      const task = tasks.find((item) => item.id === taskId);
      if (
        !task ||
        mode !== "personal" ||
        derivePersonalTaskColumn(task, actorId) !== fromColumn
      ) {
        setBoardError(
          "This card changed. Check its current status and try again.",
        );
        return;
      }
      const action = resolvePersonalDropAction(fromColumn, toColumn, {
        isHistorical,
        isDeleted: task.removed_at != null,
        isClosed: task.no_longer_needed_at != null,
        selfCompleteAutoApproves: canActorReviewBranch(task.branch_id, {
          canReviewAllBranches,
          isLead,
          actorBranchIds,
        }),
      });
      if (!action) {
        if (toColumn === "done" && fromColumn !== "done") {
          emitToast(
            "Completion requires Lead or Admin approval. Drop into In review to submit.",
            "error",
          );
        }
        return;
      }
      void executePersonalAction(task, action);
    },
    [
      actorId,
      mode,
      actorBranchIds,
      canReviewAllBranches,
      executePersonalAction,
      isHistorical,
      isLead,
      tasks,
    ],
  );

  const {
    activeDrag,
    overlayRef,
    scrollContainerRef,
    registerColumnRef,
    startPointerDrag,
  } = useKanbanPointerDrag<PersonalBoardColumn>({
    onDrop: handleKanbanDrop,
  });

  const draggingTask = useMemo(
    () =>
      activeDrag === null
        ? null
        : (tasks.find((task) => task.id === activeDrag.taskId) ?? null),
    [activeDrag, tasks],
  );

  async function executeSharedSelfAssign(task: BoardTaskRecord) {
    if (busyTaskIds[task.id]) return;
    setBoardError(null);
    const optimistic = applyOptimisticPersonalMove(
      task,
      actorId,
      { kind: "self_assign", target: "todo", label: "Assign to me" },
      new Date().toISOString(),
    );
    setBusyTaskIds((prev) => ({ ...prev, [task.id]: true }));
    setOptimisticMap((prev) => ({
      ...prev,
      [task.id]: { task: optimistic, base: serverTasks },
    }));

    const formData = new FormData();
    formData.set("writable_period", writablePeriod);
    formData.set("task_id", String(task.id));
    try {
      const result = await selfAssignTask(initialFormActionState, formData);
      if (result.error) {
        clearOptimisticTask(task.id);
        setBoardError(result.error);
        emitToast(result.error, "error");
        startRefreshTransition(() => router.refresh());
        return;
      }
      if (result.success) {
        emitToast(result.success, "success", { celebrate: true });
      }
      startRefreshTransition(() => router.refresh());
    } catch {
      clearOptimisticTask(task.id);
      const message = "Could not assign this task right now.";
      setBoardError(message);
      emitToast(message, "error");
      startRefreshTransition(() => router.refresh());
    } finally {
      setBusyTaskIds((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
    }
  }

  async function executeRosterAction(
    busyKey: string,
    _taskId: number,
    run: () => Promise<{ error?: string; success?: string }>,
    celebrate = false,
  ) {
    if (rosterBusyKey !== null) return;
    setRosterError(null);
    setRosterBusyKey(busyKey);
    try {
      const result = await run();
      if (result.error) {
        setRosterError(result.error);
        emitToast(result.error, "error");
        return;
      }
      if (result.success) {
        emitToast(result.success, "success", { celebrate });
      }
      startRefreshTransition(() => router.refresh());
    } catch {
      const message = "Could not update assignment status right now.";
      setRosterError(message);
      emitToast(message, "error");
    } finally {
      setRosterBusyKey(null);
    }
  }

  function renderCardMeta(task: BoardTaskRecord, overdue: boolean) {
    const cue = !overdue ? formatRelativeDayCue(task.due_date) : null;
    const hasPoints =
      typeof task.points === "number" &&
      Number.isFinite(task.points) &&
      task.points > 0;
    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <BranchBadges branches={[task.branches]} />
          <CatalogValueBadge color={task.task_types?.color}>
            {formatLabel(task.task_type)}
          </CatalogValueBadge>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          {overdue && <Badge tone="amber">Overdue</Badge>}
          {task.no_longer_needed_at && (
            <StatusBadge status="No longer needed" />
          )}
          <span className="tabular-nums">
            {formatTaskDeadline(task.due_date, task.due_time)}
          </span>
          {cue && (
            <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium text-muted">
              {cue}
            </span>
          )}
          {hasPoints && (
            <span
              aria-label={`${formatPointsAria(task.points)} on completion`}
              className="ml-auto shrink-0 whitespace-nowrap text-xs font-semibold tabular-nums text-success"
            >
              {formatPoints(task.points)}
            </span>
          )}
        </div>
      </div>
    );
  }

  const columnList =
    mode === "personal" ? PERSONAL_BOARD_COLUMNS : SHARED_BOARD_COLUMNS;

  const defaultMobileColumn = useMemo(() => {
    if (mode === "personal") {
      const priority: PersonalBoardColumn[] = [
        "todo",
        "in_progress",
        "available",
        "in_review",
        "done",
      ];
      return (
        priority.find((col) => personalColumns[col].length > 0) ?? "available"
      );
    }
    const priority: SharedBoardColumn[] = [
      "in_progress",
      "in_review",
      "todo",
      "done",
    ];
    return priority.find((col) => sharedColumns[col].length > 0) ?? "todo";
  }, [mode, personalColumns, sharedColumns]);

  const mobileColumn =
    selectedMobileColumn &&
    columnList.some((column) => column.id === selectedMobileColumn)
      ? selectedMobileColumn
      : defaultMobileColumn;

  const draggingOverdue =
    draggingTask != null &&
    !draggingTask.no_longer_needed_at &&
    !draggingTask.removed_at &&
    draggingTask.due_date < today &&
    activeDrag?.fromColumn !== "done";

  return (
    <div className="space-y-3" data-testid="tasks-board">
      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {scopeNotice && (
        <p
          role="note"
          className="rounded-md border border-border bg-surface-muted/60 px-3 py-2 text-xs text-secondary"
        >
          {scopeNotice}
        </p>
      )}
      {isHistorical && (
        <p
          role="status"
          className="rounded-md border border-border bg-surface-muted/60 px-3 py-2 text-xs text-secondary"
        >
          Viewing a historical academic period in read-only mode. Progress and
          completions cannot be changed here.
        </p>
      )}
      {boardError && (
        <div
          role="alert"
          className="feedback-message feedback-error flex flex-wrap items-center justify-between gap-2 text-sm"
        >
          <span>{boardError}</span>
          <button
            type="button"
            className="compact-action-button"
            onClick={() => setBoardError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mobile column switcher for clean narrow-screen navigation */}
      <div
        role="group"
        aria-label="Board columns"
        className="flex gap-1.5 overflow-x-auto pb-1 md:hidden"
      >
        {columnList.map((column) => {
          const count =
            mode === "personal"
              ? personalColumns[column.id as PersonalBoardColumn].length
              : sharedColumns[column.id as SharedBoardColumn].length;
          const active = mobileColumn === column.id;
          return (
            <button
              key={column.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedMobileColumn(column.id)}
              className={`!min-h-8 inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                active
                  ? "border-brand-border bg-brand-bg text-brand"
                  : "border-border bg-surface text-secondary hover:text-foreground"
              }`}
            >
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${COLUMN_DOT_STYLES[column.id]}`}
              />
              {column.label}
              <span className="tabular-nums opacity-80">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Board columns */}
      <div
        ref={scrollContainerRef}
        className={
          mode === "personal"
            ? "flex flex-col gap-2.5 md:flex-row md:items-stretch md:overflow-x-auto md:pb-2"
            : "grid grid-cols-1 gap-3 md:grid-cols-2 md:items-stretch xl:grid-cols-4"
        }
      >
        {mode === "personal"
          ? PERSONAL_BOARD_COLUMNS.map((column) => {
              const items = personalColumns[column.id];
              const draggingAction =
                draggingTask && activeDrag
                  ? resolvePersonalDropAction(
                      activeDrag.fromColumn,
                      column.id,
                      {
                        isHistorical,
                        isDeleted: draggingTask.removed_at != null,
                        isClosed: draggingTask.no_longer_needed_at != null,
                        selfCompleteAutoApproves: canActorReviewBranch(
                          draggingTask.branch_id,
                          { canReviewAllBranches, isLead, actorBranchIds },
                        ),
                      },
                    )
                  : null;
              const isDragging = activeDrag !== null;
              const isSourceColumn = activeDrag?.fromColumn === column.id;
              const isValidDropTarget = Boolean(draggingAction);
              const isDropHighlighted =
                isValidDropTarget && activeDrag?.hoveredColumn === column.id;
              const isLockedDoneColumn =
                isDragging &&
                column.id === "done" &&
                !isValidDropTarget &&
                !isSourceColumn;
              const isDimmedColumn =
                isDragging && !isValidDropTarget && !isSourceColumn;

              return (
                <section
                  key={column.id}
                  ref={(node) => registerColumnRef(column.id, node)}
                  data-board-column={column.id}
                  aria-label={`${column.label} (${items.length})`}
                  className={`${
                    mobileColumn === column.id ? "flex" : "hidden md:flex"
                  } min-w-0 flex-col rounded-lg border p-2 transition-all duration-150 md:h-[calc(100vh-14.5rem)] md:min-h-[24rem] md:w-[15rem] md:shrink-0 xl:w-auto xl:min-w-[11.5rem] xl:flex-1 ${
                    isDropHighlighted
                      ? "border-dashed border-brand bg-brand-bg/35 ring-1 ring-brand/40"
                      : isValidDropTarget
                        ? "border-dashed border-brand/55 bg-surface-muted/75"
                        : "border-border bg-surface-muted/45"
                  } ${isDimmedColumn ? "opacity-55" : ""}`}
                >
                  <header className="mb-2 flex shrink-0 items-center justify-between gap-2 px-1 pt-0.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`size-2 shrink-0 rounded-full ${COLUMN_DOT_STYLES[column.id]}`}
                      />
                      <h2 className="truncate text-xs font-semibold uppercase tracking-wide text-secondary">
                        {column.label}
                      </h2>
                    </div>
                    <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold tabular-nums text-muted ring-1 ring-border">
                      {items.length}
                    </span>
                  </header>

                  {isDropHighlighted && draggingAction && (
                    <div className="mb-2 shrink-0 rounded-md border border-brand-border bg-brand-bg px-2 py-1.5 text-center text-xs font-semibold text-brand">
                      Drop to {draggingAction.label.toLowerCase()}
                    </div>
                  )}

                  {isLockedDoneColumn && (
                    <div className="mb-2 flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-border bg-surface/80 px-2 py-1.5 text-[11px] font-medium text-muted">
                      <Lock className="size-3 shrink-0" aria-hidden="true" />
                      <span>Approval required · drop in In review</span>
                    </div>
                  )}

                  <div className="min-h-0 flex flex-1 flex-col overflow-y-auto pr-0.5">
                    {items.length === 0 ? (
                      <div
                        className={`flex min-h-[7.5rem] flex-1 items-center justify-center rounded-md border border-dashed px-3 py-6 text-center text-xs transition-colors ${
                          isDropHighlighted
                            ? "border-brand bg-brand-bg/25 font-medium text-brand"
                            : isValidDropTarget
                              ? "border-brand/45 text-secondary"
                              : "border-border/80 text-muted"
                        }`}
                      >
                        {isValidDropTarget && draggingAction
                          ? `Drop here to ${draggingAction.label.toLowerCase()}`
                          : column.emptyLabel}
                      </div>
                    ) : (
                      <ul className="flex flex-col gap-2 pb-0.5">
                        {items.map((task) => {
                          const selfCompleteAutoApproves = canActorReviewBranch(
                            task.branch_id,
                            { canReviewAllBranches, isLead, actorBranchIds },
                          );
                          const actions = personalMoveActions(column.id, {
                            isHistorical,
                            isDeleted: task.removed_at != null,
                            isClosed: task.no_longer_needed_at != null,
                            selfCompleteAutoApproves,
                          });
                          const isBusy = Boolean(busyTaskIds[task.id]);
                          const canDrag = actions.length > 0 && !isBusy;
                          const isBeingDragged = activeDrag?.taskId === task.id;
                          const overdue =
                            !task.no_longer_needed_at &&
                            !task.removed_at &&
                            task.due_date < today &&
                            column.id !== "done";

                          return (
                            <li
                              key={task.id}
                              data-board-card={task.id}
                              data-draggable={canDrag ? "true" : "false"}
                              onPointerDown={(event) => {
                                if (!canDrag) return;
                                startPointerDrag(event, {
                                  taskId: task.id,
                                  fromColumn: column.id,
                                  fromHandle: false,
                                  cardElement: event.currentTarget,
                                });
                              }}
                              className={`group rounded-md border p-2.5 transition-all duration-150 ${
                                isBeingDragged
                                  ? "border-dashed border-brand/60 bg-brand-bg/15 opacity-40 shadow-none"
                                  : "border-border bg-surface shadow-xs hover:border-border-strong"
                              } ${
                                canDrag
                                  ? "cursor-grab select-none active:cursor-grabbing"
                                  : ""
                              } ${isBusy ? "opacity-65" : ""}`}
                            >
                              <div className="space-y-2">
                                <div className="flex items-start justify-between gap-1.5">
                                  <Link
                                    href={withReturnTo(
                                      `/tasks/${task.id}`,
                                      returnTo,
                                    )}
                                    className="block min-w-0 flex-1 text-sm font-semibold leading-snug text-foreground hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                                  >
                                    {task.title}
                                  </Link>
                                  {canDrag && (
                                    <span
                                      data-drag-handle="true"
                                      title="Drag card to another column"
                                      aria-hidden="true"
                                      onPointerDown={(event) => {
                                        event.stopPropagation();
                                        const cardEl =
                                          event.currentTarget.closest("li");
                                        startPointerDrag(event, {
                                          taskId: task.id,
                                          fromColumn: column.id,
                                          fromHandle: true,
                                          cardElement: cardEl,
                                        });
                                      }}
                                      className="-mr-1 -mt-0.5 inline-flex size-6 shrink-0 touch-none items-center justify-center rounded text-muted/70 transition-colors hover:bg-hover hover:text-foreground"
                                    >
                                      <GripVertical className="size-3.5" />
                                    </span>
                                  )}
                                </div>
                                {renderCardMeta(task, overdue)}
                                {column.id === "in_review" && (
                                  <p className="text-[11px] font-medium text-warning">
                                    Awaiting Lead/Admin approval
                                  </p>
                                )}
                                {column.id === "done" && (
                                  <p className="text-[11px] font-medium text-success">
                                    Approved
                                  </p>
                                )}
                                {actions.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-2">
                                    {actions.map((action, index) => (
                                      <button
                                        key={`${action.kind}-${action.target}`}
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void executePersonalAction(
                                            task,
                                            action,
                                          )
                                        }
                                        className={`compact-action-button !h-7 !min-h-7 !px-2 text-xs ${
                                          index === 0
                                            ? "compact-action-button--primary"
                                            : "!border !border-border !bg-surface-muted/60 hover:!border-border-strong hover:!bg-hover hover:!text-foreground"
                                        }`}
                                      >
                                        {isBusy ? "Saving…" : action.label}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </section>
              );
            })
          : SHARED_BOARD_COLUMNS.map((column) => {
              const items = sharedColumns[column.id];
              return (
                <section
                  key={column.id}
                  data-board-column={column.id}
                  aria-label={`${column.label} (${items.length})`}
                  className={`${
                    mobileColumn === column.id ? "flex" : "hidden md:flex"
                  } min-w-0 flex-col rounded-lg border border-border bg-surface-muted/45 p-2.5 md:h-[calc(100vh-14.5rem)] md:min-h-[24rem]`}
                >
                  <header className="mb-2.5 flex shrink-0 items-center justify-between gap-2 px-1 pt-0.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`size-2 shrink-0 rounded-full ${COLUMN_DOT_STYLES[column.id]}`}
                      />
                      <h2 className="truncate text-xs font-semibold uppercase tracking-wide text-secondary">
                        {column.label}
                      </h2>
                    </div>
                    <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold tabular-nums text-muted ring-1 ring-border">
                      {items.length}
                    </span>
                  </header>

                  <div className="min-h-0 flex flex-1 flex-col overflow-y-auto pr-0.5">
                    {items.length === 0 ? (
                      <div className="flex min-h-[7.5rem] flex-1 items-center justify-center rounded-md border border-dashed border-border/80 px-3 py-6 text-center text-xs text-muted">
                        {column.emptyLabel}
                      </div>
                    ) : (
                      <ul className="flex flex-col gap-2.5 pb-0.5">
                        {items.map(({ task, summary }) => {
                          const isBusy = Boolean(busyTaskIds[task.id]);
                          const canReview =
                            !isHistorical &&
                            task.removed_at == null &&
                            canActorReviewBranch(task.branch_id, {
                              canReviewAllBranches,
                              isLead,
                              actorBranchIds,
                            });
                          const pct =
                            summary.total > 0
                              ? Math.round(
                                  (summary.approved / summary.total) * 100,
                                )
                              : 0;

                          return (
                            <li
                              key={task.id}
                              data-board-card={task.id}
                              className={`rounded-md border border-border bg-surface p-3 shadow-xs transition-colors hover:border-border-strong ${
                                isBusy ? "opacity-65" : ""
                              }`}
                            >
                              <div className="space-y-2.5">
                                <Link
                                  href={withReturnTo(
                                    `/tasks/${task.id}`,
                                    returnTo,
                                  )}
                                  className="block text-sm font-semibold leading-snug text-foreground hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                                >
                                  {task.title}
                                </Link>
                                {renderCardMeta(task, summary.isOverdue)}

                                {/* Progress summary */}
                                <div className="space-y-1.5 rounded-md bg-surface-muted/60 px-2.5 py-2">
                                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                                    <span className="font-medium tabular-nums text-foreground">
                                      {summary.total === 0
                                        ? "Unassigned"
                                        : `${summary.approved}/${summary.total} approved`}
                                    </span>
                                    {summary.pendingReview > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRosterError(null);
                                          setRosterTaskId(task.id);
                                        }}
                                        className="!min-h-6 rounded-full border border-warning-border bg-warning-bg px-2 py-0.5 text-[11px] font-semibold text-warning transition-opacity hover:opacity-90"
                                      >
                                        {summary.pendingReview} pending review
                                      </button>
                                    )}
                                  </div>
                                  {summary.total > 0 && (
                                    <div
                                      className="h-1.5 w-full overflow-hidden rounded-full bg-border/80"
                                      aria-hidden="true"
                                    >
                                      <div
                                        className="h-full rounded-full bg-success transition-all"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  )}
                                  {summary.ownAssignment && (
                                    <p className="text-[11px] text-muted">
                                      Your status:{" "}
                                      <span className="font-medium text-secondary">
                                        {
                                          assignmentStatusLabel(
                                            summary.ownAssignment,
                                          ).label
                                        }
                                      </span>
                                    </p>
                                  )}
                                </div>

                                {/* Card actions */}
                                <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-2">
                                  {summary.canSelfAssign && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void executeSharedSelfAssign(task)
                                      }
                                      className="compact-action-button compact-action-button--primary"
                                    >
                                      {isBusy ? "Assigning…" : "Assign to me"}
                                    </button>
                                  )}
                                  {(summary.total > 0 || canReview) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRosterError(null);
                                        setRosterTaskId(task.id);
                                      }}
                                      className="compact-action-button !border !border-border !bg-surface-muted/60 hover:!border-border-strong hover:!bg-hover hover:!text-foreground"
                                    >
                                      {summary.pendingReview > 0 && canReview
                                        ? `Review (${summary.pendingReview})`
                                        : `Roster (${summary.total})`}
                                    </button>
                                  )}
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </section>
              );
            })}
      </div>

      {/* Narrow layouts hide all other lanes. Keep valid destinations in reach
          even when the card is far below the column switcher. */}
      {activeDrag &&
        draggingTask &&
        createPortal(
          <div
            aria-hidden="true"
            className="fixed inset-x-2 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[61] flex gap-2 rounded-lg border border-border bg-surface p-2 shadow-xl md:hidden"
          >
            {personalMoveActions(activeDrag.fromColumn, {
              isHistorical,
              isDeleted: draggingTask.removed_at != null,
              isClosed: draggingTask.no_longer_needed_at != null,
              selfCompleteAutoApproves: canActorReviewBranch(
                draggingTask.branch_id,
                { canReviewAllBranches, isLead, actorBranchIds },
              ),
            }).map((action) => (
              <div
                key={action.target}
                data-mobile-drop={action.target}
                className={`flex min-h-14 flex-1 items-center justify-center rounded-md border px-2 text-center text-sm font-semibold ${activeDrag.hoveredColumn === action.target ? "border-brand bg-brand-bg text-brand" : "border-dashed border-border-strong"}`}
              >
                {action.label}
              </div>
            ))}
          </div>,
          document.body,
        )}

      {/* Floating Pointer Drag Overlay */}
      {activeDrag &&
        draggingTask &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={overlayRef}
            aria-hidden="true"
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              width: activeDrag.width,
              transform: `translate3d(${activeDrag.x}px, ${activeDrag.y}px, 0)`,
              zIndex: 60,
              pointerEvents: "none",
              willChange: "transform",
            }}
          >
            <div className="rotate-[0.75deg] scale-[1.02] rounded-md border border-brand bg-surface p-3 shadow-2xl ring-2 ring-brand/40">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="block min-w-0 flex-1 text-sm font-semibold leading-snug text-foreground">
                    {draggingTask.title}
                  </span>
                  <GripVertical className="size-4 shrink-0 text-brand" />
                </div>
                {renderCardMeta(draggingTask, draggingOverdue)}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Participant Roster & Individual Review Modal */}
      {rosterTask &&
        (() => {
          const summary = deriveSharedTaskSummary(rosterTask, {
            today,
            actorId,
            isHistorical,
          });
          const canReview =
            !isHistorical &&
            rosterTask.removed_at == null &&
            canActorReviewBranch(rosterTask.branch_id, {
              canReviewAllBranches,
              isLead,
              actorBranchIds,
            });
          const active = activeAssignments(rosterTask.task_officer_assignments)
            .map((assignment) => {
              const officer = officerMap.get(assignment.officer_id);
              const meta = assignmentStatusLabel(assignment);
              return {
                assignment,
                name: officer?.name ?? `Officer #${assignment.officer_id}`,
                inactive: officer?.status === "inactive",
                ...meta,
              };
            })
            .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
          const pendingOfficerIds = active
            .filter((row) => row.assignment.completion_approval_pending)
            .map((row) => row.assignment.officer_id);

          return (
            <dialog
              ref={showRoster}
              aria-labelledby="board-roster-title"
              className="cappy-dialog m-auto w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-lg border border-border-strong bg-surface p-0 text-foreground shadow-2xl backdrop:bg-black/55"
              onClose={() => setRosterTaskId(null)}
              onClick={(event) => {
                if (event.target === event.currentTarget)
                  event.currentTarget.close();
              }}
            >
              <div className="flex max-h-[85dvh] flex-col">
                <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
                  <div className="min-w-0 space-y-1">
                    <h3
                      id="board-roster-title"
                      className="text-base font-semibold leading-snug text-foreground"
                    >
                      {rosterTask.title}
                    </h3>
                    <p className="text-xs text-muted">
                      {summary.approved}/{summary.total} approved
                      {summary.pendingReview > 0
                        ? ` · ${summary.pendingReview} pending review`
                        : ""}
                      {" · "}
                      {formatTaskDeadline(
                        rosterTask.due_date,
                        rosterTask.due_time,
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close roster"
                    onClick={() => dialogRef.current?.close()}
                    className="!min-h-8 inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface-muted p-0 text-secondary hover:bg-hover hover:text-foreground"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
                  {rosterError && (
                    <div
                      role="alert"
                      className="feedback-message feedback-error text-sm"
                    >
                      {rosterError}
                    </div>
                  )}

                  {canReview && pendingOfficerIds.length > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-muted/60 px-3 py-2">
                      <span className="text-xs font-medium text-secondary">
                        {pendingOfficerIds.length} completion reports waiting
                        for review
                      </span>
                      <button
                        type="button"
                        disabled={rosterBusyKey !== null}
                        onClick={() =>
                          void executeRosterAction(
                            `approve-all-${rosterTask.id}`,
                            rosterTask.id,
                            () => {
                              const formData = new FormData();
                              formData.set("writable_period", writablePeriod);
                              formData.set("task_id", String(rosterTask.id));
                              for (const id of pendingOfficerIds) {
                                formData.append("officer_ids", String(id));
                              }
                              return approveAllPendingTaskCompletions(
                                initialFormActionState,
                                formData,
                              );
                            },
                            true,
                          )
                        }
                        className="compact-action-button compact-action-button--primary"
                      >
                        {rosterBusyKey === `approve-all-${rosterTask.id}`
                          ? "Approving…"
                          : `Approve all pending (${pendingOfficerIds.length})`}
                      </button>
                    </div>
                  )}

                  {active.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted">
                      No officers assigned to this task yet.
                    </p>
                  ) : (
                    <ul className="divide-y divide-border rounded-md border border-border">
                      {active.map(
                        ({ assignment, name, inactive, label, tone }) => {
                          const rowKey = `${rosterTask.id}-${assignment.officer_id}`;
                          const isPending =
                            assignment.completion_approval_pending;
                          const isApproved =
                            assignment.completed_at != null && !isPending;

                          return (
                            <li
                              key={assignment.officer_id}
                              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-foreground">
                                  {name}
                                  {inactive ? (
                                    <span className="ml-1 text-xs font-normal text-muted">
                                      (inactive)
                                    </span>
                                  ) : null}
                                </p>
                                <div className="mt-1">
                                  <Badge tone={tone}>{label}</Badge>
                                </div>
                              </div>

                              {canReview && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {isPending ? (
                                    <>
                                      <button
                                        type="button"
                                        disabled={rosterBusyKey !== null}
                                        onClick={() =>
                                          void executeRosterAction(
                                            `approve-${rowKey}`,
                                            rosterTask.id,
                                            () => {
                                              const fd = new FormData();
                                              fd.set(
                                                "writable_period",
                                                writablePeriod,
                                              );
                                              fd.set(
                                                "task_id",
                                                String(rosterTask.id),
                                              );
                                              fd.set(
                                                "officer_id",
                                                String(assignment.officer_id),
                                              );
                                              return approveTaskAssignmentCompletion(
                                                initialFormActionState,
                                                fd,
                                              );
                                            },
                                            true,
                                          )
                                        }
                                        className="compact-action-button compact-action-button--primary"
                                      >
                                        {rosterBusyKey === `approve-${rowKey}`
                                          ? "Approving…"
                                          : "Approve"}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={rosterBusyKey !== null}
                                        onClick={() =>
                                          void executeRosterAction(
                                            `reject-${rowKey}`,
                                            rosterTask.id,
                                            () => {
                                              const fd = new FormData();
                                              fd.set(
                                                "writable_period",
                                                writablePeriod,
                                              );
                                              fd.set(
                                                "task_id",
                                                String(rosterTask.id),
                                              );
                                              fd.set(
                                                "officer_id",
                                                String(assignment.officer_id),
                                              );
                                              return rejectTaskAssignmentCompletion(
                                                initialFormActionState,
                                                fd,
                                              );
                                            },
                                          )
                                        }
                                        className="compact-action-button !border !border-border !bg-surface-muted/60 hover:!border-border-strong hover:!bg-hover hover:!text-foreground"
                                      >
                                        {rosterBusyKey === `reject-${rowKey}`
                                          ? "Rejecting…"
                                          : "Reject"}
                                      </button>
                                    </>
                                  ) : isApproved ? (
                                    <button
                                      type="button"
                                      disabled={rosterBusyKey !== null}
                                      onClick={() =>
                                        void executeRosterAction(
                                          `uncomplete-${rowKey}`,
                                          rosterTask.id,
                                          () => {
                                            const fd = new FormData();
                                            fd.set(
                                              "writable_period",
                                              writablePeriod,
                                            );
                                            fd.set(
                                              "task_id",
                                              String(rosterTask.id),
                                            );
                                            fd.set(
                                              "officer_id",
                                              String(assignment.officer_id),
                                            );
                                            fd.set("completed", "false");
                                            return setTaskAssignmentCompletion(
                                              initialFormActionState,
                                              fd,
                                            );
                                          },
                                        )
                                      }
                                      className="compact-action-button !border !border-border !bg-surface-muted/60 hover:!border-border-strong hover:!bg-hover hover:!text-foreground"
                                    >
                                      {rosterBusyKey === `uncomplete-${rowKey}`
                                        ? "Saving…"
                                        : "Mark incomplete"}
                                    </button>
                                  ) : !rosterTask.no_longer_needed_at ? (
                                    <button
                                      type="button"
                                      disabled={rosterBusyKey !== null}
                                      onClick={() =>
                                        void executeRosterAction(
                                          `complete-${rowKey}`,
                                          rosterTask.id,
                                          () => {
                                            const fd = new FormData();
                                            fd.set(
                                              "writable_period",
                                              writablePeriod,
                                            );
                                            fd.set(
                                              "task_id",
                                              String(rosterTask.id),
                                            );
                                            fd.set(
                                              "officer_id",
                                              String(assignment.officer_id),
                                            );
                                            fd.set("completed", "true");
                                            return setTaskAssignmentCompletion(
                                              initialFormActionState,
                                              fd,
                                            );
                                          },
                                          true,
                                        )
                                      }
                                      className="compact-action-button !border !border-border !bg-surface-muted/60 hover:!border-border-strong hover:!bg-hover hover:!text-foreground"
                                    >
                                      {rosterBusyKey === `complete-${rowKey}`
                                        ? "Saving…"
                                        : "Mark complete"}
                                    </button>
                                  ) : null}
                                </div>
                              )}
                            </li>
                          );
                        },
                      )}
                    </ul>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border bg-surface-muted/40 px-5 py-3">
                  <Link
                    href={withReturnTo(`/tasks/${rosterTask.id}`, returnTo)}
                    className="text-xs font-medium text-brand hover:underline"
                  >
                    Open full Task details →
                  </Link>
                  <span className="text-[11px] text-muted">Esc to close</span>
                </div>
              </div>
            </dialog>
          );
        })()}
    </div>
  );
}
