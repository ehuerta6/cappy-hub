import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  groupActiveCappyPhrases,
  parseBulkPhraseLines,
  previewAddPhrases,
  previewEditAllPhrases,
} from "@/lib/cappy-phrases";
import { initialFormActionState } from "@/lib/form-feedback";

const mocks = vi.hoisted(() => ({
  actor: { applicationRole: "admin" as "admin" | "lead" | "officer" },
  rpcResult: {
    data: null as unknown,
    error: null as { code?: string; message: string } | null,
  },
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  exportRows: [] as Array<{ phrase_group: string; text: string }>,
  revalidated: 0,
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/current-officer", () => ({
  getCurrentOfficer: vi.fn(async () => mocks.actor),
}));

vi.mock("@/lib/authorization", () => ({
  getAuthorizationContext: vi.fn(async () => mocks.actor),
  isAdmin: (actor: { applicationRole: string }) =>
    actor.applicationRole === "admin",
}));

vi.mock("@/lib/revalidation", () => ({
  revalidateCatalogPaths: vi.fn(() => {
    mocks.revalidated += 1;
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: { id: "user-1" } },
        error: null,
      })),
    },
    rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
      mocks.rpcCalls.push({ fn, args });
      return mocks.rpcResult;
    }),
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        range: () =>
          Promise.resolve({
            data: mocks.exportRows,
            error: null,
          }),
      };
      return query;
    },
  })),
}));

import {
  changeCappyPhrase,
  saveCappyPhraseBatch,
} from "@/app/(protected)/officers/catalogs/actions";
import { GET as exportCappyPhrasesCsv } from "@/app/api/exports/cappy-phrases/route";

beforeEach(() => {
  mocks.actor.applicationRole = "admin";
  mocks.rpcResult = { data: null, error: null };
  mocks.rpcCalls.length = 0;
  mocks.exportRows = [];
  mocks.revalidated = 0;
});

describe("Cappy phrase bulk parsing & previews", () => {
  it("trims whitespace, skips empty lines, preserves commas and quotes, and detects duplicates", () => {
    const raw = [
      "  hello, world  ",
      "",
      "   ",
      '"quotes" and, commas',
      "hello, world",
      "unique phrase",
    ].join("\n");

    const parsed = parseBulkPhraseLines(raw);
    expect(parsed.lines).toEqual([
      "hello, world",
      '"quotes" and, commas',
      "hello, world",
      "unique phrase",
    ]);
    expect(parsed.emptyLineCount).toBe(2);
  });

  it("handles a 500-line Add phrases paste with duplicates and commas without touching existing entries", () => {
    const existing = ["already here", "keep me"];
    const lines: string[] = [];
    for (let i = 1; i <= 496; i++) {
      lines.push(i === 10 ? `phrase #${i}, with a comma` : `phrase #${i}`);
    }
    lines.push("phrase #1"); // in-batch duplicate
    lines.push("already here"); // existing duplicate
    lines.push("   "); // blank line
    lines.push('phrase with "quotes", and comma');

    expect(lines).toHaveLength(500);
    const preview = previewAddPhrases(lines.join("\n"), existing);
    expect(preview.additions).toHaveLength(497);
    expect(preview.additions).toContain("phrase #10, with a comma");
    expect(preview.additions).toContain('phrase with "quotes", and comma');
    expect(preview.unchanged).toEqual(existing);
    expect(preview.skippedDuplicates).toEqual(["phrase #1", "already here"]);
    expect(preview.deletions).toEqual([]);
  });

  it("Edit all ignores reordering, retires omitted or rewritten lines, and adds replacements", () => {
    const existing = ["alpha", "beta", "gamma"];

    // Reordering only -> 0 additions, 0 deletions
    const reordered = previewEditAllPhrases("gamma\nalpha\nbeta", existing);
    expect(reordered.additions).toEqual([]);
    expect(reordered.deletions).toEqual([]);
    expect(reordered.unchanged).toEqual(["alpha", "beta", "gamma"]);

    // Omit beta, rewrite gamma -> gamma-v2, add duplicate alpha
    const edited = previewEditAllPhrases(
      "alpha\ngamma-v2\nalpha\n\n",
      existing,
    );
    expect(edited.additions).toEqual(["gamma-v2"]);
    expect(edited.deletions).toEqual(["beta", "gamma"]);
    expect(edited.unchanged).toEqual(["alpha"]);
    expect(edited.skippedDuplicates).toEqual(["alpha"]);
  });

  it("groups public active phrases safely into regular and dizzy lists", () => {
    const catalog = groupActiveCappyPhrases([
      { phrase_group: "regular", phrases: ["  hi  ", "   "] },
      { phrase_group: "dizzy", phrases: ["whoa"] },
      { phrase_group: "unknown", phrases: ["ignored"] },
    ]);
    expect(catalog).toEqual({ regular: ["hi"], dizzy: ["whoa"] });
  });
});

