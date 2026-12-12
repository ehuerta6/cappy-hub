import ContextualBackLink from "@/components/contextual-back-link";
import { CappyMascot } from "@/components/cappy-mascot";
import { CappyPeek } from "@/components/cappy-peek";
import { OfficerAvatar } from "@/components/officer-avatar";
import OfficerAvatarPicker from "@/components/officer-avatar-picker";
import {
  CopyCanonicalLinkButton,
  CopyTextButton,
} from "@/components/copy-button";
import PointTransactionTable from "@/components/point-transaction-table";
import { ExportCsvButton } from "@/components/export-csv-button";
import {
  ActionLink,
  Badge,
  BranchBadges,
  PointValue,
  SectionHeading,
  StatusBadge,
  SuccessNotice,
  TableFrame,
} from "@/components/ui";
import {
  getAuthorizationContext,
  canManageOfficers,
  isAdmin,
} from "@/lib/authorization";
import { eventStatus } from "@/lib/event-status";
import {
  formatCalendarDate,
  formatDate,
  formatLabel,
} from "@/lib/presentation";
import { displayPoints } from "@/lib/participation";
import { createClient } from "@/lib/supabase/server";
import {
  safeReturnTo,
  withReturnTo,
  listReturnUrl,
  type NavigationSearchParams,
} from "@/lib/return-context";
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  GraduationCap,
  Mail,
  Shield,
  Trophy,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import RoleForm from "./role-form";
import {
  CreateWarningForm,
  DeleteWarningForm,
  EditWarningForm,
  RestoreWarningForm,
} from "../warning-forms";
import TransactionForm from "../../points/transaction-form";
import type { Tables } from "@/lib/database.types";
import {
  getAcademicPeriodData,
  resolveAcademicPeriod,
} from "@/lib/academic-periods";
import { currentDenverWeek } from "@/lib/current-denver-week";
import {
  computeOfficerActivityMap,
  emptyOfficerActivitySummary,
  formatTaskCompletionLabel,
} from "@/lib/officer-activity";

type Warning = Tables<"officer_warnings">;
type EventAssociation = {
  participation_type: string;
  event_id: number;
  events: Tables<"events">;
};
type PointTransactionWithRelations = Tables<"point_transactions"> & {
  officers: Pick<Tables<"officers">, "id" | "name">;
  events: Pick<Tables<"events">, "id" | "name"> | null;
  tasks: Pick<Tables<"tasks">, "id" | "title"> | null;
};

