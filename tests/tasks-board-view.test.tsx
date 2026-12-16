import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams("layout=board"),
}));
vi.mock("@/app/(protected)/tasks/actions", () => ({
  selfAssignTask: vi.fn(),
  selfCompleteTaskAssignment: vi.fn(),
  setOwnTaskAssignmentProgress: vi.fn(),
  removeTaskAssignment: vi.fn(),
  approveTaskAssignmentCompletion: vi.fn(),
  rejectTaskAssignmentCompletion: vi.fn(),
  setTaskAssignmentCompletion: vi.fn(),
  approveAllPendingTaskCompletions: vi.fn(),
}));

import TasksBoardView from "@/app/(protected)/tasks/tasks-board-view";
import type { BoardTaskRecord } from "@/lib/task-board";

function sampleTask(overrides: Partial<BoardTaskRecord> = {}): BoardTaskRecord {
  return {
    id: 1,
    title: "Prepare slide deck",
    description: "Draft workshop slides",
    due_date: "2026-12-20",
    due_time: null,
    points: 1,
    task_type: "workshop",
    branch_id: 10,
    no_longer_needed_at: null,
    removed_at: null,
    branches: { name: "workshops", color: "#2563eb" },
    task_types: { color: "#16a34a" },
    task_officer_assignments: [],
    ...overrides,
  };
}

describe("TasksBoardView", () => {
  it("renders personal board columns with accessible non-drag actions and no self-approve", () => {
    const html = renderToStaticMarkup(
      <TasksBoardView
        mode="personal"
        actorId={7}
        canReviewAllBranches={false}
        actorBranchIds={[10]}
        isLead={false}
        isHistorical={false}
        today="2026-12-15"
        returnTo="/tasks?layout=board&scope=mine"
        officers={[{ id: 7, name: "Alex Officer", status: "active" }]}
        scopeNotice="My board shows your assignments across all branches, plus open club tasks you can take in Available."
        tasks={[
          sampleTask({ id: 1, title: "Open task" }),
          sampleTask({
            id: 2,
            title: "Queued task",
            task_officer_assignments: [
              {
                officer_id: 7,
                started_at: null,
                completed_at: null,
                completion_approval_pending: false,
                removed_at: null,
              },
            ],
          }),
          sampleTask({
            id: 3,
            title: "Active task",
            task_officer_assignments: [
              {
                officer_id: 7,
                started_at: "2026-12-14T10:00:00Z",
                completed_at: null,
                completion_approval_pending: false,
                removed_at: null,
              },
            ],
          }),
          sampleTask({
            id: 4,
            title: "Review task",
            task_officer_assignments: [
              {
                officer_id: 7,
                started_at: "2026-12-14T10:00:00Z",
                completed_at: "2026-12-15T10:00:00Z",
                completion_approval_pending: true,
                removed_at: null,
              },
            ],
          }),
          sampleTask({
            id: 5,
            title: "Finished task",
            task_officer_assignments: [
              {
                officer_id: 7,
                started_at: "2026-12-14T10:00:00Z",
                completed_at: "2026-12-15T10:00:00Z",
                completion_approval_pending: false,
                removed_at: null,
              },
            ],
          }),
        ]}
      />,
    );

    expect(html).toContain('data-board-column="available"');
    expect(html).toContain('data-board-column="todo"');
    expect(html).toContain('data-board-column="in_progress"');
    expect(html).toContain('data-board-column="in_review"');
    expect(html).toContain('data-board-column="done"');
    expect(html).toContain(">Assign to me</button>");
    expect(html).toContain(">Start</button>");
    expect(html).toContain(">Report complete</button>");
    expect(html).toContain(">Move to To do</button>");
    expect(html).toContain(">Back to In progress</button>");
    expect(html).toContain("Awaiting Lead/Admin approval");
    expect(html).toContain("Approved");
    expect(html).toContain('data-drag-handle="true"');
    expect(html).not.toContain(">Approve</button>");
    expect(html).not.toContain(">Reopen</button>");
  });

  it("renders shared club cards with progress fractions, pending review pill, and Assign to me even on Done tasks", () => {
    const html = renderToStaticMarkup(
      <TasksBoardView
        mode="shared"
        actorId={99}
        canReviewAllBranches={true}
        actorBranchIds={[10]}
        isLead={true}
        isHistorical={false}
        today="2026-12-15"
        returnTo="/tasks?layout=board"
        officers={[]}
        tasks={[
          sampleTask({
            id: 10,
            title: "Shared wishlist",
            points: 0.5,
            task_officer_assignments: [
              ...Array.from({ length: 10 }, (_, idx) => ({
                officer_id: idx + 1,
                started_at: null,
                completed_at: "2026-12-14T10:00:00Z",
                completion_approval_pending: false,
                removed_at: null,
              })),
              ...Array.from({ length: 2 }, (_, idx) => ({
                officer_id: idx + 11,
                started_at: "2026-12-14T10:00:00Z",
                completed_at: "2026-12-15T10:00:00Z",
                completion_approval_pending: true,
                removed_at: null,
              })),
              ...Array.from({ length: 12 }, (_, idx) => ({
                officer_id: idx + 13,
                started_at: null,
                completed_at: null,
                completion_approval_pending: false,
                removed_at: null,
              })),
            ],
          }),
          sampleTask({
            id: 11,
            title: "All approved open task",
            task_officer_assignments: [
              {
                officer_id: 1,
                started_at: null,
                completed_at: "2026-12-14T10:00:00Z",
                completion_approval_pending: false,
                removed_at: null,
              },
            ],
          }),
        ]}
      />,
    );

    expect(html).toContain("10/24 approved");
    expect(html).toContain("2 pending review");
    expect(html).toContain("Review (2)");
    expect(html).toContain("1/1 approved");
    expect(html).toContain(">Assign to me</button>");
    // Shared summary cards are never draggable across columns
    expect(html).not.toContain('data-draggable="true"');
    expect(html).not.toContain('data-drag-handle="true"');
  });

  it("renders read-only mode cleanly for historical periods", () => {
    const html = renderToStaticMarkup(
      <TasksBoardView
        mode="personal"
        actorId={7}
        canReviewAllBranches={false}
        actorBranchIds={[10]}
        isLead={false}
        isHistorical={true}
        today="2027-02-01"
        returnTo="/tasks?layout=board&scope=mine&period=1"
        officers={[]}
        tasks={[
          sampleTask({
            id: 2,
            title: "Historical task",
            task_officer_assignments: [
              {
                officer_id: 7,
                started_at: null,
                completed_at: null,
                completion_approval_pending: false,
                removed_at: null,
              },
            ],
          }),
        ]}
      />,
    );

    expect(html).toContain("historical academic period in read-only mode");
    expect(html).not.toContain(">Start</button>");
    expect(html).not.toContain(">Report complete</button>");
    expect(html).not.toContain('data-draggable="true"');
  });
});
