import { describe, expect, it } from "vitest";
import {
  applyOptimisticPersonalMove,
  derivePersonalTaskColumn,
  deriveSharedTaskSummary,
  personalMoveActions,
  resolvePersonalDropAction,
  type BoardAssignment,
  type BoardTaskRecord,
} from "@/lib/task-board";
import { taskListFiltersSchema } from "@/app/(protected)/tasks/filter-validation";
import { setTaskProgressInputSchema } from "@/app/(protected)/tasks/validation";

function makeTask(overrides: Partial<BoardTaskRecord> = {}): BoardTaskRecord {
  return {
    id: 101,
    title: "Wishlist item",
    description: "Collect wishlist ideas",
    due_date: "2026-12-20",
    due_time: null,
    points: 0.5,
    task_type: "general",
    branch_id: 2,
    no_longer_needed_at: null,
    removed_at: null,
    branches: { name: "workshops", color: "#2563eb" },
    task_types: { color: "#16a34a" },
    task_officer_assignments: [],
    ...overrides,
  };
}

function makeAssignment(
  officerId: number,
  overrides: Partial<BoardAssignment> = {},
): BoardAssignment {
  return {
    officer_id: officerId,
    started_at: null,
    completed_at: null,
    completion_approval_pending: false,
    removed_at: null,
    ...overrides,
  };
}

describe("personal board column derivation", () => {
  it("places unassigned open tasks in Available even when others joined", () => {
    const task = makeTask({
      task_officer_assignments: [
        makeAssignment(2, { started_at: "2026-12-10T10:00:00Z" }),
        makeAssignment(3, { completed_at: "2026-12-11T10:00:00Z" }),
      ],
    });
    expect(derivePersonalTaskColumn(task, 1)).toBe("available");
  });

  it("excludes closed or deleted unassigned tasks from Available", () => {
    expect(
      derivePersonalTaskColumn(
        makeTask({ no_longer_needed_at: "2026-12-10T10:00:00Z" }),
        1,
      ),
    ).toBeNull();
    expect(
      derivePersonalTaskColumn(
        makeTask({ removed_at: "2026-12-10T10:00:00Z" }),
        1,
      ),
    ).toBeNull();
  });

  it("derives todo, in_progress, in_review, and done from own active assignment", () => {
    expect(
      derivePersonalTaskColumn(
        makeTask({ task_officer_assignments: [makeAssignment(7)] }),
        7,
      ),
    ).toBe("todo");

    expect(
      derivePersonalTaskColumn(
        makeTask({
          task_officer_assignments: [
            makeAssignment(7, { started_at: "2026-12-10T12:00:00Z" }),
          ],
        }),
        7,
      ),
    ).toBe("in_progress");

    expect(
      derivePersonalTaskColumn(
        makeTask({
          task_officer_assignments: [
            makeAssignment(7, {
              completed_at: "2026-12-11T12:00:00Z",
              completion_approval_pending: true,
            }),
          ],
        }),
        7,
      ),
    ).toBe("in_review");

    expect(
      derivePersonalTaskColumn(
        makeTask({
          task_officer_assignments: [
            makeAssignment(7, {
              completed_at: "2026-12-11T12:00:00Z",
              completion_approval_pending: false,
            }),
          ],
        }),
        7,
      ),
    ).toBe("done");
  });

  it("ignores removed assignments for the same officer and treats open task as Available", () => {
    const task = makeTask({
      task_officer_assignments: [
        makeAssignment(7, { removed_at: "2026-12-09T10:00:00Z" }),
      ],
    });
    expect(derivePersonalTaskColumn(task, 7)).toBe("available");
  });
});

