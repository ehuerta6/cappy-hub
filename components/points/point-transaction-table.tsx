import Link from "next/link";
import { AwardTypeBadge, InlineEmpty, PointValue } from "@/components/ui";
import { OfficerAvatar } from "@/components/officers/officer-avatar";
import type { Tables } from "@/lib/database.types";
import { formatDate } from "@/lib/presentation";

type PointTransactionWithRelations = Tables<"point_transactions"> & {
  officers: Pick<Tables<"officers">, "id" | "name">;
  events: Pick<Tables<"events">, "id" | "name"> | null;
  tasks: Pick<Tables<"tasks">, "id" | "title"> | null;
};
type PointTransactionTableProps = {
  transactions: PointTransactionWithRelations[];
  period?: string;
  hideOfficer?: boolean;
};

function TransactionSource({
  transaction,
  period,
}: {
  transaction: PointTransactionWithRelations;
  period?: string;
}) {
  if (transaction.events)
    return (
      <Link
        href={`/events/${transaction.events.id}${period ? `?period=${period}` : ""}`}
        className="break-words"
      >
        {transaction.events.name}
      </Link>
    );
  if (transaction.tasks)
    return (
      <Link
        href={`/tasks/${transaction.tasks.id}${period ? `?period=${period}` : ""}`}
        className="break-words"
      >
        {transaction.tasks.title}
      </Link>
    );
  return "—";
}

export default function PointTransactionTable({
  transactions,
  period,
  hideOfficer = false,
}: PointTransactionTableProps) {
  if (!transactions.length)
    return <InlineEmpty>No point transactions yet.</InlineEmpty>;
  const showsRemoval = transactions.some(
    (transaction) => transaction.removed_at !== null,
  );
  return (
    <table>
      <thead>
        <tr>
          {!hideOfficer && <th scope="col">Officer</th>}
          <th scope="col">Event / task</th>
          <th scope="col">Reason</th>
          <th scope="col">Points</th>
          <th scope="col">Award type</th>
          {showsRemoval && <th scope="col">Status</th>}
          <th scope="col">Date</th>
        </tr>
      </thead>
      <tbody>
        {transactions.map((transaction) => (
          <tr key={transaction.id}>
            {!hideOfficer && (
              <td>
                <span className="inline-flex items-center gap-2">
                  <OfficerAvatar
                    officerId={transaction.officers.id}
                    name={transaction.officers.name}
                    size="xs"
                  />
                  <Link
                    href={`/officers/${transaction.officers.id}${period ? `?period=${period}` : ""}`}
                  >
                    {transaction.officers.name}
                  </Link>
                </span>
              </td>
            )}
            <td>
              <TransactionSource transaction={transaction} period={period} />
            </td>
            <td className="break-words">{transaction.reason}</td>
            <td>
              <PointValue value={transaction.points} />
            </td>
            <td>
              <AwardTypeBadge type={transaction.award_type} />
            </td>
            {showsRemoval && (
              <td>
                {transaction.event_delete_suspended
                  ? "Suspended with Event"
                  : transaction.removed_at
                    ? "Removed"
                    : "Active"}
              </td>
            )}
            <td>{formatDate(transaction.created_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
