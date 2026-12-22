import { isAdmin } from "@/lib/authorization";
import { exportErrorResponse, requireExportActor } from "@/lib/csv-export-auth";
import { buildCsv, csvFilename, csvResponse, fetchAllPages } from "@/lib/csv";
import { currentDenverWeek } from "@/lib/current-denver-week";
import {
  CAPPY_PHRASE_GROUP_LABELS,
  isCappyPhraseGroup,
} from "@/lib/cappy-phrases";

type CappyPhraseExportRow = {
  id: number;
  phrase_group: string;
  text: string;
};

const CAPPY_PHRASES_CSV_HEADERS = ["Group", "Phrase"] as const;

export async function GET() {
  const auth = await requireExportActor();
  if (!auth.ok) return auth.response;
  const { actor, supabase } = auth;
  if (!isAdmin(actor)) {
    return exportErrorResponse("Admin access required", 403);
  }

  try {
    const rows = await fetchAllPages<CappyPhraseExportRow>((from, to) =>
      supabase
        .from("cappy_phrases")
        .select("id,phrase_group,text")
        .eq("is_active", true)
        .order("phrase_group")
        .order("id")
        .range(from, to),
    );

    const csvRows = rows.map((row) => [
      isCappyPhraseGroup(row.phrase_group)
        ? CAPPY_PHRASE_GROUP_LABELS[row.phrase_group]
        : row.phrase_group,
      row.text,
    ]);

    const { today } = currentDenverWeek(new Date());
    const csv = buildCsv(CAPPY_PHRASES_CSV_HEADERS, csvRows);
    return csvResponse(
      csv,
      csvFilename("cappy-hub-cappy-phrases", today),
      csvRows.length,
    );
  } catch (error) {
    console.error("Failed to export Cappy Phrases CSV", error);
    return exportErrorResponse("Could not export Cappy Phrases CSV", 500);
  }
}
