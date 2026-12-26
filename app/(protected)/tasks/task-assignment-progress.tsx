import { CapacityProgress } from "@/components/ui";
import {
  taskProgressCounts,
  type TaskAssignmentSummary,
} from "@/lib/task-status";

export default function TaskAssignmentProgress({
  assignments,
}: {
  assignments: readonly TaskAssignmentSummary[];
}) {
  const { completed, total } = taskProgressCounts(assignments);
  if (total === 0)
    return <span className="text-sm text-muted">No Officers assigned</span>;

  const officerLabel = total === 1 ? "Officer" : "Officers";

  return (
    <CapacityProgress
      value={completed}
      max={total}
      unit={`${officerLabel} completed`}
      label="Officer completion"
      fullLabel="All completed"
      fullBadgeClassName="task-assignment-all-complete"
    />
  );
}
