import {
  getAuthorizationContext,
  canSeeAllBranches,
  isLead,
} from "@/lib/authorization";
import { createClient } from "@/lib/supabase/server";
import {
  ActionLink,
  Badge,
  BranchBadges,
  CatalogValueBadge,
  ListFilterBar,
  PageHeader,
  StatusBadge,
  SuccessNotice,
  TableFrame,
  type ActiveFilterChip,
} from "@/components/ui";
import { ExportCsvButton } from "@/components/export-csv-button";
import { CappyEmptyState } from "@/components/cappy-mascot";
import { CappyPeek } from "@/components/cappy-peek";
import {
  formatLabel,
  formatRelativeDayCue,
  formatTaskDeadline,
} from "@/lib/presentation";
import { formatPoints, formatPointsAria } from "@/lib/participation";
import { currentDenverWeek } from "@/lib/current-denver-week";
import { organizeTaskList } from "@/lib/task-list";
import {
  buildTaskListQuery,
  taskListDateFilters,
  type TaskListSort,
} from "@/lib/task-list-query";
import { taskListFiltersSchema } from "./filter-validation";
import { SearchableSelect } from "@/components/searchable-select";
import { taskStatus } from "@/lib/task-status";
import TaskSelfAssignForm, { TaskSelfCompletionForm } from "./task-action-form";
import TaskAssignmentProgress from "./task-assignment-progress";
import TasksBoardView from "./tasks-board-view";
import { listReturnUrl, withReturnTo } from "@/lib/return-context";
import {
  getAcademicPeriodData,
  resolveAcademicPeriod,
} from "@/lib/academic-periods";
import Link from "next/link";
import type { Tables } from "@/lib/database.types";
import type { Route } from "next";

type TaskListRow = Tables<"tasks"> & {
  branches: Pick<Tables<"branches">, "name" | "color">;
  task_types: Pick<Tables<"task_types">, "color">;
  task_officer_assignments: Pick<
    Tables<"task_officer_assignments">,
    | "officer_id"
    | "started_at"
    | "completed_at"
    | "completion_approval_pending"
    | "removed_at"
  >[];
};