describe("Migration parity", () => {
  const migrationPath = resolve(
    process.cwd(),
    "supabase/migrations/20261222120000_cappy_phrases_catalog.sql",
  );
  const sql = readFileSync(migrationPath, "utf8");

  it("preserves all 158 regular phrases and 3 dizzy phrases with zero duplicates", () => {
    const insertSql = sql.slice(
      sql.lastIndexOf("insert into public.cappy_phrases"),
    );
    const regularMatches = [
      ...insertSql.matchAll(/\('regular', '((?:''|[^'])*)'\)/g),
    ].map((m) => m[1].replaceAll("''", "'"));
    const dizzyMatches = [
      ...insertSql.matchAll(/\('dizzy', '((?:''|[^'])*)'\)/g),
    ].map((m) => m[1].replaceAll("''", "'"));

    expect(regularMatches).toHaveLength(158);
    expect(new Set(regularMatches).size).toBe(158);
    expect(dizzyMatches).toHaveLength(3);
    expect(new Set(dizzyMatches).size).toBe(3);
    // Fingerprints of the original CappyPeek arrays before #503, in order.
    const fingerprint = (lines: string[]) =>
      createHash("sha256").update(JSON.stringify(lines)).digest("hex");
    expect(fingerprint(regularMatches)).toBe(
      "9b6ce0a211d93281ef371b7156a16ddc9363af4fbb15c9a57be8cfb8fd409363",
    );
    expect(fingerprint(dizzyMatches)).toBe(
      "df3048d9c57d70dcc06026093a77515eb9fa6ce1bd405fe520b76edc166f3113",
    );
  });
});

describe("Server actions & permissions", () => {
  it("blocks non-Admins from mutating individual phrases or bulk batches", async () => {
    mocks.actor.applicationRole = "lead";

    const fd = new FormData();
    fd.set("operation", "delete");
    fd.set("id", "1");
    const singleResult = await changeCappyPhrase(initialFormActionState, fd);
    expect(singleResult.error).toBe("Admin required");
    expect(mocks.rpcCalls).toHaveLength(0);

    const batchResult = await saveCappyPhraseBatch({
      mode: "add",
      group: "regular",
      expectedRevision: 1,
      writablePeriod: "current",
      rawText: "new phrase",
    });
    expect(batchResult.ok).toBe(false);
    if (!batchResult.ok) expect(batchResult.error).toBe("Admin required");
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("rejects stale batches without promoting an unreviewed revision", async () => {
    mocks.rpcResult = {
      data: null,
      error: { code: "40001", message: "Cappy phrases changed concurrently" },
    };

    const result = await saveCappyPhraseBatch({
      mode: "edit_all",
      group: "regular",
      expectedRevision: 1,
      writablePeriod: "current",
      rawText: "updated phrase",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.stale).toBe(true);
      expect(mocks.rpcCalls).toHaveLength(1);
      expect(result.error).toContain("draft is preserved");
    }
    expect(mocks.revalidated).toBe(0);
  });

  it("submits a reviewed batch in one RPC and refreshes the catalog", async () => {
    mocks.rpcResult = {
      data: [{ added: 2, removed: 1 }],
      error: null,
    };

    const result = await saveCappyPhraseBatch({
      mode: "edit_all",
      group: "dizzy",
      expectedRevision: 1,
      writablePeriod: "current",
      rawText: "spin 1\nspin 2",
    });

    expect(result.ok).toBe(true);
    expect(mocks.rpcCalls[0]).toEqual({
      fn: "save_cappy_phrase_batch",
      args: {
        p_group: "dizzy",
        p_phrases: ["spin 1", "spin 2"],
        p_mode: "edit_all",
        p_expected_revision: 1,
      },
    });
    expect(mocks.revalidated).toBe(1);
  });

  it("rejects restore operations and permanently deletes phrases via RPC", async () => {
    const restoreForm = new FormData();
    restoreForm.set("group", "regular");
    restoreForm.set("expectedRevision", "1");
    restoreForm.set("operation", "restore");
    restoreForm.set("id", "42");
    restoreForm.set("text", "retired phrase");

    const restoreResult = await changeCappyPhrase(
      initialFormActionState,
      restoreForm,
    );
    expect(restoreResult.error).toBeTruthy();
    expect(mocks.rpcCalls).toHaveLength(0);

    const deleteForm = new FormData();
    deleteForm.set("group", "regular");
    deleteForm.set("expectedRevision", "2");
    deleteForm.set("operation", "delete");
    deleteForm.set("id", "42");
    deleteForm.set("text", "bye phrase");

    const deleteResult = await changeCappyPhrase(
      initialFormActionState,
      deleteForm,
    );
    expect(deleteResult.success).toBe("Cappy phrase deleted");
    expect(mocks.rpcCalls[0]).toEqual({
      fn: "change_cappy_phrase",
      args: {
        p_group: "regular",
        p_expected_revision: 2,
        p_id: 42,
        p_operation: "delete",
        p_text: "bye phrase",
      },
    });
    expect(mocks.revalidated).toBe(1);
  });
});

describe("CSV export route", () => {
  it("denies non-Admins with 403", async () => {
    mocks.actor.applicationRole = "officer";
    const response = await exportCappyPhrasesCsv();
    expect(response.status).toBe(403);
  });

  it("exports active phrases preserving commas and quotes in RFC 4180 CSV", async () => {
    mocks.exportRows = [
      { phrase_group: "regular", text: 'hello, "world"' },
      { phrase_group: "dizzy", text: "whoa… too fast!!" },
    ];

    const response = await exportCappyPhrasesCsv();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/csv");

    const body = await response.text();
    expect(body).toContain("Group,Phrase");
    expect(body).toContain('Regular,"hello, ""world"""');
    expect(body).toContain("Dizzy,whoa… too fast!!");
  });
});