describe("shared club/branch summary and 24-person verification scenario", () => {
  it("handles the 24-person 0.5-point wishlist task with 10 approved and 14 incomplete", () => {
    const assignments: BoardAssignment[] = [
      ...Array.from({ length: 10 }, (_, idx) =>
        makeAssignment(idx + 1, {
          completed_at: "2026-12-12T10:00:00Z",
          completion_approval_pending: false,
        }),
      ),
      ...Array.from({ length: 14 }, (_, idx) => makeAssignment(idx + 11)),
    ];
    const task = makeTask({
      points: 0.5,
      task_officer_assignments: assignments,
    });

    // Club summary stays in In progress with 10/24 approved
    const summary = deriveSharedTaskSummary(task, {
      today: "2026-12-21",
      actorId: 1,
      isHistorical: false,
    });
    expect(summary.column).toBe("in_progress");
    expect(summary.total).toBe(24);
    expect(summary.approved).toBe(10);
    expect(summary.incomplete).toBe(14);
    expect(summary.inProgress).toBe(0);
    expect(summary.todo).toBe(14);
    expect(summary.pendingReview).toBe(0);
    expect(summary.isOverdue).toBe(true);
    expect(summary.canSelfAssign).toBe(false);

    // Approved participant sees Done even when 14 others have outstanding work
    expect(derivePersonalTaskColumn(task, 1)).toBe("done");
    // Unstarted participant stays in To do (never inferred as started or complete)
    expect(derivePersonalTaskColumn(task, 15)).toBe("todo");

    // Historical period preserves 10/24 and read-only state
    const historicalSummary = deriveSharedTaskSummary(task, {
      today: "2027-02-01",
      actorId: 99,
      isHistorical: true,
    });
    expect(historicalSummary.column).toBe("in_progress");
    expect(historicalSummary.approved).toBe(10);
    expect(historicalSummary.total).toBe(24);
    expect(historicalSummary.canSelfAssign).toBe(false);
  });

  it("places tasks with only approvals remaining in In review, and mixed pending work in In progress", () => {
    const onlyApprovalsRemain = makeTask({
      task_officer_assignments: [
        makeAssignment(1, { completed_at: "2026-12-10T10:00:00Z" }),
        makeAssignment(2, {
          completed_at: "2026-12-11T10:00:00Z",
          completion_approval_pending: true,
        }),
      ],
    });
    const reviewSummary = deriveSharedTaskSummary(onlyApprovalsRemain, {
      today: "2026-12-15",
      actorId: 99,
      isHistorical: false,
    });
    expect(reviewSummary.column).toBe("in_review");
    expect(reviewSummary.pendingReview).toBe(1);

    const mixedPending = makeTask({
      task_officer_assignments: [
        makeAssignment(1, { completed_at: "2026-12-10T10:00:00Z" }),
        makeAssignment(2, {
          completed_at: "2026-12-11T10:00:00Z",
          completion_approval_pending: true,
        }),
        makeAssignment(3),
      ],
    });
    const mixedSummary = deriveSharedTaskSummary(mixedPending, {
      today: "2026-12-15",
      actorId: 99,
      isHistorical: false,
    });
    expect(mixedSummary.column).toBe("in_progress");
    expect(mixedSummary.pendingReview).toBe(1);
    expect(mixedSummary.todo).toBe(1);
  });

  it("keeps Assign to me available on open Done tasks and returns the summary to In progress when a new officer joins", () => {
    const doneTask = makeTask({
      task_officer_assignments: [
        makeAssignment(1, { completed_at: "2026-12-10T10:00:00Z" }),
        makeAssignment(2, { completed_at: "2026-12-10T11:00:00Z" }),
      ],
    });
    const beforeJoin = deriveSharedTaskSummary(doneTask, {
      today: "2026-12-15",
      actorId: 3,
      isHistorical: false,
    });
    expect(beforeJoin.column).toBe("done");
    expect(beforeJoin.approved).toBe(2);
    expect(beforeJoin.total).toBe(2);
    expect(beforeJoin.canSelfAssign).toBe(true);

    const afterJoinTask = applyOptimisticPersonalMove(
      doneTask,
      3,
      { kind: "self_assign", target: "todo", label: "Assign to me" },
      "2026-12-15T12:00:00Z",
    );
    expect(derivePersonalTaskColumn(afterJoinTask, 3)).toBe("todo");
    expect(derivePersonalTaskColumn(afterJoinTask, 1)).toBe("done");

    const afterJoin = deriveSharedTaskSummary(afterJoinTask, {
      today: "2026-12-15",
      actorId: 3,
      isHistorical: false,
    });
    expect(afterJoin.column).toBe("in_progress");
    expect(afterJoin.approved).toBe(2);
    expect(afterJoin.total).toBe(3);
    expect(afterJoin.canSelfAssign).toBe(false);
  });
});