type TaskListSearchParams = Record<string, string | string[] | undefined>;

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<TaskListSearchParams>;
}) {
  const actor = await getAuthorizationContext();
  const params = await searchParams;
  const periodData = await getAcademicPeriodData();
  const periodSelection = resolveAcademicPeriod(params.period, periodData);
  const selectedPeriod = periodSelection.period;
  const filters = taskListFiltersSchema.parse(params);
  const {
    q: search,
    status,
    branch: branchId,
    assignee: assigneeId,
    scope,
    layout,
    sort,
  } = filters;
  const isBoardLayout = layout === "board";
  const hasOwnBranches = actor.branchIds.length > 0;
  const rawScopeParam = Array.isArray(params.scope)
    ? params.scope[0]
    : params.scope;
  const hasExplicitScope =
    rawScopeParam === "all" ||
    rawScopeParam === "mine" ||
    rawScopeParam === "branch";
  const mayBrowseDeleted =
    canSeeAllBranches(actor) || (isLead(actor) && actor.branchIds.length > 0);
  const view =
    filters.view === "deleted" && !mayBrowseDeleted
      ? "current"
      : (filters.view ?? "current");
  const defaultBoardScope =
    isBoardLayout &&
    !hasExplicitScope &&
    view !== "deleted" &&
    status !== "overdue" &&
    status !== "needs_approval"
      ? "mine"
      : scope;
  const effectiveScope =
    defaultBoardScope === "branch" && !hasOwnBranches
      ? "all"
      : defaultBoardScope;
  const isPersonalBoard =
    isBoardLayout &&
    effectiveScope === "mine" &&
    view !== "deleted" &&
    status !== "needs_approval";
  const { today, sunday } = currentDenverWeek(new Date());
  const returnTo = listReturnUrl("/tasks", {
    q: search,
    view: view === "current" ? undefined : view,
    status,
    branch: branchId?.toString(),
    assignee: assigneeId?.toString(),
    scope: isBoardLayout
      ? effectiveScope
      : effectiveScope !== "all"
        ? effectiveScope
        : undefined,
    layout: isBoardLayout ? "board" : undefined,
    sort: sort === "newest" ? sort : undefined,
    period: params.period,
  });
  const supabase = await createClient();
  const dateRange =
    selectedPeriod && view !== "deleted"
      ? { from: selectedPeriod.starts_on, through: selectedPeriod.ends_on }
      : undefined;
  const dateFilters = taskListDateFilters({
    view,
    today,
    dateRange,
  });
  const buildPrimaryTasksQuery = (includeStartedAt: boolean) =>
    buildTaskListQuery(supabase, {
      view,
      sort: sort as TaskListSort,
      today,
      search,
      status,
      branchId,
      assigneeId,
      assignedToOfficerId: effectiveScope === "mine" ? actor.id : undefined,
      branchScope:
        (view === "deleted" && isLead(actor) && !canSeeAllBranches(actor)) ||
        effectiveScope === "branch"
          ? actor.branchIds
          : undefined,
      dateRange,
      includeStartedAt,
    });

  const shouldLoadAvailableForPersonalBoard =
    isPersonalBoard &&
    !periodSelection.isHistorical &&
    view !== "past" &&
    status !== "complete" &&
    status !== "overdue";
  const buildAvailableBoardQuery = (includeStartedAt: boolean) =>
    shouldLoadAvailableForPersonalBoard
      ? buildTaskListQuery(supabase, {
          view: view === "all" ? "all" : "current",
          sort: sort as TaskListSort,
          today,
          search,
          branchId,
          dateRange,
          includeStartedAt,
        })
      : Promise.resolve({ data: [], error: null });

  const tasksQuery = buildPrimaryTasksQuery(true);
  const availableBoardQuery = buildAvailableBoardQuery(true);

  let taskCountQuery = supabase
    .from("tasks")
    .select(
      effectiveScope === "mine" && !isPersonalBoard
        ? "id,assigned_to_me:task_officer_assignments!inner(officer_id,removed_at)"
        : "id",
      { count: "exact", head: true },
    );
  if (effectiveScope === "mine" && !isPersonalBoard)
    taskCountQuery = taskCountQuery
      .eq("assigned_to_me.officer_id", actor.id)
      .is("assigned_to_me.removed_at", null);
  if (view === "deleted")
    taskCountQuery = taskCountQuery.not("removed_at", "is", null);
  else {
    taskCountQuery = taskCountQuery.is("removed_at", null);
    if ("from" in dateFilters && dateFilters.from)
      taskCountQuery = taskCountQuery.gte("due_date", dateFilters.from);
    if ("through" in dateFilters && dateFilters.through)
      taskCountQuery = taskCountQuery.lte("due_date", dateFilters.through);
    if ("before" in dateFilters && dateFilters.before)
      taskCountQuery = taskCountQuery.lt("due_date", dateFilters.before);
  }
  if (view === "deleted" && isLead(actor) && !canSeeAllBranches(actor))
    taskCountQuery = taskCountQuery.in("branch_id", actor.branchIds);

  const mayReviewApprovals = mayBrowseDeleted;
  const periodDateRange = selectedPeriod
    ? { from: selectedPeriod.starts_on, through: selectedPeriod.ends_on }
    : undefined;
  const overdueCountQuery =
    view === "deleted"
      ? Promise.resolve({ count: 0, error: null })
      : buildTaskListQuery(supabase, {
          view: "current",
          sort: "urgency",
          today,
          status: "overdue",
          dateRange: periodDateRange,
          includeStartedAt: false,
        }).limit(1);
  const needsApprovalCountQuery =
    mayReviewApprovals && view !== "deleted"
      ? buildTaskListQuery(supabase, {
          view: "current",
          sort: "urgency",
          today,
          status: "needs_approval",
          branchScope: !canSeeAllBranches(actor) ? actor.branchIds : undefined,
          dateRange: periodDateRange,
          includeStartedAt: false,
        }).limit(1)
      : Promise.resolve({ count: 0, error: null });

  const [
    initialTasksResult,
    initialAvailableBoardResult,
    taskCountResult,
    overdueCountResult,
    needsApprovalCountResult,
    branchesResult,
    officersResult,
  ] = await Promise.all([
    tasksQuery,
    availableBoardQuery,
    taskCountQuery,
    overdueCountQuery,
    needsApprovalCountQuery,
    supabase.from("branches").select("id,name,color").order("name"),
    supabase.from("officers").select("id,name,status").order("name"),
  ]);

  const isMissingStartedAt = (
    error: { code?: string; message?: string } | null,
  ) =>
    Boolean(
      error &&
      (error.code === "42703" ||
        error.message?.toLowerCase().includes("started_at")),
    );

  let tasksResult = initialTasksResult;
  let availableBoardResult = initialAvailableBoardResult;
  if (
    isMissingStartedAt(tasksResult.error) ||
    isMissingStartedAt(availableBoardResult.error)
  ) {
    const [fallbackTasks, fallbackAvailable] = await Promise.all([
      isMissingStartedAt(tasksResult.error)
        ? buildPrimaryTasksQuery(false)
        : Promise.resolve(tasksResult),
      isMissingStartedAt(availableBoardResult.error)
        ? buildAvailableBoardQuery(false)
        : Promise.resolve(availableBoardResult),
    ]);
    tasksResult = fallbackTasks;
    availableBoardResult = fallbackAvailable;
  }

  if (
    tasksResult.error ||
    availableBoardResult.error ||
    taskCountResult.error ||
    branchesResult.error ||
    officersResult.error
  )
    throw new Error("Failed to load tasks");
  const overdueQuickCount = overdueCountResult.error
    ? 0
    : (overdueCountResult.count ?? 0);
  const needsApprovalQuickCount = needsApprovalCountResult.error
    ? 0
    : (needsApprovalCountResult.count ?? 0);

  const normalizeTaskRows = (rows: unknown[]): TaskListRow[] =>
    (rows as TaskListRow[]).map((task) => ({
      ...task,
      task_officer_assignments: task.task_officer_assignments.map(
        (assignment) => ({
          ...assignment,
          started_at: assignment.started_at ?? null,
        }),
      ),
    }));

  const totalCount = tasksResult.count ?? 0;
  const tasks = normalizeTaskRows(tasksResult.data ?? []);
  const availableBoardTasks = normalizeTaskRows(
    availableBoardResult.data ?? [],
  );
  const boardTasks = (() => {
    if (!isPersonalBoard) return tasks;
    const seen = new Set<number>(tasks.map((task) => task.id));
    const merged = [...tasks];
    for (const candidate of availableBoardTasks) {
      if (seen.has(candidate.id)) continue;
      if (candidate.removed_at != null || candidate.no_longer_needed_at != null)
        continue;
      const alreadyMine = candidate.task_officer_assignments.some(
        (assignment) =>
          assignment.officer_id === actor.id && assignment.removed_at == null,
      );
      if (alreadyMine) continue;
      seen.add(candidate.id);
      merged.push(candidate);
    }
    return merged;
  })();
  const visibleTaskCount = isBoardLayout ? boardTasks.length : tasks.length;
  const deletedTasks = view === "deleted" ? tasks : [];
  const organizedTasks = organizeTaskList(tasks, view, today, sunday, sort);
  const isNonDefaultScope = isBoardLayout
    ? effectiveScope !== "mine"
    : effectiveScope !== "all";
  const filteredToNothing =
    visibleTaskCount === 0 &&
    (taskCountResult.count ?? 0) > 0 &&
    Boolean(
      search ||
      status ||
      branchId !== undefined ||
      assigneeId !== undefined ||
      isNonDefaultScope,
    );
  const hasFilters = Boolean(
    search ||
    status ||
    branchId !== undefined ||
    assigneeId !== undefined ||
    isNonDefaultScope ||
    sort !== "urgency" ||
    view !== "current",
  );

  const filtersInUrl = new URLSearchParams();
  if (params.period !== undefined)
    filtersInUrl.set("period", String(params.period));
  if (search) filtersInUrl.set("q", search);
  if (view !== "current") filtersInUrl.set("view", view);
  if (status) filtersInUrl.set("status", status);
  if (branchId !== undefined) filtersInUrl.set("branch", String(branchId));
  if (assigneeId !== undefined)
    filtersInUrl.set("assignee", String(assigneeId));
  if (isBoardLayout) {
    filtersInUrl.set("layout", "board");
    filtersInUrl.set("scope", effectiveScope);
  } else if (effectiveScope !== "all") {
    filtersInUrl.set("scope", effectiveScope);
  }
  if (sort === "newest") filtersInUrl.set("sort", "newest");

  const exportParams = new URLSearchParams(filtersInUrl);
  exportParams.delete("layout");
  if (exportParams.get("scope") === "all") exportParams.delete("scope");

  const clearFiltersQuery = new URLSearchParams();
  if (params.period !== undefined)
    clearFiltersQuery.set("period", String(params.period));
  if (isBoardLayout) {
    clearFiltersQuery.set("layout", "board");
    if (effectiveScope !== "mine")
      clearFiltersQuery.set("scope", effectiveScope);
  }
  const clearFiltersHref = clearFiltersQuery.size
    ? (`/tasks?${clearFiltersQuery.toString()}` as Route)
    : "/tasks";

  const layoutHref = (nextLayout: "list" | "board") => {
    const query = new URLSearchParams(filtersInUrl);
    if (nextLayout === "board") {
      query.set("layout", "board");
      if (!hasExplicitScope && query.get("scope") === null)
        query.set("scope", "mine");
    } else {
      query.delete("layout");
      if (query.get("scope") === "all") query.delete("scope");
    }
    const serialized = query.toString();
    return (serialized ? `/tasks?${serialized}` : "/tasks") as Route;
  };

  const quickViewHref = (
    nextScope: "all" | "mine" | "branch",
    nextStatus?: "overdue" | "needs_approval",
  ) => {
    const query = new URLSearchParams(filtersInUrl);
    if (isBoardLayout) {
      query.set("scope", nextScope);
    } else if (nextScope !== "all") {
      query.set("scope", nextScope);
    } else {
      query.delete("scope");
    }
    if (nextStatus) {
      query.set("status", nextStatus);
      query.delete("view");
    } else if (status === "overdue" || status === "needs_approval") {
      query.delete("status");
    }
    const serialized = query.toString();
    return (serialized ? `/tasks?${serialized}` : "/tasks") as Route;
  };

  const boardScopeNotice = (() => {
    if (!isBoardLayout) return null;
    if (
      isPersonalBoard &&
      assigneeId !== undefined &&
      assigneeId !== actor.id
    ) {
      return "The Assignee filter applies to your assigned columns while Available stays open so you can still take work.";
    }
    if (status === "needs_approval") {
      return "Showing tasks with pending completion reports across all workflow columns. Open Review on any card to approve or reject per person.";
    }
    return null;
  })();

  const renderGroup = (
    sectionTitle: string,
    title: string,
    groupTasks: typeof tasks,
    allowSelfAssign: boolean,
    allowSelfCompletion: boolean,
  ) =>
    groupTasks.length > 0 ? (
      <TableFrame compact label={`Tasks table: ${sectionTitle}: ${title}`}>
        <table>
          <thead>
            <tr>
              <th scope="col">Task</th>
              <th scope="col">Due</th>
              <th scope="col">Type</th>
              <th scope="col">Branch</th>
              <th scope="col">Points</th>
              <th scope="col">Officers</th>
              <th scope="col">Status</th>
              {(allowSelfAssign || allowSelfCompletion) && (
                <th scope="col">Action</th>
              )}
            </tr>
          </thead>
          <tbody>
            {groupTasks.map((task) => {
              const assignments = task.task_officer_assignments;
              const ownAssignment = assignments.find(
                (assignment) =>
                  assignment.officer_id === actor.id &&
                  assignment.removed_at == null,
              );
              const pendingApprovalCount = assignments.filter(
                (assignment) =>
                  assignment.removed_at == null &&
                  assignment.completion_approval_pending,
              ).length;
              const taskState = taskStatus(assignments);
              const overdue =
                !task.no_longer_needed_at &&
                task.due_date < today &&
                taskState !== "Complete";
              return (
                <tr key={task.id} id={`task-${task.id}`}>
                  <td className="min-w-0">
                    <Link
                      href={withReturnTo(`/tasks/${task.id}`, returnTo)}
                      className="block break-words"
                    >
                      {task.title}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap">
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      {overdue && <Badge tone="amber">Overdue</Badge>}
                      <span>
                        {formatTaskDeadline(task.due_date, task.due_time)}
                      </span>
                      {!overdue &&
                        (() => {
                          const cue = formatRelativeDayCue(task.due_date);
                          return cue ? (
                            <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium text-muted">
                              {cue}
                            </span>
                          ) : null;
                        })()}
                    </span>
                  </td>
                  <td>
                    <CatalogValueBadge color={task.task_types?.color}>
                      {formatLabel(task.task_type)}
                    </CatalogValueBadge>
                  </td>
                  <td>
                    <BranchBadges branches={[task.branches]} />
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    {typeof task.points === "number" &&
                    Number.isFinite(task.points) &&
                    task.points > 0 ? (
                      <span
                        aria-label={`${formatPointsAria(task.points)} on completion`}
                        className="font-medium text-success"
                      >
                        {formatPoints(task.points)}
                      </span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td>
                    <TaskAssignmentProgress assignments={assignments} />
                  </td>
                  <td>
                    <span className="flex flex-wrap items-center gap-1.5">
                      {task.no_longer_needed_at && (
                        <StatusBadge status="No longer needed" />
                      )}
                      {pendingApprovalCount > 0 && (
                        <Badge tone="amber">
                          {pendingApprovalCount} pending approval
                        </Badge>
                      )}
                      <StatusBadge status={taskState} />
                    </span>
                  </td>
                  {(allowSelfAssign || allowSelfCompletion) && (
                    <td className="min-w-0">
                      {allowSelfCompletion && ownAssignment ? (
                        <TaskSelfCompletionForm
                          taskId={task.id}
                          pendingApproval={
                            ownAssignment.completion_approval_pending ?? false
                          }
                          completed={Boolean(ownAssignment.completed_at)}
                        />
                      ) : allowSelfAssign && !task.no_longer_needed_at ? (
                        <TaskSelfAssignForm taskId={task.id} />
                      ) : (
                        <span className="text-sm text-muted">—</span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableFrame>
    ) : null;

  return (
    <div data-page-width="wide" data-nav-page="tasks" className="space-y-5">
      <PageHeader
        title="Tasks"
        description="Task assignments, due dates, and completion."
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div
              role="group"
              aria-label="Task layout"
              className="inline-flex rounded-md border border-border bg-surface-muted/60 p-0.5"
            >
              <Link
                href={layoutHref("list")}
                aria-current={!isBoardLayout ? "page" : undefined}
                className={`rounded px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                  !isBoardLayout
                    ? "bg-surface text-foreground shadow-xs"
                    : "text-secondary hover:text-foreground"
                }`}
              >
                List
              </Link>
              <Link
                href={layoutHref("board")}
                aria-current={isBoardLayout ? "page" : undefined}
                className={`rounded px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                  isBoardLayout
                    ? "bg-surface text-foreground shadow-xs"
                    : "text-secondary hover:text-foreground"
                }`}
              >
                Board
              </Link>
            </div>
            <ExportCsvButton
              href={
                exportParams.size
                  ? `/api/exports/tasks?${exportParams.toString()}`
                  : "/api/exports/tasks"
              }
              emptyMessage="No matching tasks to export."
            />
            {!periodSelection.isHistorical &&
              (canSeeAllBranches(actor) ||
                (isLead(actor) && actor.branchIds.length > 0)) && (
                <ActionLink
                  href={
                    `/tasks/new${params.period ? `?period=${params.period}` : ""}` as Route
                  }
                >
                  + New task
                </ActionLink>
              )}
          </div>
        }
      />
      <SuccessNotice status={params.feedback} />
      <nav
        aria-label="Task quick views"
        className="relative flex flex-wrap gap-5 border-b border-border pt-1"
      >
        <CappyPeek
          scene="checklist"
          height={34}
          className="absolute -bottom-px right-2 hidden xl:block"
        />
        {(isBoardLayout
          ? [
              { scope: "mine" as const, label: "My board" },
              { scope: "all" as const, label: "All club" },
              ...(hasOwnBranches
                ? [
                    {
                      scope: "branch" as const,
                      label:
                        actor.branchIds.length === 1
                          ? "My branch"
                          : "My branches",
                    },
                  ]
                : []),
            ]
          : [
              { scope: "all" as const, label: "All tasks" },
              { scope: "mine" as const, label: "Assigned to me" },
              ...(hasOwnBranches
                ? [
                    {
                      scope: "branch" as const,
                      label:
                        actor.branchIds.length === 1
                          ? "My branch"
                          : "My branches",
                    },
                  ]
                : []),
            ]
        ).map(({ scope: itemScope, label }) => {
          const isActive =
            effectiveScope === itemScope &&
            status !== "overdue" &&
            status !== "needs_approval";
          return (
            <Link
              key={itemScope}
              href={quickViewHref(itemScope)}
              aria-current={isActive ? "page" : undefined}
              className={`min-h-10 border-b-2 px-1 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${isActive ? "border-brand text-brand" : "border-transparent text-secondary hover:text-foreground"}`}
            >
              {label}
            </Link>
          );
        })}
        <Link
          href={quickViewHref("all", "overdue")}
          aria-current={status === "overdue" ? "page" : undefined}
          className={`min-h-10 border-b-2 px-1 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${status === "overdue" ? "border-brand text-brand" : "border-transparent text-secondary hover:text-foreground"}`}
        >
          Overdue{overdueQuickCount > 0 ? ` (${overdueQuickCount})` : ""}
        </Link>
        {mayReviewApprovals && (
          <Link
            href={quickViewHref(
              canSeeAllBranches(actor) ? "all" : "branch",
              "needs_approval",
            )}
            aria-current={status === "needs_approval" ? "page" : undefined}
            className={`min-h-10 border-b-2 px-1 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${status === "needs_approval" ? "border-brand text-brand" : "border-transparent text-secondary hover:text-foreground"}`}
          >
            Needs approval
            {needsApprovalQuickCount > 0 ? ` (${needsApprovalQuickCount})` : ""}
          </Link>
        )}
      </nav>
      <ListFilterBar
        key={JSON.stringify(filters)}
        action="/tasks"
        label="Task filters"
        active={hasFilters}
        clearHref={clearFiltersHref}
        activeFilters={(() => {
          const chips: ActiveFilterChip[] = [];
          const without = (key: string): Route => {
            const next = new URLSearchParams(filtersInUrl);
            next.delete(key);
            const qs = next.toString();
            return (qs ? `/tasks?${qs}` : "/tasks") as Route;
          };
          if (search)
            chips.push({
              label: `Search: "${search}"`,
              removeHref: without("q"),
            });
          if (view !== "current")
            chips.push({
              label: `Timeframe: ${formatLabel(view)}`,
              removeHref: without("view"),
            });
          if (sort === "newest")
            chips.push({ label: "Sort: Newest", removeHref: without("sort") });
          if (status)
            chips.push({
              label: `Status: ${formatLabel(status)}`,
              removeHref: without("status"),
            });
          if (branchId !== undefined) {
            const name =
              branchesResult.data.find((b) => b.id === branchId)?.name ??
              String(branchId);
            chips.push({
              label: `Branch: ${formatLabel(name)}`,
              removeHref: without("branch"),
            });
          }
          if (assigneeId !== undefined) {
            const name =
              officersResult.data.find((o) => o.id === assigneeId)?.name ??
              `Officer #${assigneeId}`;
            chips.push({
              label: `Assignee: ${name}`,
              removeHref: without("assignee"),
            });
          }
          return chips;
        })()}
      >
        {params.period !== undefined && (
          <input type="hidden" name="period" value={String(params.period)} />
        )}
        {(isBoardLayout
          ? effectiveScope !== "mine"
          : effectiveScope !== "all") && (
          <input type="hidden" name="scope" value={effectiveScope} />
        )}
        {isBoardLayout && <input type="hidden" name="layout" value="board" />}
        <label className="min-w-56 flex-1">
          Search tasks
          <input
            type="search"
            name="q"
            defaultValue={search}
            maxLength={100}
            placeholder="Title or description"
          />
        </label>
        <label className="min-w-40">
          Timeframe
          <select name="view" defaultValue={view}>
            <option value="current">Current</option>
            <option value="past">Past</option>
            <option value="all">All</option>
            {mayBrowseDeleted && <option value="deleted">Deleted</option>}
          </select>
        </label>
        <label className="min-w-40">
          Sort by
          <select name="sort" defaultValue={sort}>
            <option value="urgency">Most urgent</option>
            <option value="newest">Newest</option>
          </select>
        </label>
        <label className="min-w-44">
          Status
          <select name="status" defaultValue={status ?? ""}>
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In progress</option>
            <option value="overdue">Overdue</option>
            <option value="needs_approval">Needs approval</option>
            <option value="complete">Complete</option>
          </select>
        </label>
        <label className="min-w-40">
          Branch
          <select name="branch" defaultValue={branchId ?? ""}>
            <option value="">All branches</option>
            {branchesResult.data.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {formatLabel(branch.name)}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-44 flex-1">
          <SearchableSelect
            name="assignee"
            label="Assignee"
            placeholder="All officers"
            initialValue={assigneeId?.toString() ?? ""}
            options={[
              { id: "", label: "All officers" },
              ...officersResult.data.map((officer) => ({
                id: String(officer.id),
                label: `${officer.name}${officer.status === "inactive" ? " (inactive)" : ""}`,
              })),
              ...(assigneeId !== undefined &&
              !officersResult.data.some((officer) => officer.id === assigneeId)
                ? [
                    {
                      id: String(assigneeId),
                      label: `Officer #${assigneeId} (name unavailable)`,
                    },
                  ]
                : []),
            ]}
          />
        </div>
      </ListFilterBar>

      {view !== "deleted" && visibleTaskCount > 0 && (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-medium text-muted">
            {visibleTaskCount} task{visibleTaskCount === 1 ? "" : "s"}
          </p>
          {isPersonalBoard && !periodSelection.isHistorical && (
            <p className="text-xs text-muted">
              Drag cards across columns or use card actions to update progress.
            </p>
          )}
        </div>
      )}
      {!isPersonalBoard && totalCount > tasks.length && (
        <p role="status" className="text-xs text-muted">
          Showing first {tasks.length} of {totalCount} matching tasks. Narrow
          your filters to see more.
        </p>
      )}
      {view === "deleted" ? (
        deletedTasks.length ? (
          renderGroup(
            "Deleted tasks",
            "Deleted tasks",
            deletedTasks,
            false,
            false,
          )
        ) : (
          <CappyEmptyState scene="detective" title="No deleted Tasks." />
        )
      ) : filteredToNothing ? (
        <CappyEmptyState
          scene="detective"
          title="No tasks match these filters."
          description="Try clearing or broadening one of your filters."
        />
      ) : visibleTaskCount === 0 ? (
        <CappyEmptyState
          scene="zen"
          title={
            selectedPeriod
              ? `No Tasks in ${selectedPeriod.name} for this view.`
              : view === "past"
                ? "No past tasks."
                : view === "all"
                  ? "No tasks in this view."
                  : "No current tasks."
          }
        />
      ) : isBoardLayout ? (
        <TasksBoardView
          mode={isPersonalBoard ? "personal" : "shared"}
          tasks={boardTasks}
          actorId={actor.id}
          canReviewAllBranches={canSeeAllBranches(actor)}
          actorBranchIds={actor.branchIds}
          isLead={isLead(actor)}
          isHistorical={periodSelection.isHistorical}
          today={today}
          returnTo={returnTo}
          officers={officersResult.data}
          scopeNotice={boardScopeNotice}
        />
      ) : organizedTasks.view === "past" ? (
        organizedTasks.tasks.length > 0 ? (
          renderGroup("Tasks", "Tasks", organizedTasks.tasks, false, false)
        ) : null
      ) : organizedTasks.view === "all" ? (
        renderGroup(
          "Tasks",
          "Tasks",
          organizedTasks.tasks,
          !periodSelection.isHistorical,
          !periodSelection.isHistorical,
        )
      ) : (
        renderGroup(
          "Tasks",
          "Tasks",
          tasks,
          true,
          !periodSelection.isHistorical,
        )
      )}
    </div>
  );
}
