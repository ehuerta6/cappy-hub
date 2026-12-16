export type PersonalBoardColumn =
  "available" | "todo" | "in_progress" | "in_review" | "done";

export type SharedBoardColumn = "todo" | "in_progress" | "in_review" | "done";

export type BoardAssignment = {
  officer_id: number;
  started_at: string | null;
  completed_at: string | null;
  completion_approval_pending: boolean;
  removed_at: string | null;
};

export type BoardTaskRecord = {
  id: number;
  title: string;
  description: string;
  due_date: string;
  due_time: string | null;
  points: number;
  task_type: string;
  branch_id: number;
  no_longer_needed_at: string | null;
  removed_at: string | null;
  branches: { name: string; color: string };
  task_types: { color: string } | null;
  task_officer_assignments: BoardAssignment[];
};

export type PersonalMoveAction =
  | {
      kind: "self_assign";
      target: "todo";
      label: string;
    }
  | {
      kind: "unassign";
      target: "available";
      label: string;
    }
  | {
      kind: "start";
      target: "in_progress";
      label: string;
    }
  | {
      kind: "stop";
      target: "todo";
      label: string;
    }
  | {
      kind: "self_complete";
      target: "in_review" | "done";
      label: string;
    };

export type PersonalTransitionOptions = {
  isHistorical: boolean;
  isDeleted: boolean;
  isClosed: boolean;
  selfCompleteAutoApproves: boolean;
};

export type SharedTaskSummary = {
  column: SharedBoardColumn;
  total: number;
  approved: number;
  pendingReview: number;
  inProgress: number;
  todo: number;
  incomplete: number;
  isOverdue: boolean;
  isClosed: boolean;
  isDeleted: boolean;
  canSelfAssign: boolean;
  ownAssignment: BoardAssignment | null;
};

export const PERSONAL_BOARD_COLUMNS: readonly {
  id: PersonalBoardColumn;
  label: string;
  emptyLabel: string;
}[] = [
  {
    id: "available",
    label: "Available",
    emptyLabel: "No open tasks to take",
  },
  {
    id: "todo",
    label: "To do",
    emptyLabel: "Nothing waiting to start",
  },
  {
    id: "in_progress",
    label: "In progress",
    emptyLabel: "No tasks in progress",
  },
  {
    id: "in_review",
    label: "In review",
    emptyLabel: "Nothing awaiting review",
  },
  {
    id: "done",
    label: "Done",
    emptyLabel: "No completed tasks yet",
  },
] as const;

export const SHARED_BOARD_COLUMNS: readonly {
  id: SharedBoardColumn;
  label: string;
  emptyLabel: string;
}[] = [
  {
    id: "todo",
    label: "To do",
    emptyLabel: "No unstarted tasks",
  },
  {
    id: "in_progress",
    label: "In progress",
    emptyLabel: "No active work",
  },
  {
    id: "in_review",
    label: "In review",
    emptyLabel: "Nothing waiting only on approval",
  },
  {
    id: "done",
    label: "Done",
    emptyLabel: "No fully approved tasks",
  },
] as const;

export function activeAssignments(
  assignments: readonly BoardAssignment[],
): BoardAssignment[] {
  return assignments.filter((assignment) => assignment.removed_at == null);
}

export function derivePersonalTaskColumn(
  task: Pick<
    BoardTaskRecord,
    "removed_at" | "no_longer_needed_at" | "task_officer_assignments"
  >,
  officerId: number,
): PersonalBoardColumn | null {
  const own = activeAssignments(task.task_officer_assignments).find(
    (assignment) => assignment.officer_id === officerId,
  );
  if (!own) {
    if (task.removed_at != null || task.no_longer_needed_at != null)
      return null;
    return "available";
  }
  if (own.completion_approval_pending) return "in_review";
  if (own.completed_at != null) return "done";
  if (own.started_at != null) return "in_progress";
  return "todo";
}

export function deriveSharedTaskSummary(
  task: Pick<
    BoardTaskRecord,
    | "due_date"
    | "no_longer_needed_at"
    | "removed_at"
    | "task_officer_assignments"
  >,
  {
    today,
    actorId,
    isHistorical,
  }: {
    today: string;
    actorId: number;
    isHistorical: boolean;
  },
): SharedTaskSummary {
  const active = activeAssignments(task.task_officer_assignments);
  const total = active.length;
  let approved = 0;
  let pendingReview = 0;
  let inProgress = 0;
  let todo = 0;

  for (const assignment of active) {
    if (assignment.completion_approval_pending) pendingReview += 1;
    else if (assignment.completed_at != null) approved += 1;
    else if (assignment.started_at != null) inProgress += 1;
    else todo += 1;
  }

  const incomplete = total - approved;
  const isClosed = task.no_longer_needed_at != null;
  const isDeleted = task.removed_at != null;

  let column: SharedBoardColumn;
  if (total === 0) {
    column = "todo";
  } else if (approved === total) {
    column = "done";
  } else if (pendingReview > 0 && todo === 0 && inProgress === 0) {
    column = "in_review";
  } else if (approved > 0 || pendingReview > 0 || inProgress > 0) {
    column = "in_progress";
  } else {
    column = "todo";
  }

  const ownAssignment =
    active.find((assignment) => assignment.officer_id === actorId) ?? null;
  const isOverdue =
    !isClosed &&
    !isDeleted &&
    task.due_date < today &&
    !(total > 0 && approved === total);
  const canSelfAssign =
    !isHistorical && !isDeleted && !isClosed && ownAssignment === null;

  return {
    column,
    total,
    approved,
    pendingReview,
    inProgress,
    todo,
    incomplete,
    isOverdue,
    isClosed,
    isDeleted,
    canSelfAssign,
    ownAssignment,
  };
}

