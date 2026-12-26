import { withReturnTo } from "@/lib/return-context";
import Link from "next/link";
import type { Tables } from "@/lib/database.types";
import { formatCalendarDate, formatDate } from "@/lib/presentation";
import { OfficerAvatar } from "@/components/officers/officer-avatar";
import { CappyEmptyState } from "@/components/mascot/cappy-mascot";
import {
  AwardTypeBadge,
  PointValue,
  StatusBadge,
  TableFrame,
} from "@/components/ui";
import PointActions, {
  PrematureParticipationConfirmation,
} from "./point-actions";
import { PointHistoryAmount, PointHistoryState } from "./point-history-state";

function OfficerLink({
  transaction,
  returnTo,
}: {
  transaction: Tables<"point_history">;
  returnTo?: string;
}) {
  if (!transaction.officer_id) return transaction.officer_name;
  return (
    <span className="inline-flex items-center gap-2">
      <OfficerAvatar
        officerId={transaction.officer_id}
        name={transaction.officer_name ?? "Officer"}
        size="xs"
      />
      <Link
        href={withReturnTo(`/officers/${transaction.officer_id}`, returnTo)}
      >
        {transaction.officer_name}
      </Link>
    </span>
  );
}

function TransactionSource({
  transaction,
  returnTo,
}: {
  transaction: Tables<"point_history">;
  returnTo?: string;
}) {
  if (transaction.event_id)
    return (
      <Link
        href={withReturnTo(`/events/${transaction.event_id}`, returnTo)}
        className="break-words"
      >
        {transaction.event_name}
      </Link>
    );
  if (transaction.task_id)
    return (
      <Link
        href={withReturnTo(`/tasks/${transaction.task_id}`, returnTo)}
        className="break-words"
      >
        {transaction.task_title}
      </Link>
    );
  return "—";
}

function actorName(transaction: Tables<"point_history">) {
  return (
    transaction.created_by_name ??
    (transaction.created_by ? "Unlinked account" : "System")
  );
}

export default function HistoryTable({
  returnTo,
  transactions,
  isAdmin,
  canMutate = isAdmin,
  emptyMessage,
  hasFilters = false,
}: {
  returnTo?: string;
  transactions: Tables<"point_history">[];
  isAdmin: boolean;
  canMutate?: boolean;
  emptyMessage: string;
  hasFilters?: boolean;
}) {
  if (!transactions.length) {
    return (
      <CappyEmptyState
        scene={hasFilters ? "detective" : "trophy"}
        role="status"
        title={emptyMessage}
        description={
          hasFilters
            ? "Try clearing or adjusting one of your filters."
            : undefined
        }
      />
    );
  }
  return (
    <TableFrame compact label="Point history">
      <PointHistoryState
        initialAmounts={transactions.flatMap((transaction) =>
          transaction.id == null
            ? []
            : [
                {
                  transactionId: transaction.id,
                  points: transaction.points ?? 0,
                },
              ],
        )}
      >
        <table className="point-history-table">
          <thead>
            <tr>
              <th scope="col">Officer</th>
              <th scope="col">Event / task</th>
              <th scope="col">Reason</th>
              <th scope="col">Points</th>
              <th scope="col">Type</th>
              <th scope="col">Activity date</th>
              {isAdmin && <th scope="col">Actor / status</th>}
              {canMutate && <th scope="col">Action</th>}
            </tr>
          </thead>
          <tbody>
            {transactions.map((transaction) => (
              <tr key={transaction.id}>
                <td>
                  <OfficerLink transaction={transaction} returnTo={returnTo} />
                </td>
                <td>
                  <TransactionSource
                    transaction={transaction}
                    returnTo={returnTo}
                  />
                </td>
                <td className="break-words">{transaction.reason}</td>
                <td>
                  {transaction.id == null ? (
                    <PointValue value={transaction.points ?? 0} />
                  ) : (
                    <PointHistoryAmount
                      transactionId={transaction.id}
                      fallback={transaction.points ?? 0}
                    />
                  )}
                </td>
                <td>
                  <AwardTypeBadge type={transaction.award_type ?? ""} />
                </td>
                <td>
                  {transaction.activity_date
                    ? formatCalendarDate(transaction.activity_date)
                    : "—"}
                </td>
                {isAdmin && (
                  <td>
                    <div>{actorName(transaction)}</div>
                    {transaction.removed_at && (
                      <div className="space-y-1">
                        {transaction.participation_attendance_withdrawn ? (
                          <>
                            <StatusBadge status="removed" />
                            <div>
                              Excluded from totals until attendance is confirmed
                              again and the Event has ended.
                            </div>
                          </>
                        ) : transaction.participation_schedule_suspended ? (
                          <>
                            <StatusBadge status="suspended" />
                            <div>
                              Temporarily excluded from totals; eligible credit
                              is reconciled after the corrected Event ends.
                            </div>
                          </>
                        ) : (
                          <>
                            <StatusBadge status="removed" />
                            <div>
                              Removed by{" "}
                              {transaction.removed_by_name ??
                                "Unlinked account"}
                            </div>
                          </>
                        )}
                        <div>{formatDate(transaction.removed_at)}</div>
                      </div>
                    )}
                  </td>
                )}
                {canMutate && (
                  <td className="min-w-0">
                    {transaction.id &&
                      transaction.premature_confirmation_available && (
                        <PrematureParticipationConfirmation
                          transactionId={transaction.id}
                        />
                      )}
                    {transaction.participation_superseded_at && (
                      <span>Confirmed premature; history preserved</span>
                    )}
                    {transaction.id && !transaction.removed_at && (
                      <PointActions
                        transactionId={transaction.id}
                        points={transaction.points ?? 0}
                      />
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </PointHistoryState>
    </TableFrame>
  );
}
