import type { NextRequest } from "next/server";
import { exportErrorResponse, requireExportActor } from "@/lib/csv-export-auth";
import { buildCsv, csvFilename, csvResponse, fetchAllPages } from "@/lib/csv";
import { currentDenverWeek } from "@/lib/current-denver-week";
import { formatDateTime } from "@/lib/presentation";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireExportActor();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!/^-?[1-9]\d*$/.test(id))
    return exportErrorResponse("Event not found", 404);
  let data;
  try {
    data = await fetchAllPages((from, to) =>
      auth.supabase
        .rpc("get_event_members", { p_event_id: Number(id) })
        .range(from, to),
    );
  } catch {
    return exportErrorResponse("Could not export Event attendance", 403);
  }
  const rows = data.map((member) => [
    member.full_name,
    member.email,
    formatDateTime(member.checked_in_at),
  ]);
  const { today } = currentDenverWeek(new Date());
  return csvResponse(
    buildCsv(["Member", "Email", "Checked in at"], rows),
    csvFilename("cappy-hub-event-attendance", today, `event-${id}`),
    rows.length,
  );
}
