"use server";

import { getAuthorizationContext, isAdmin } from "@/lib/authorization";
import { mutationError } from "@/lib/mutation-error";
import {
  formFailure,
  validationFailure,
  type FormActionState,
} from "@/lib/form-feedback";
import { createClient } from "@/lib/supabase/server";
import { revalidateCatalogPaths } from "@/lib/revalidation";
import {
  cappyPhraseBatchInputSchema,
  cappyPhraseMutationInputSchema,
  catalogMutationInputSchema,
  eventLocationMutationInputSchema,
} from "./validation";
import {
  parseBulkPhraseLines,
  type CappyPhraseGroup,
} from "@/lib/cappy-phrases";

export async function changeCatalog(
  _previous: FormActionState,
  formData: FormData,
) {
  const actor = await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: formData.get("writable_period"),
  });
  if (!isAdmin(actor)) return formFailure("Admin required", formData, ["name"]);

  const rawCatalogMutationInput = {
    catalog: formData.get("catalog") ?? "",
    operation: formData.get("operation") ?? "",
    id: formData.get("id") ?? "",
    name: formData.get("name") ?? "",
    color: formData.get("color") ?? undefined,
  };
  const isLocation = rawCatalogMutationInput.catalog === "event_location";
  let validatedLocationMutation: ReturnType<
    typeof eventLocationMutationInputSchema.parse
  > | null = null;
  let validatedCatalogMutation: ReturnType<
    typeof catalogMutationInputSchema.parse
  > | null = null;
  if (isLocation) {
    const validationResult = eventLocationMutationInputSchema.safeParse(
      rawCatalogMutationInput,
    );
    if (!validationResult.success)
      return validationFailure(validationResult.error, formData, ["name"]);
    validatedLocationMutation = validationResult.data;
  } else {
    const validationResult = catalogMutationInputSchema.safeParse(
      rawCatalogMutationInput,
    );
    if (!validationResult.success)
      return validationFailure(validationResult.error, formData, ["name"]);
    validatedCatalogMutation = validationResult.data;
  }

  if (
    validatedCatalogMutation?.operation === "color" &&
    validatedCatalogMutation.catalog === "position"
  ) {
    return formFailure("Colors are not supported for Positions", formData, [
      "color",
    ]);
  }

  const supabase = await createClient();
  let mutationErrorResponse;
  if (validatedLocationMutation) {
    if (validatedLocationMutation.operation === "create") {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "create_event_location",
        { p_name: validatedLocationMutation.name },
      ));
    } else if (validatedLocationMutation.operation === "rename") {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "rename_event_location",
        {
          p_id: validatedLocationMutation.id,
          p_name: validatedLocationMutation.name,
        },
      ));
    } else if (validatedLocationMutation.operation === "restore") {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "restore_event_location",
        { p_id: validatedLocationMutation.id },
      ));
    } else {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "delete_event_location",
        { p_id: validatedLocationMutation.id },
      ));
    }
  } else if (
    validatedCatalogMutation?.operation === "create" &&
    validatedCatalogMutation.catalog !== "position"
  ) {
    ({ error: mutationErrorResponse } = await supabase.rpc(
      "create_colored_catalog_value",
      {
        p_catalog: validatedCatalogMutation.catalog,
        p_name: validatedCatalogMutation.name,
        p_color: validatedCatalogMutation.color ?? "#64748b",
      },
    ));
  } else if (validatedCatalogMutation?.operation === "color") {
    ({ error: mutationErrorResponse } = await supabase.rpc(
      "set_catalog_color",
      {
        p_catalog: validatedCatalogMutation.catalog,
        p_id: validatedCatalogMutation.id,
        p_color: validatedCatalogMutation.color,
      },
    ));
  } else if (validatedCatalogMutation?.catalog === "task_type") {
    if (validatedCatalogMutation.operation === "create") {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "create_task_type",
        { p_name: validatedCatalogMutation.name },
      ));
    } else if (validatedCatalogMutation.operation === "rename") {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "rename_task_type",
        {
          p_id: validatedCatalogMutation.id,
          p_name: validatedCatalogMutation.name,
        },
      ));
    } else if (validatedCatalogMutation.operation === "restore") {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "restore_task_type",
        { p_id: validatedCatalogMutation.id },
      ));
    } else {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "delete_task_type",
        { p_id: validatedCatalogMutation.id },
      ));
    }
  } else if (validatedCatalogMutation?.catalog === "event_type") {
    if (validatedCatalogMutation.operation === "create") {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "create_event_type",
        { p_name: validatedCatalogMutation.name },
      ));
    } else if (validatedCatalogMutation.operation === "rename") {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "rename_event_type",
        {
          p_id: validatedCatalogMutation.id,
          p_name: validatedCatalogMutation.name,
        },
      ));
    } else if (
      validatedCatalogMutation.operation === "restore" ||
      validatedCatalogMutation.operation === "reactivate"
    ) {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "restore_event_type",
        { p_id: validatedCatalogMutation.id },
      ));
    } else {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "delete_event_type",
        { p_id: validatedCatalogMutation.id },
      ));
    }
  } else if (validatedCatalogMutation?.catalog === "position") {
    if (validatedCatalogMutation.operation === "create") {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "create_position",
        {
          p_name: validatedCatalogMutation.name,
        },
      ));
    } else if (validatedCatalogMutation.operation === "rename") {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "rename_position",
        {
          p_id: validatedCatalogMutation.id,
          p_name: validatedCatalogMutation.name,
        },
      ));
    } else if (validatedCatalogMutation.operation === "delete") {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "delete_position",
        {
          p_id: validatedCatalogMutation.id,
        },
      ));
    } else if (validatedCatalogMutation.operation === "restore") {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "restore_position",
        { p_id: validatedCatalogMutation.id },
      ));
    } else {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "set_position_active",
        {
          p_id: validatedCatalogMutation.id,
          p_is_active: validatedCatalogMutation.operation === "reactivate",
        },
      ));
    }
  } else {
    const branchMutation = validatedCatalogMutation!;
    if (branchMutation.operation === "create") {
      ({ error: mutationErrorResponse } = await supabase.rpc("create_branch", {
        p_name: branchMutation.name,
      }));
    } else if (branchMutation.operation === "rename") {
      ({ error: mutationErrorResponse } = await supabase.rpc("rename_branch", {
        p_id: branchMutation.id,
        p_name: branchMutation.name,
      }));
    } else if (branchMutation.operation === "delete") {
      ({ error: mutationErrorResponse } = await supabase.rpc("delete_branch", {
        p_id: branchMutation.id,
      }));
    } else if (branchMutation.operation === "restore") {
      ({ error: mutationErrorResponse } = await supabase.rpc("restore_branch", {
        p_id: branchMutation.id,
      }));
    } else {
      ({ error: mutationErrorResponse } = await supabase.rpc(
        "set_branch_active",
        {
          p_id: branchMutation.id,
          p_is_active: branchMutation.operation === "reactivate",
        },
      ));
    }
  }
  if (mutationErrorResponse)
    return formFailure(
      mutationErrorResponse.code === "23505"
        ? "A record with this name already exists"
        : mutationError(mutationErrorResponse.message),
      formData,
      ["name"],
    );
  revalidateCatalogPaths();
  const subject = validatedLocationMutation
    ? "Event location"
    : validatedCatalogMutation?.catalog === "branch"
      ? "Branch"
      : validatedCatalogMutation?.catalog === "event_type"
        ? "Event type"
        : validatedCatalogMutation?.catalog === "task_type"
          ? "Task type"
          : "Position";
  const operation =
    validatedLocationMutation?.operation ?? validatedCatalogMutation?.operation;
  const verb =
    operation === "create"
      ? "added"
      : operation === "rename"
        ? "updated"
        : operation === "delete"
          ? "removed"
          : operation === "restore"
            ? "restored"
            : operation === "color"
              ? "color updated"
              : operation === "retire"
                ? "retired"
                : "reactivated";
  return { error: "", success: `${subject} ${verb}` };
}

