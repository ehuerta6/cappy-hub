import * as zod from "zod";
import {
  positiveSafeIntegerStringSchema,
  requiredTrimmedStringSchema,
} from "@/lib/validation";

const catalogNameSchema = zod.enum(
  ["position", "branch", "event_type", "task_type"],
  {
    error: "Invalid catalog operation",
  },
);
const catalogColorSchema = zod.string().regex(/^#[0-9A-Fa-f]{6}$/, {
  message: "Enter a 6-digit HEX color",
});

export const catalogMutationInputSchema = zod.discriminatedUnion(
  "operation",
  [
    zod.object({
      catalog: catalogNameSchema,
      operation: zod.literal("create"),
      name: requiredTrimmedStringSchema("Name is required").transform((name) =>
        name.trim(),
      ),
      color: catalogColorSchema.optional(),
    }),
    zod.object({
      catalog: catalogNameSchema,
      operation: zod.literal("rename"),
      id: positiveSafeIntegerStringSchema("Invalid catalog record"),
      name: requiredTrimmedStringSchema("Name is required").transform((name) =>
        name.trim(),
      ),
    }),
    zod.object({
      catalog: catalogNameSchema,
      operation: zod.literal("color"),
      id: positiveSafeIntegerStringSchema("Invalid catalog record"),
      color: catalogColorSchema,
    }),
    zod.object({
      catalog: catalogNameSchema,
      operation: zod.literal("delete"),
      id: positiveSafeIntegerStringSchema("Invalid catalog record"),
    }),
    zod.object({
      catalog: catalogNameSchema,
      operation: zod.enum(["retire", "reactivate", "restore"]),
      id: positiveSafeIntegerStringSchema("Invalid catalog record"),
    }),
  ],
  { error: "Invalid catalog operation" },
);

export const eventLocationMutationInputSchema = zod.discriminatedUnion(
  "operation",
  [
    zod.object({
      operation: zod.literal("create"),
      name: requiredTrimmedStringSchema("Location is required").trim(),
    }),
    zod.object({
      operation: zod.literal("rename"),
      id: positiveSafeIntegerStringSchema("Invalid location"),
      name: requiredTrimmedStringSchema("Location is required").trim(),
    }),
    zod.object({
      operation: zod.enum(["delete", "restore"]),
      id: positiveSafeIntegerStringSchema("Invalid location"),
    }),
  ],
  { error: "Invalid location operation" },
);

export const cappyPhraseGroupSchema = zod.enum(["regular", "dizzy"], {
  error: "Choose Regular or Dizzy",
});

export const cappyPhraseSnapshotSchema = zod
  .array(
    zod.object({
      phrase_group: cappyPhraseGroupSchema,
      revision: zod.number().int().positive(),
      phrases: zod.array(
        zod.object({ id: zod.number().int().positive(), text: zod.string() }),
      ),
    }),
  )
  .length(2);

export const cappyPhraseMutationInputSchema = zod
  .object({
    operation: zod.enum(["update", "delete", "restore"]),
    id: positiveSafeIntegerStringSchema("Invalid phrase"),
    group: cappyPhraseGroupSchema,
    expectedRevision: positiveSafeIntegerStringSchema("Refresh the catalog"),
    text: zod.string().trim(),
  })
  .refine(
    ({ operation, text }) =>
      operation !== "update" || (text.length > 0 && !/[\r\n]/.test(text)),
    {
      path: ["text"],
      message: "Enter one non-empty phrase",
    },
  );

export const cappyPhraseBatchInputSchema = zod.object({
  mode: zod.enum(["add", "edit_all"]),
  group: cappyPhraseGroupSchema,
  expectedRevision: zod.number().int().positive(),
  rawText: zod.string(),
});