export function personalMoveActions(
  from: PersonalBoardColumn,
  options: PersonalTransitionOptions,
): PersonalMoveAction[] {
  if (options.isHistorical || options.isDeleted || options.isClosed) return [];

  if (from === "available") {
    return [
      {
        kind: "self_assign",
        target: "todo",
        label: "Assign to me",
      },
    ];
  }

  if (from === "todo") {
    return [
      {
        kind: "start",
        target: "in_progress",
        label: "Start",
      },
      {
        kind: "self_complete",
        target: options.selfCompleteAutoApproves ? "done" : "in_review",
        label: options.selfCompleteAutoApproves
          ? "Mark complete"
          : "Report complete",
      },
    ];
  }

  if (from === "in_progress") {
    return [
      {
        kind: "self_complete",
        target: options.selfCompleteAutoApproves ? "done" : "in_review",
        label: options.selfCompleteAutoApproves
          ? "Mark complete"
          : "Report complete",
      },
      {
        kind: "stop",
        target: "todo",
        label: "Move to To do",
      },
    ];
  }

  if (from === "in_review") {
    return [
      {
        kind: "start",
        target: "in_progress",
        label: "Back to In progress",
      },
      {
        kind: "stop",
        target: "todo",
        label: "Move to To do",
      },
    ];
  }

  if (from === "done" && options.selfCompleteAutoApproves) {
    return [
      {
        kind: "start",
        target: "in_progress",
        label: "Reopen",
      },
      {
        kind: "stop",
        target: "todo",
        label: "Move to To do",
      },
    ];
  }

  return [];
}

export function resolvePersonalDropAction(
  from: PersonalBoardColumn,
  to: PersonalBoardColumn,
  options: PersonalTransitionOptions,
): PersonalMoveAction | null {
  if (from === to) return null;
  if (options.isHistorical || options.isDeleted || options.isClosed)
    return null;

  if (from === "available" && to === "todo") {
    return { kind: "self_assign", target: "todo", label: "Assign to me" };
  }
  if (
    (from === "todo" || from === "in_progress") &&
    to === "available" &&
    options.selfCompleteAutoApproves
  ) {
    return { kind: "unassign", target: "available", label: "Unassign" };
  }
  if (from === "todo" && to === "in_progress") {
    return { kind: "start", target: "in_progress", label: "Start" };
  }
  if (from === "in_progress" && to === "todo") {
    return { kind: "stop", target: "todo", label: "Move to To do" };
  }
  if (from === "in_review") {
    if (to === "in_progress") {
      return {
        kind: "start",
        target: "in_progress",
        label: "Move back to In progress",
      };
    }
    if (to === "todo") {
      return { kind: "stop", target: "todo", label: "Move to To do" };
    }
  }
  if (from === "done" && options.selfCompleteAutoApproves) {
    if (to === "in_progress") {
      return {
        kind: "start",
        target: "in_progress",
        label: "Reopen in In progress",
      };
    }
    if (to === "todo") {
      return { kind: "stop", target: "todo", label: "Move to To do" };
    }
  }
  if (from === "todo" || from === "in_progress") {
    if (to === "in_review") {
      return {
        kind: "self_complete",
        target: options.selfCompleteAutoApproves ? "done" : "in_review",
        label: options.selfCompleteAutoApproves
          ? "Mark complete"
          : "Report complete",
      };
    }
    if (to === "done" && options.selfCompleteAutoApproves) {
      return {
        kind: "self_complete",
        target: "done",
        label: "Mark complete",
      };
    }
  }
  return null;
}

export function applyOptimisticPersonalMove(
  task: BoardTaskRecord,
  officerId: number,
  action: PersonalMoveAction,
  nowIso: string,
): BoardTaskRecord {
  const existingIndex = task.task_officer_assignments.findIndex(
    (assignment) => assignment.officer_id === officerId,
  );
  const nextAssignments = [...task.task_officer_assignments];

  if (action.kind === "self_assign") {
    const nextRow: BoardAssignment = {
      officer_id: officerId,
      started_at: null,
      completed_at: null,
      completion_approval_pending: false,
      removed_at: null,
    };
    if (existingIndex >= 0) nextAssignments[existingIndex] = nextRow;
    else nextAssignments.push(nextRow);
  } else if (existingIndex >= 0) {
    const current = nextAssignments[existingIndex];
    if (action.kind === "unassign") {
      nextAssignments[existingIndex] = {
        ...current,
        removed_at: nowIso,
      };
    } else if (action.kind === "start") {
      nextAssignments[existingIndex] = {
        ...current,
        started_at: current.started_at ?? nowIso,
        completed_at: null,
        completion_approval_pending: false,
      };
    } else if (action.kind === "stop") {
      nextAssignments[existingIndex] = {
        ...current,
        started_at: null,
        completed_at: null,
        completion_approval_pending: false,
      };
    } else if (action.kind === "self_complete") {
      nextAssignments[existingIndex] = {
        ...current,
        completed_at: nowIso,
        completion_approval_pending: action.target === "in_review",
      };
    }
  }

  return {
    ...task,
    task_officer_assignments: nextAssignments,
  };
}