export default async function OfficerDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<NavigationSearchParams>;
}) {
  const [actor, supabase, { id: officerIdParam }, context, periodData] =
    await Promise.all([
      getAuthorizationContext(),
      createClient(),
      params,
      searchParams ?? Promise.resolve<NavigationSearchParams>({}),
      getAcademicPeriodData(),
    ]);
  const periodSelection = resolveAcademicPeriod(context.period, periodData);
  const selectedPeriod = periodSelection.period;
  const { returnTo } = context;
  const safeReturnDestination =
    safeReturnTo(returnTo) ?? listReturnUrl("/officers", context);
  const warningView =
    context.warningStatus === "deleted" || context.warningStatus === "all"
      ? context.warningStatus
      : "active";
  if (!/^-?[1-9]\d*$/.test(officerIdParam)) notFound();
  const officerId = Number(officerIdParam);
  const { data: officer, error } = await supabase
    .from("officers")
    .select("*, positions(name), officer_branches(branches(name,color))")
    .eq("id", officerId)
    .maybeSingle();
  if (error) throw new Error(`Failed to load officer: ${error.message}`);
  if (!officer) notFound();

  const showWarnings = isAdmin(actor) || actor.id === officer.id;
  const showAccessControl =
    !periodSelection.isHistorical &&
    canManageOfficers(actor) &&
    actor.id !== officer.id;
  const canCustomizeAvatar =
    actor.id === officer.id || canManageOfficers(actor);

  const makeWarningsQuery = () => {
    let query = supabase
      .from("officer_warnings")
      .select("*")
      .eq("officer_id", officer.id);
    if (!isAdmin(actor)) {
      query = query
        .eq("status", "approved")
        .is("voided_at", null)
        .is("deleted_at", null);
    } else if (warningView === "deleted") {
      query = query.not("deleted_at", "is", null);
    } else if (warningView !== "all") {
      query = query
        .eq("status", "approved")
        .is("voided_at", null)
        .is("deleted_at", null);
    }
    return query
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
  };

  const makeEventsQuery = () => {
    let query = supabase
      .from("event_officers")
      .select("participation_type,event_id,events!inner(*)")
      .eq("officer_id", officer.id)
      .is("removed_at", null)
      .is("events.deleted_at", null)
      .neq("events.status", "cancelled")
      .order("events(event_date)", { ascending: false })
      .order("events(id)", { ascending: false });
    if (selectedPeriod)
      query = query
        .gte("events.event_date", selectedPeriod.starts_on)
        .lte("events.event_date", selectedPeriod.ends_on);
    return query;
  };

  const makeTasksQuery = () => {
    let query = supabase
      .from("task_officer_assignments")
      .select(
        "completed_at,approved_at,completion_approval_pending,tasks!inner(id,title,due_date,points,task_type,removed_at,no_longer_needed_at)",
      )
      .eq("officer_id", officer.id)
      .is("removed_at", null)
      .is("tasks.removed_at", null)
      .order("tasks(due_date)", { ascending: false })
      .order("tasks(id)", { ascending: false });
    if (selectedPeriod)
      query = query
        .gte("tasks.due_date", selectedPeriod.starts_on)
        .lte("tasks.due_date", selectedPeriod.ends_on);
    return query;
  };

  const periodTransactionIds = selectedPeriod
    ? await supabase
        .from("point_history")
        .select("id")
        .eq("officer_id", officer.id)
        .is("removed_at", null)
        .gte("activity_date", selectedPeriod.starts_on)
        .lte("activity_date", selectedPeriod.ends_on)
    : null;
  if (periodTransactionIds?.error)
    throw new Error("Failed to load Officer period Points");
  const transactionIds = periodTransactionIds?.data
    .map((row) => row.id)
    .filter((id): id is number => id !== null);

  const makeTransactionsQuery = () => {
    let query = supabase
      .from("point_transactions")
      .select(
        "*,officers!point_transactions_officer_id_fkey(id,name),events(id,name),tasks(id,title)",
      )
      .is("removed_at", null)
      .eq("officer_id", officer.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
    if (transactionIds)
      query = transactionIds.length
        ? query.in("id", transactionIds)
        : query.eq("id", -1);
    return query;
  };

  const canAddPointAdjustment =
    isAdmin(actor) &&
    !periodSelection.isHistorical &&
    (selectedPeriod === null ||
      selectedPeriod.id === periodData.currentPeriodId);

  const [
    total,
    periodSummaryResult,
    warningsResult,
    approvedCountResult,
    eventsResult,
    tasksResult,
    transactionsResult,
    adjustmentEventsResult,
    adjustmentTasksResult,
  ] = await Promise.all([
    supabase
      .from("officer_point_totals")
      .select("total_points")
      .eq("id", officerId)
      .single(),
    selectedPeriod
      ? supabase
          .rpc("academic_period_point_summary", {
            p_period_id: selectedPeriod.id,
          })
          .single()
      : Promise.resolve({ data: null, error: null }),
    showWarnings
      ? makeWarningsQuery()
      : Promise.resolve({ data: [], error: null }),
    showWarnings
      ? supabase
          .from("officer_warnings")
          .select("id", { count: "exact", head: true })
          .eq("officer_id", officer.id)
          .eq("status", "approved")
          .is("voided_at", null)
          .is("deleted_at", null)
      : Promise.resolve({ count: 0, error: null }),
    makeEventsQuery(),
    makeTasksQuery(),
    makeTransactionsQuery(),
    canAddPointAdjustment
      ? supabase
          .from("events")
          .select("id,name,event_date")
          .is("deleted_at", null)
          .order("event_date", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [], error: null }),
    canAddPointAdjustment
      ? supabase
          .from("tasks")
          .select("id,title,due_date")
          .is("removed_at", null)
          .order("due_date", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);
  const periodRanking = (periodSummaryResult.data?.ranking ?? []) as Array<{
    officer_id: number;
    points: number;
  }>;
  const periodRankIndex = periodRanking.findIndex(
    (row) => row.officer_id === officer.id,
  );
  const periodPoints =
    periodRankIndex >= 0 ? periodRanking[periodRankIndex].points : 0;
  const periodRank = periodRankIndex >= 0 ? periodRankIndex + 1 : null;

  const warnings = warningsResult as {
    data: Warning[] | null;
    error: { message: string } | null;
  };
  const events = eventsResult as {
    data: EventAssociation[] | null;
    error: { message: string } | null;
  };
  const tasks = tasksResult as {
    data:
      | {
          completed_at: string | null;
          approved_at: string | null;
          completion_approval_pending?: boolean | null;
          tasks: Pick<
            Tables<"tasks">,
            | "id"
            | "title"
            | "due_date"
            | "points"
            | "task_type"
            | "removed_at"
            | "no_longer_needed_at"
          >;
        }[]
      | null;
    error: { message: string } | null;
  };
  const transactions = transactionsResult as {
    data: PointTransactionWithRelations[] | null;
    error: { message: string } | null;
  };
  const approvedCount = approvedCountResult.count ?? 0;
  const visibleWarnings = warnings.data ?? [];
  const associatedEvents = (events.data ?? []).filter(
    ({ events: event }) => !event.deleted_at && event.status !== "cancelled",
  );
  const associatedTasks = tasks.data ?? [];
  const officerTransactions = transactions.data ?? [];
  const eventParticipationPoints = new Map<number, number>();
  for (const transaction of officerTransactions) {
    if (
      transaction.event_id !== null &&
      transaction.award_type === "participation"
    ) {
      eventParticipationPoints.set(
        transaction.event_id,
        (eventParticipationPoints.get(transaction.event_id) ?? 0) +
          transaction.points,
      );
    }
  }
  const officerBranches = officer.officer_branches.map(
    (membership) => membership.branches,
  );

  const warningStatusHref = (status: string) => {
    const query = new URLSearchParams();
    if (context.period !== undefined)
      query.set("period", String(context.period));
    if (status !== "active") query.set("warningStatus", status);
    const search = query.toString();
    return withReturnTo(
      `/officers/${officerIdParam}${search ? `?${search}` : ""}`,
      safeReturnDestination,
    );
  };

  const { today } = currentDenverWeek(new Date());
  const officerActivity =
    computeOfficerActivityMap(
      [officer.id],
      associatedTasks.map((assignment) => ({
        officer_id: officer.id,
        completed_at: assignment.completed_at,
        completion_approval_pending: assignment.completion_approval_pending,
        tasks: assignment.tasks,
      })),
      associatedEvents.map((row) => ({
        officer_id: officer.id,
        event_id: row.event_id,
        participation_type: row.participation_type,
        events: row.events,
      })),
      today,
    ).get(officer.id) ?? emptyOfficerActivitySummary();
  const detailPeriod =
    typeof context.period === "string" &&
    (context.period === "none" ||
      context.period === String(periodSelection.period?.id))
      ? context.period
      : null;

  return (
    <div data-record-page="officer" className="space-y-5">
      <ContextualBackLink href="/officers" returnTo={safeReturnDestination}>
        Back to officers
      </ContextualBackLink>

      <SuccessNotice status={context.feedback} />

      {/* Identity-first Profile Hero */}
      <section
        aria-label="Profile details"
        className="relative space-y-4 rounded-xl border border-border bg-surface p-5 sm:p-6"
      >
        <CappyPeek
          height={44}
          className="absolute -top-[40px] right-5 hidden sm:block"
        />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <OfficerAvatar
              officerId={officer.id}
              name={officer.name}
              size="xl"
            />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                  {officer.name}
                </h1>
                <StatusBadge status={officer.status} />
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-secondary">
                <span className="font-medium text-foreground">
                  {officer.positions.name}
                </span>
                {officer.classification && (
                  <>
                    <span aria-hidden="true" className="text-muted">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-muted">
                      <GraduationCap aria-hidden="true" size={14} />
                      {formatLabel(officer.classification)}
                    </span>
                  </>
                )}
                {officerBranches.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-muted">
                      ·
                    </span>
                    <BranchBadges branches={officerBranches} />
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <CopyCanonicalLinkButton path={`/officers/${officerIdParam}`} />
            {canManageOfficers(actor) && !periodSelection.isHistorical && (
              <ActionLink
                href={withReturnTo(
                  `/officers/${officerIdParam}/edit`,
                  safeReturnDestination,
                )}
              >
                Edit officer
              </ActionLink>
            )}
          </div>
        </div>

        {/* Clean contact & role strip */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border/80 pt-3.5 text-xs text-secondary">
          <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
            <Mail aria-hidden="true" size={13} className="text-muted" />
            <span className="text-muted">UTEP email</span>
            {officer.utep_email ? (
              <>
                <a
                  href={`mailto:${officer.utep_email}`}
                  className="min-w-0 [overflow-wrap:anywhere] font-medium text-foreground underline-offset-3 hover:text-brand hover:underline"
                >
                  {officer.utep_email}
                </a>
                <CopyTextButton
                  value={officer.utep_email}
                  label={`Copy ${officer.name}'s UTEP email`}
                  toastMessage="Email copied"
                />
              </>
            ) : (
              <span className="text-muted">Not provided</span>
            )}
          </span>
          {officer.personal_email && (
            <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
              <Mail aria-hidden="true" size={13} className="text-muted" />
              <span className="text-muted">Personal email</span>
              <a
                href={`mailto:${officer.personal_email}`}
                className="min-w-0 [overflow-wrap:anywhere] font-medium text-foreground underline-offset-3 hover:text-brand hover:underline"
              >
                {officer.personal_email}
              </a>
              <CopyTextButton
                value={officer.personal_email}
                label={`Copy ${officer.name}'s personal email`}
                toastMessage="Email copied"
              />
            </span>
          )}
          <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
            <Shield aria-hidden="true" size={13} className="text-muted" />
            <span className="text-muted">Application role</span>
            <span className="font-medium text-foreground">
              {formatLabel(officer.application_role)}
            </span>
          </span>
        </div>

        {canCustomizeAvatar && (
          <OfficerAvatarPicker
            officerId={officer.id}
            officerName={officer.name}
            isOwnProfile={actor.id === officer.id}
          />
        )}
      </section>

      {showWarnings &&
        isAdmin(actor) &&
        !approvedCountResult.error &&
        approvedCount >= 3 && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-sm font-medium text-foreground"
          >
            <CappyMascot scene="megaphone" height={36} />
            <span>
              Admin Review — three or more approved warnings. Deactivation is a
              separate manual decision.
            </span>
          </div>
        )}

      {/* KPI Strip */}
      <div
        className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${showWarnings ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}
      >
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              {selectedPeriod
                ? `Points (${selectedPeriod.name})`
                : "Total points"}
            </p>
            <Trophy aria-hidden="true" size={14} className="text-muted" />
          </div>
          {selectedPeriod && !periodSummaryResult.error ? (
            <div className="mt-2 space-y-1">
              <div className="flex flex-wrap items-baseline gap-2">
                <p className="text-2xl font-semibold leading-none text-foreground">
                  <PointValue value={periodPoints} />
                </p>
                {periodRank !== null && (
                  <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-secondary">
                    #{periodRank}
                  </span>
                )}
              </div>
              {!total.error && (
                <p className="text-xs text-muted">
                  All-time: <PointValue value={total.data.total_points ?? 0} />
                </p>
              )}
            </div>
          ) : total.error ? (
            <p role="alert" className="mt-2 text-xs">
              Total points unavailable.
            </p>
          ) : (
            <p className="mt-2 text-2xl font-semibold leading-none text-foreground">
              <PointValue value={total.data.total_points ?? 0} />
            </p>
          )}
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Recorded events
            </p>
            <CalendarCheck2
              aria-hidden="true"
              size={14}
              className="text-muted"
            />
          </div>
          <div className="mt-2 space-y-2">
            <p className="text-2xl font-semibold leading-none tabular-nums text-foreground">
              {officerActivity.totalRecordedEventsCount}{" "}
              <span className="text-xs font-normal text-muted">
                {officerActivity.totalRecordedEventsCount === 1
                  ? "signup"
                  : "signups"}
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
              <span className="rounded-full border border-info-border bg-info-bg px-2 py-0.5 font-medium text-info">
                {officerActivity.volunteerEventsCount} Volunteer
              </span>
              <span className="rounded-full border border-border bg-surface-muted px-2 py-0.5 font-medium text-secondary">
                {officerActivity.attendEventsCount} Attend
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Task completion
            </p>
            <CheckCircle2 aria-hidden="true" size={14} className="text-muted" />
          </div>
          <div className="mt-2 space-y-2">
            <div className="flex flex-wrap items-baseline gap-2">
              <p
                className={`text-2xl font-semibold leading-none tabular-nums ${
                  officerActivity.taskCompletionPercent === null
                    ? "text-muted"
                    : officerActivity.taskCompletionPercent >= 100
                      ? "text-success"
                      : officerActivity.taskCompletionPercent >= 50
                        ? "text-warning"
                        : "text-danger"
                }`}
              >
                {formatTaskCompletionLabel(officerActivity)}
              </p>
              {officerActivity.dueTasksCount > 0 && (
                <span className="text-xs tabular-nums text-secondary">
                  {officerActivity.completedDueTasksCount} of{" "}
                  {officerActivity.dueTasksCount} due
                </span>
              )}
            </div>
            {officerActivity.taskCompletionPercent !== null && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className={`h-full rounded-full transition-all ${
                    officerActivity.taskCompletionPercent >= 100
                      ? "bg-success"
                      : officerActivity.taskCompletionPercent >= 50
                        ? "bg-warning"
                        : "bg-danger"
                  }`}
                  style={{
                    width: `${Math.min(100, Math.max(0, officerActivity.taskCompletionPercent))}%`,
                  }}
                />
              </div>
            )}
            {(officerActivity.pendingApprovalTasksCount > 0 ||
              officerActivity.upcomingTasksCount > 0) && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {officerActivity.pendingApprovalTasksCount > 0 && (
                  <span className="font-medium text-warning">
                    {officerActivity.pendingApprovalTasksCount} pending approval
                  </span>
                )}
                {officerActivity.upcomingTasksCount > 0 && (
                  <span className="tabular-nums text-muted">
                    {officerActivity.upcomingTasksCount} upcoming
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {showWarnings && (
          <div
            className={`rounded-xl border p-4 ${
              approvedCount >= 3
                ? "border-warning-border bg-warning-bg/30"
                : "border-border bg-surface"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Approved warnings
              </p>
              <AlertTriangle
                aria-hidden="true"
                size={14}
                className={approvedCount >= 3 ? "text-warning" : "text-muted"}
              />
            </div>
            <p className="mt-2 text-2xl font-semibold leading-none tabular-nums text-foreground">
              {approvedCount}
            </p>
            <p className="mt-1.5 text-xs text-muted">
              {approvedCount === 0
                ? "Good standing"
                : approvedCount >= 3
                  ? "Review threshold reached"
                  : "Active on record"}
            </p>
          </div>
        )}
      </div>

      {/* Point History (full-width for comfortable table reading) */}
      <section
        aria-label="Point history"
        className="space-y-3 rounded-xl border border-border bg-surface p-5 [&>.section-heading:first-child]:mt-0"
      >
        <SectionHeading
          title={`Point history (${officerTransactions.length})`}
          action={
            <div className="flex flex-wrap items-center gap-2.5">
              <ExportCsvButton
                href={`/api/exports/points/history?${new URLSearchParams({ officer: String(officer.id), ...(context.period === undefined ? {} : { period: String(context.period) }) })}`}
                label="Export CSV"
                emptyMessage="No point transactions to export for this officer."
              />
              {canAddPointAdjustment && (
                <TransactionForm
                  officers={[{ id: officer.id, name: officer.name }]}
                  events={adjustmentEventsResult.data ?? []}
                  tasks={adjustmentTasksResult.data ?? []}
                  defaultOfficerId={officer.id}
                  compact
                />
              )}
              <Link
                href={`/points?${new URLSearchParams({ view: "history", officer: String(officer.id), ...(context.period === undefined ? {} : { period: String(context.period) }) })}`}
                className="text-xs font-medium text-brand hover:underline"
              >
                View in Points history
              </Link>
            </div>
          }
        />
        {transactions.error ? (
          <p role="alert" className="text-sm">
            Point history unavailable. Reload this page to retry.
          </p>
        ) : (
          <TableFrame compact label="Officer point history">
            <PointTransactionTable
              transactions={officerTransactions}
              hideOfficer
              period={
                typeof context.period === "string" ? context.period : undefined
              }
            />
          </TableFrame>
        )}
      </section>

      {/* Tasks & Events balanced 2-column row */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section
          aria-label="Associated tasks"
          className="min-w-0 space-y-3 rounded-xl border border-border bg-surface p-5 [&>.section-heading:first-child]:mt-0"
        >
          <SectionHeading
            title={`Associated tasks (${associatedTasks.length})`}
          />
          {tasks.error ? (
            <p role="alert" className="text-sm">
              Tasks unavailable. Reload this page to retry.
            </p>
          ) : associatedTasks.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border bg-surface-muted/30 px-4 py-6 text-center text-sm text-muted">
              No associated tasks in this period.
            </p>
          ) : (
            <TableFrame compact label="Officer tasks">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Task</th>
                    <th scope="col" className="whitespace-nowrap">
                      Due
                    </th>
                    <th scope="col" className="whitespace-nowrap">
                      Points
                    </th>
                    <th scope="col" className="whitespace-nowrap">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {associatedTasks.map((assignment) => {
                    if (!assignment.tasks) return null;
                    return (
                      <tr key={assignment.tasks.id}>
                        <td className="min-w-[11rem]">
                          <Link
                            href={withReturnTo(
                              `/tasks/${assignment.tasks.id}`,
                              listReturnUrl("/tasks", {
                                period: context.period,
                              }),
                              detailPeriod,
                            )}
                          >
                            {assignment.tasks.title}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap">
                          {formatCalendarDate(assignment.tasks.due_date)}
                        </td>
                        <td className="whitespace-nowrap">
                          <PointValue value={assignment.tasks.points} />
                        </td>
                        <td className="whitespace-nowrap">
                          {assignment.tasks.no_longer_needed_at ? (
                            <Badge tone="neutral">No longer needed</Badge>
                          ) : assignment.completion_approval_pending ? (
                            <Badge tone="amber">Pending approval</Badge>
                          ) : assignment.completed_at ? (
                            <Badge tone="green">Complete</Badge>
                          ) : assignment.tasks.due_date < today ? (
                            <Badge tone="red">Overdue</Badge>
                          ) : (
                            <Badge tone="blue">Upcoming</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableFrame>
          )}
        </section>

        <section
          aria-label="Associated events"
          className="min-w-0 space-y-3 rounded-xl border border-border bg-surface p-5 [&>.section-heading:first-child]:mt-0"
        >
          <SectionHeading
            title={`Associated events (${associatedEvents.length})`}
          />
          {events.error ? (
            <p role="alert" className="text-sm">
              Associated events unavailable. Reload this page to retry.
            </p>
          ) : !associatedEvents.length ? (
            <p className="rounded-lg border border-dashed border-border bg-surface-muted/30 px-4 py-6 text-center text-sm text-muted">
              No associated events in this period.
            </p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface-muted/20 text-sm">
              {associatedEvents.map(
                ({ events: event, participation_type }: EventAssociation) => (
                  <li
                    key={event.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 transition-colors hover:bg-surface-muted/50"
                  >
                    <Link
                      href={withReturnTo(
                        `/events/${event.id}`,
                        listReturnUrl("/events", { period: context.period }),
                        detailPeriod,
                      )}
                      className="min-w-0 break-words font-medium text-foreground hover:text-brand hover:underline"
                    >
                      {event.name}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                      {(() => {
                        const pts = eventParticipationPoints.get(event.id);
                        return pts !== undefined ? (
                          <span className="text-xs font-medium tabular-nums text-success">
                            {displayPoints(pts)} pts
                          </span>
                        ) : null;
                      })()}
                      <Badge
                        tone={
                          participation_type === "attendee" ? "neutral" : "blue"
                        }
                      >
                        {participation_type === "attendee"
                          ? "Attend"
                          : "Volunteer"}
                      </Badge>
                      <span className="text-xs text-muted">
                        {formatCalendarDate(event.event_date)}
                      </span>
                      <StatusBadge status={eventStatus(event)} />
                    </div>
                  </li>
                ),
              )}
            </ul>
          )}
        </section>
      </div>

      {/* Governance & Access (only shown when relevant to the viewer) */}
      {(showWarnings || showAccessControl) && (
        <div
          className={`grid gap-5 ${showWarnings && showAccessControl ? "lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,1fr)]" : ""}`}
        >
          {showWarnings && (
            <section
              aria-label="Warnings"
              className="min-w-0 space-y-3 rounded-xl border border-border bg-surface p-5 [&>.section-heading:first-child]:mt-0"
            >
              <div className="flex items-center gap-2.5">
                <CappyMascot scene="judge" height={34} />
                <div className="min-w-0 flex-1">
                  <SectionHeading
                    title={`Warnings (${visibleWarnings.length})`}
                    action={
                      isAdmin(actor) &&
                      !periodSelection.isHistorical &&
                      !warnings.error ? (
                        <CreateWarningForm
                          officerId={officer.id}
                          approvedWarningCount={approvedCount}
                        />
                      ) : undefined
                    }
                  />
                </div>
              </div>
              {isAdmin(actor) && (
                <nav
                  aria-label="Warning status"
                  className="flex flex-wrap gap-1 border-b border-border text-xs"
                >
                  {[
                    ["Active", "active"],
                    ["Deleted", "deleted"],
                    ["All history", "all"],
                  ].map(([label, status]) => {
                    const active = warningView === status;
                    return (
                      <Link
                        key={status}
                        href={warningStatusHref(status)}
                        aria-current={active ? "page" : undefined}
                        className={`border-b-2 px-2.5 py-1.5 ${active ? "border-brand font-semibold text-brand" : "border-transparent text-muted hover:text-foreground"}`}
                      >
                        {label}
                      </Link>
                    );
                  })}
                </nav>
              )}
              {warnings.error && (
                <p role="alert" className="text-sm">
                  Warning history unavailable. Reload this page to retry.
                </p>
              )}
              {isAdmin(actor) && approvedCountResult.error && (
                <p role="alert" className="text-sm">
                  Approved warning count unavailable. Reload this page to retry.
                </p>
              )}
              {!warnings.error && visibleWarnings.length === 0 && (
                <p className="text-sm text-muted">
                  {isAdmin(actor)
                    ? warningView === "deleted"
                      ? "No deleted warnings."
                      : warningView === "all"
                        ? "No warnings in history."
                        : "No active warnings."
                    : "No approved warnings."}
                </p>
              )}
              {!warnings.error &&
                visibleWarnings.map((warning) => (
                  <article
                    key={warning.id}
                    className="space-y-1.5 border-b border-border py-2.5 last:border-b-0"
                  >
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <StatusBadge status={warning.status} />
                      <span className="text-muted">
                        {warning.origin === "automatic"
                          ? "Automatic"
                          : "Manual"}
                      </span>
                      {warning.deleted_at !== null && (
                        <span className="font-medium text-muted">Deleted</span>
                      )}
                      {warning.voided_at !== null && (
                        <span className="font-medium text-muted">Voided</span>
                      )}
                      <time
                        dateTime={warning.created_at}
                        className="text-muted"
                      >
                        {formatDate(warning.created_at)}
                      </time>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                      {warning.reason}
                    </p>
                    {isAdmin(actor) && !periodSelection.isHistorical && (
                      <div className="flex flex-wrap items-start gap-2 pt-1">
                        <EditWarningForm
                          warningId={warning.id}
                          officerId={officer.id}
                          reason={warning.reason}
                        />
                        {warning.deleted_at === null ? (
                          <DeleteWarningForm
                            warningId={warning.id}
                            officerId={officer.id}
                            origin={
                              warning.origin === "automatic"
                                ? "automatic"
                                : "manual"
                            }
                          />
                        ) : (
                          <RestoreWarningForm
                            warningId={warning.id}
                            officerId={officer.id}
                            origin={
                              warning.origin === "automatic"
                                ? "automatic"
                                : "manual"
                            }
                          />
                        )}
                      </div>
                    )}
                  </article>
                ))}
            </section>
          )}

          {showAccessControl && (
            <section
              aria-label="Application access"
              className="min-w-0 space-y-3 rounded-xl border border-border bg-surface p-5"
            >
              <div className="flex items-center gap-2">
                <Shield aria-hidden="true" size={15} className="text-muted" />
                <h2 className="text-sm font-semibold text-foreground">
                  Application access
                </h2>
              </div>
              <p className="text-xs text-muted">
                Admin access is assigned separately from club position.
              </p>
              <RoleForm
                officerId={officer.id}
                role={officer.application_role}
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