export async function changeCappyPhrase(
  _previous: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const actor = await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: formData.get("writable_period"),
  });
  if (!isAdmin(actor)) {
    return formFailure("Admin required", formData, ["text"]);
  }

  const parsed = cappyPhraseMutationInputSchema.safeParse({
    operation: formData.get("operation"),
    id: formData.get("id"),
    group: formData.get("group"),
    expectedRevision: formData.get("expectedRevision"),
    text: formData.get("text") ?? "",
  });
  if (!parsed.success)
    return validationFailure(parsed.error, formData, ["text"]);

  const { operation, id, group, expectedRevision, text } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("change_cappy_phrase", {
    p_id: id,
    p_group: group,
    p_expected_revision: expectedRevision,
    p_operation: operation,
    p_text: text,
  });

  if (error) {
    return formFailure(
      error.code === "23505"
        ? "An active phrase with this text already exists in this group"
        : error.code === "40001"
          ? "The group changed. Refresh the catalog and review the latest phrases."
          : mutationError(error.message),
      formData,
      ["text"],
    );
  }

  revalidateCatalogPaths();
  return { error: "", success: `Cappy phrase ${operation}d` };
}

export async function saveCappyPhraseBatch(input: {
  mode: "add" | "edit_all";
  group: CappyPhraseGroup;
  expectedRevision: number;
  rawText: string;
  writablePeriod: string;
}): Promise<
  { ok: true; message: string } | { ok: false; error: string; stale?: boolean }
> {
  const actor = await getAuthorizationContext({
    enforceWritablePeriod: true,
    periodContext: input?.writablePeriod,
  });
  if (!isAdmin(actor)) return { ok: false, error: "Admin required" };

  const parsed = cappyPhraseBatchInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid phrase batch",
    };
  }
  const { mode, group, expectedRevision, rawText } = parsed.data;
  const { lines } = parseBulkPhraseLines(rawText);
  if (mode === "add" && lines.length === 0) {
    return { ok: false, error: "Enter at least one phrase to add" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_cappy_phrase_batch", {
    p_group: group,
    p_mode: mode,
    p_phrases: lines,
    p_expected_revision: expectedRevision,
  });
  if (error?.code === "40001") {
    return {
      ok: false,
      stale: true,
      error:
        "Another Admin updated this group. Your draft is preserved. Refresh the phrases and review your changes again.",
    };
  }
  if (error || !data?.[0]) {
    return {
      ok: false,
      error: error
        ? mutationError(error.message)
        : "Could not confirm the saved phrases",
    };
  }

  revalidateCatalogPaths();
  const { added, removed } = data[0];
  return {
    ok: true,
    message: `Cappy phrases saved (${added} added, ${removed} deleted)`,
  };
}
