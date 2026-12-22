export type CappyPhraseGroup = "regular" | "dizzy";

export type CappyPhraseCatalog = {
  regular: string[];
  dizzy: string[];
};

export type CappyPhraseRecord = {
  id: number;
  phrase_group: CappyPhraseGroup;
  text: string;
  is_active: boolean;
};

export const EMPTY_CAPPY_PHRASE_CATALOG: CappyPhraseCatalog = {
  regular: [],
  dizzy: [],
};

export const CAPPY_PHRASE_GROUP_LABELS: Record<CappyPhraseGroup, string> = {
  regular: "Regular",
  dizzy: "Dizzy",
};

export function isCappyPhraseGroup(value: unknown): value is CappyPhraseGroup {
  return value === "regular" || value === "dizzy";
}

/**
 * Splits a multi-line text draft into trimmed non-empty lines while preserving
 * commas, quotes, and internal characters verbatim.
 */
export function parseBulkPhraseLines(rawText: string): {
  lines: string[];
  emptyLineCount: number;
} {
  if (!rawText) return { lines: [], emptyLineCount: 0 };
  const rawLines = rawText.split(/\r\n?|\n/);
  const lines: string[] = [];
  let emptyLineCount = 0;
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      emptyLineCount += 1;
      continue;
    }
    lines.push(trimmed);
  }
  return { lines, emptyLineCount };
}

export type BulkPhrasePreview = {
  mode: "add" | "edit_all";
  additions: string[];
  unchanged: string[];
  skippedDuplicates: string[];
  deletions: string[];
  emptyLineCount: number;
  normalizedLines: string[];
};

/**
 * Computes an exact preview for "Add phrases":
 * - Trims surrounding whitespace and skips empty lines
 * - Existing active entries stay untouched
 * - Duplicates within the pasted draft or already active in the group are skipped
 */
export function previewAddPhrases(
  rawText: string,
  existingActivePhrases: readonly string[],
): BulkPhrasePreview {
  const { lines, emptyLineCount } = parseBulkPhraseLines(rawText);
  const existingSet = new Set(existingActivePhrases);
  const seenInDraft = new Set<string>();
  const additions: string[] = [];
  const skippedDuplicates: string[] = [];

  for (const line of lines) {
    if (seenInDraft.has(line) || existingSet.has(line)) {
      skippedDuplicates.push(line);
      continue;
    }
    seenInDraft.add(line);
    additions.push(line);
  }

  return {
    mode: "add",
    additions,
    unchanged: [...existingActivePhrases],
    skippedDuplicates,
    deletions: [],
    emptyLineCount,
    normalizedLines: additions,
  };
}

/**
 * Computes an exact preview for "Edit all":
 * - Trims surrounding whitespace and skips empty lines
 * - Duplicate lines within the draft are skipped and reported
 * - Omitted active phrases become recoverable deletions
 * - Rewriting a line retires the old phrase and adds the new one
 * - Reordering lines produces zero additions and zero deletions
 */
export function previewEditAllPhrases(
  rawText: string,
  existingActivePhrases: readonly string[],
): BulkPhrasePreview {
  const { lines, emptyLineCount } = parseBulkPhraseLines(rawText);
  const existingSet = new Set(existingActivePhrases);
  const desiredSet = new Set<string>();
  const normalizedLines: string[] = [];
  const skippedDuplicates: string[] = [];

  for (const line of lines) {
    if (desiredSet.has(line)) {
      skippedDuplicates.push(line);
      continue;
    }
    desiredSet.add(line);
    normalizedLines.push(line);
  }

  const additions = normalizedLines.filter((line) => !existingSet.has(line));
  const unchanged = existingActivePhrases.filter((phrase) =>
    desiredSet.has(phrase),
  );
  const deletions = existingActivePhrases.filter(
    (phrase) => !desiredSet.has(phrase),
  );

  return {
    mode: "edit_all",
    additions,
    unchanged,
    skippedDuplicates,
    deletions,
    emptyLineCount,
    normalizedLines,
  };
}

export function groupActiveCappyPhrases(
  rows: ReadonlyArray<{ phrase_group: string; phrases: string[] }>,
): CappyPhraseCatalog {
  const catalog: CappyPhraseCatalog = { regular: [], dizzy: [] };
  for (const { phrase_group, phrases } of rows) {
    if (isCappyPhraseGroup(phrase_group)) {
      catalog[phrase_group] = phrases
        .map((text) => text.trim())
        .filter(Boolean);
    }
  }
  return catalog;
}