describe("personal board transitions and permission guards", () => {
  const officerOpts = {
    isHistorical: false,
    isDeleted: false,
    isClosed: false,
    selfCompleteAutoApproves: false,
  };
  const leadOpts = {
    ...officerOpts,
    selfCompleteAutoApproves: true,
  };

  it("prevents ordinary officers from self-approving to Done or undoing approved Done tasks", () => {
    expect(resolvePersonalDropAction("todo", "done", officerOpts)).toBeNull();
    expect(
      resolvePersonalDropAction("in_progress", "done", officerOpts),
    ).toBeNull();
    expect(
      resolvePersonalDropAction("in_review", "done", officerOpts),
    ).toBeNull();
    expect(
      resolvePersonalDropAction("done", "in_progress", officerOpts),
    ).toBeNull();
    expect(resolvePersonalDropAction("done", "todo", officerOpts)).toBeNull();
    expect(personalMoveActions("done", officerOpts)).toEqual([]);
  });

  it("allows moving tasks backwards from In progress, In review, and (for leads/admins) Done and Available", () => {
    expect(
      resolvePersonalDropAction("in_progress", "todo", officerOpts),
    ).toEqual({
      kind: "stop",
      target: "todo",
      label: "Move to To do",
    });

    // Ordinary officers can withdraw their own pending completion from In review
    expect(
      resolvePersonalDropAction("in_review", "in_progress", officerOpts),
    ).toEqual({
      kind: "start",
      target: "in_progress",
      label: "Move back to In progress",
    });
    expect(resolvePersonalDropAction("in_review", "todo", officerOpts)).toEqual(
      {
        kind: "stop",
        target: "todo",
        label: "Move to To do",
      },
    );
    expect(personalMoveActions("in_review", officerOpts)).toEqual([
      { kind: "start", target: "in_progress", label: "Back to In progress" },
      { kind: "stop", target: "todo", label: "Move to To do" },
    ]);

    // Leads/Admins can reopen their own approved Done task and unassign back to Available
    expect(resolvePersonalDropAction("done", "in_progress", leadOpts)).toEqual({
      kind: "start",
      target: "in_progress",
      label: "Reopen in In progress",
    });
    expect(resolvePersonalDropAction("done", "todo", leadOpts)).toEqual({
      kind: "stop",
      target: "todo",
      label: "Move to To do",
    });
    expect(resolvePersonalDropAction("todo", "available", leadOpts)).toEqual({
      kind: "unassign",
      target: "available",
      label: "Unassign",
    });
    expect(
      resolvePersonalDropAction("in_progress", "available", leadOpts),
    ).toEqual({
      kind: "unassign",
      target: "available",
      label: "Unassign",
    });
    expect(
      resolvePersonalDropAction("todo", "available", officerOpts),
    ).toBeNull();

    // Optimistic updates clear completion fields when moving back and mark removed_at on unassign
    const doneTask = makeTask({
      task_officer_assignments: [
        makeAssignment(7, {
          started_at: "2026-12-10T10:00:00Z",
          completed_at: "2026-12-11T10:00:00Z",
          completion_approval_pending: false,
        }),
      ],
    });
    const reopened = applyOptimisticPersonalMove(
      doneTask,
      7,
      { kind: "start", target: "in_progress", label: "Reopen" },
      "2026-12-12T10:00:00Z",
    );
    expect(derivePersonalTaskColumn(reopened, 7)).toBe("in_progress");

    const unassigned = applyOptimisticPersonalMove(
      reopened,
      7,
      { kind: "unassign", target: "available", label: "Unassign" },
      "2026-12-12T11:00:00Z",
    );
    expect(derivePersonalTaskColumn(unassigned, 7)).toBe("available");
  });

  it("allows short tasks to skip In progress and go straight to In review", () => {
    const action = resolvePersonalDropAction("todo", "in_review", officerOpts);
    expect(action).toEqual({
      kind: "self_complete",
      target: "in_review",
      label: "Report complete",
    });
  });

  it("preserves immediate acceptance for leads in scope and admins", () => {
    const viaReview = resolvePersonalDropAction(
      "in_progress",
      "in_review",
      leadOpts,
    );
    const viaDone = resolvePersonalDropAction("in_progress", "done", leadOpts);
    expect(viaReview?.target).toBe("done");
    expect(viaDone?.target).toBe("done");
  });

  it("blocks all transitions in historical, deleted, or closed states", () => {
    expect(
      personalMoveActions("todo", { ...officerOpts, isHistorical: true }),
    ).toEqual([]);
    expect(
      personalMoveActions("todo", { ...officerOpts, isClosed: true }),
    ).toEqual([]);
    expect(
      personalMoveActions("available", { ...officerOpts, isDeleted: true }),
    ).toEqual([]);
  });
});

describe("board filter and progress validation schemas", () => {
  it("parses layout=board and defaults invalid or missing layout to list", () => {
    expect(taskListFiltersSchema.parse({ layout: "board" }).layout).toBe(
      "board",
    );
    expect(taskListFiltersSchema.parse({}).layout).toBe("list");
    expect(taskListFiltersSchema.parse({ layout: "other" }).layout).toBe(
      "list",
    );
  });

  it("validates setTaskProgressInputSchema", () => {
    expect(
      setTaskProgressInputSchema.parse({ task_id: "42", started: "true" }),
    ).toEqual({ task_id: 42, started: true });
    expect(
      setTaskProgressInputSchema.parse({ task_id: "42", started: "false" }),
    ).toEqual({ task_id: 42, started: false });
    expect(
      setTaskProgressInputSchema.safeParse({ task_id: "42", started: "yes" })
        .success,
    ).toBe(false);
  });
});
