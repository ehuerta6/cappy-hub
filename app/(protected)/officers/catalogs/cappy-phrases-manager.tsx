"use client";

import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ConfirmationDialog } from "@/components/confirmation-dialog";
import { ExportCsvButton } from "@/components/export-csv-button";
import {
  ActionFeedback,
  Badge,
  FieldError,
  SectionHeading,
} from "@/components/ui";
import { AcademicPeriodWriteContextField } from "@/components/academic-period-selector";
import { emitToast } from "@/components/toast-region";
import { initialFormActionState, submittedValue } from "@/lib/form-feedback";
import {
  CAPPY_PHRASE_GROUP_LABELS,
  previewAddPhrases,
  previewEditAllPhrases,
  type BulkPhrasePreview,
  type CappyPhraseGroup,
  type CappyPhraseRecord,
} from "@/lib/cappy-phrases";
import { changeCappyPhrase, saveCappyPhraseBatch } from "./actions";

type CappyPhrasesManagerProps = {
  records: CappyPhraseRecord[];
  groupVersions: Record<CappyPhraseGroup, number>;
  status: "active" | "deleted";
  readOnly?: boolean;
};

function PhraseRowActions({
  record,
  deleted,
  revision,
}: {
  revision: number;
  record: CappyPhraseRecord;
  deleted: boolean;
}) {
  const [state, action, pending] = useActionState(
    changeCappyPhrase,
    initialFormActionState,
  );
  useEffect(() => {
    if (state.success) emitToast(state.success, "success");
  }, [state.success]);

  return (
    <form action={action} className="catalog-action-form">
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="group" value={record.phrase_group} />
      <input type="hidden" name="expectedRevision" value={revision} />
      <input
        type="hidden"
        name="operation"
        value={deleted ? "restore" : "delete"}
      />
      <input type="hidden" name="id" value={record.id} />
      <input type="hidden" name="text" value={record.text} />
      {deleted ? (
        <button type="submit" disabled={pending} className="button-secondary">
          {pending ? "Restoring…" : "Restore"}
        </button>
      ) : (
        <ConfirmationDialog
          title="Delete Cappy phrase?"
          description="This hides the phrase from Cappy everywhere, including the login page. You can restore it anytime from Deleted values."
          triggerLabel="Delete"
          confirmLabel="Delete phrase"
          destructive
          pending={pending}
          triggerClassName="button-secondary button-danger"
          context={{
            label: "Phrase",
            fieldName: "text",
            values: { [record.text]: record.text },
            defaultValue: record.text,
          }}
        />
      )}
      <ActionFeedback state={state} />
    </form>
  );
}

function PhraseInlineEdit({
  record,
  revision,
}: {
  record: CappyPhraseRecord;
  revision: number;
}) {
  const [editRevision, setEditRevision] = useState(revision);
  const [state, action, pending] = useActionState(
    changeCappyPhrase,
    initialFormActionState,
  );
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const previousStateRef = useRef(state);
  const focusEditButtonRef = useRef(false);
  const fieldId = `cappy-phrase-edit-${record.id}`;
  const errorId = `${fieldId}-error`;

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  useEffect(() => {
    if (editing && previousStateRef.current !== state) {
      if (state.success) {
        emitToast(state.success, "success");
        focusEditButtonRef.current = true;
        window.setTimeout(() => setEditing(false), 0);
      } else if (state.error) {
        inputRef.current?.focus();
      }
    }
    previousStateRef.current = state;
  }, [editing, state]);

  useEffect(() => {
    if (!editing && focusEditButtonRef.current) {
      focusEditButtonRef.current = false;
      editButtonRef.current?.focus();
    }
  }, [editing]);

  if (!editing) {
    return (
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
        <span className="min-w-0 flex-1 wrap-anywhere text-sm text-foreground">
          {record.text}
        </span>
        <button
          ref={editButtonRef}
          type="button"
          className="button-secondary"
          onClick={() => {
            setEditRevision(revision);
            setEditing(true);
          }}
        >
          Edit
        </button>
        {state.success && <ActionFeedback state={state} />}
      </div>
    );
  }

  return (
    <form action={action} className="catalog-rename-form flex-1">
      <AcademicPeriodWriteContextField />
      <input type="hidden" name="group" value={record.phrase_group} />
      <input type="hidden" name="expectedRevision" value={editRevision} />
      <input type="hidden" name="operation" value="update" />
      <input type="hidden" name="id" value={record.id} />
      <label className="sr-only" htmlFor={fieldId}>
        Edit phrase
      </label>
      <input
        ref={inputRef}
        id={fieldId}
        name="text"
        className="row-start-1"
        required
        aria-invalid={Boolean(state.fieldErrors?.text)}
        aria-describedby={state.fieldErrors?.text ? errorId : undefined}
        defaultValue={
          state.error
            ? submittedValue(state.values, "text", record.text)
            : record.text
        }
        placeholder="Phrase text"
      />
      <button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </button>
      <button
        type="button"
        className="button-secondary"
        disabled={pending}
        onClick={() => {
          focusEditButtonRef.current = true;
          setEditing(false);
        }}
      >
        Cancel
      </button>
      <FieldError id={errorId}>{state.fieldErrors?.text}</FieldError>
      <ActionFeedback state={state} />
    </form>
  );
}

function PreviewList({
  title,
  items,
  tone,
  emptyLabel,
}: {
  title: string;
  items: readonly string[];
  tone: "green" | "amber" | "red" | "neutral";
  emptyLabel?: string;
}) {
  if (items.length === 0 && !emptyLabel) return null;
  return (
    <div className="space-y-1.5 rounded-md border border-border bg-surface-muted/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-secondary">
          {title}
        </span>
        <Badge tone={tone}>{items.length}</Badge>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-muted">{emptyLabel}</p>
      ) : (
        <ul className="max-h-44 space-y-1 overflow-y-auto pr-1 text-xs text-foreground">
          {items.map((item, idx) => (
            <li
              key={`${idx}-${item}`}
              className="wrap-anywhere rounded bg-surface px-2 py-1 ring-1 ring-border/70"
            >
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function CappyPhrasesManager({
  records,
  groupVersions,
  status,
  readOnly = false,
}: CappyPhrasesManagerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const writablePeriod = searchParams?.get("period") ?? "current";
  const [selectedGroup, setSelectedGroup] =
    useState<CappyPhraseGroup>("regular");
  const [filterQuery, setFilterQuery] = useState("");
  const [editorMode, setEditorMode] = useState<"add" | "edit_all" | null>(null);
  const [editorStep, setEditorStep] = useState<"draft" | "review">("draft");
  const [draftText, setDraftText] = useState("");
  const [reviewRevision, setReviewRevision] = useState<number | null>(null);
  const revision = groupVersions[selectedGroup];
  const [batchError, setBatchError] = useState("");
  const [isStaleConflict, setIsStaleConflict] = useState(false);
  const [isSavingBatch, startSaveTransition] = useTransition();

  const recordsByGroup = useMemo(() => {
    const regular: CappyPhraseRecord[] = [];
    const dizzy: CappyPhraseRecord[] = [];
    for (const record of records) {
      if (record.phrase_group === "dizzy") dizzy.push(record);
      else regular.push(record);
    }
    return { regular, dizzy };
  }, [records]);

  const groupRecords = recordsByGroup[selectedGroup];
  const groupTexts = useMemo(
    () => groupRecords.map((record) => record.text),
    [groupRecords],
  );

  const normalizedQuery = filterQuery.trim().toLowerCase();
  const visibleRecords = normalizedQuery
    ? groupRecords.filter((record) =>
        record.text.toLowerCase().includes(normalizedQuery),
      )
    : groupRecords;

  const preview: BulkPhrasePreview | null = useMemo(() => {
    if (!editorMode) return null;
    return editorMode === "add"
      ? previewAddPhrases(draftText, groupTexts)
      : previewEditAllPhrases(draftText, groupTexts);
  }, [draftText, editorMode, groupTexts]);

  function openEditor(mode: "add" | "edit_all") {
    setEditorMode(mode);
    setEditorStep("draft");
    setDraftText(mode === "add" ? "" : groupTexts.join("\n"));
    setBatchError("");
    setIsStaleConflict(false);
    setReviewRevision(null);
  }

  function closeEditor() {
    setEditorMode(null);
    setDraftText("");
  }

  const needsRefresh = isStaleConflict && revision === reviewRevision;
  const reviewChanged = editorStep === "review" && reviewRevision !== revision;

  function handleSaveBatch() {
    if (
      !editorMode ||
      isSavingBatch ||
      reviewRevision !== revision ||
      needsRefresh
    )
      return;
    setBatchError("");
    startSaveTransition(async () => {
      const result = await saveCappyPhraseBatch({
        mode: editorMode,
        group: selectedGroup,
        expectedRevision: reviewRevision,
        rawText: draftText,
        writablePeriod,
      });
      if (!result.ok) {
        setBatchError(result.error);
        setIsStaleConflict(Boolean(result.stale));
        if (result.stale) setEditorStep("draft");
        return;
      }
      emitToast(result.message, "success");
      closeEditor();
    });
  }

  const groupLabel = CAPPY_PHRASE_GROUP_LABELS[selectedGroup];
  const hasBatchChanges =
    preview !== null &&
    (preview.additions.length > 0 || preview.deletions.length > 0);

  return (
    <section className="catalog-manager space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading title="Cappy Phrases" id="catalog-category-heading" />
        <ExportCsvButton
          href="/api/exports/cappy-phrases"
          label="Export CSV"
          emptyMessage="No active Cappy phrases to export."
        />
      </div>

      <p
        role="note"
        className="rounded-md border border-warning-border bg-warning-bg px-3.5 py-2.5 text-sm text-warning"
      >
        Active phrases are shown everywhere Cappy appears, including the
        signed-out login page. Deleted phrases disappear on reload and can be
        restored from Deleted values.
      </p>

      {/* Group selector + bulk editor triggers */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Cappy phrase groups"
          className="inline-flex rounded-md border border-border bg-surface-muted/60 p-0.5"
        >
          {(["regular", "dizzy"] as const).map((group) => {
            const active = selectedGroup === group;
            const count = recordsByGroup[group].length;
            return (
              <button
                key={group}
                type="button"
                aria-pressed={active}
                disabled={editorMode !== null}
                onClick={() => {
                  setSelectedGroup(group);
                  setFilterQuery("");
                }}
                className={`!min-h-8 rounded px-3 py-1 text-sm font-medium transition-colors ${
                  active
                    ? "bg-surface text-foreground shadow-xs ring-1 ring-border"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {CAPPY_PHRASE_GROUP_LABELS[group]} ({count})
              </button>
            );
          })}
        </div>

        {status === "active" && !readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openEditor("add")}
              disabled={editorMode !== null}
            >
              Add phrases
            </button>
            <button
              type="button"
              className="button-secondary"
              onClick={() => openEditor("edit_all")}
              disabled={editorMode !== null}
            >
              Edit all
            </button>
          </div>
        )}
      </div>

      {/* Bulk Add / Edit All 2-step editor */}
      {editorMode && status === "active" && !readOnly && preview && (
        <div
          role="region"
          aria-label={
            editorMode === "add"
              ? `Add ${groupLabel} phrases`
              : `Edit all ${groupLabel} phrases`
          }
          className="space-y-3 rounded-lg border border-border-strong bg-surface p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <h3 className="text-base font-semibold text-foreground">
                {editorMode === "add"
                  ? `Add ${groupLabel} phrases`
                  : `Edit all ${groupLabel} phrases`}
              </h3>
              <p className="text-xs text-muted">
                {editorMode === "add"
                  ? "Paste one phrase per line. Commas and quotes stay part of the phrase. Existing entries stay untouched."
                  : `Showing all ${groupTexts.length} active ${groupLabel.toLowerCase()} phrases. Omitted lines move to Deleted values. Rewriting a line retires the old phrase and adds the new one. Reordering has no effect.`}
              </p>
            </div>
            <Badge tone="blue">{groupLabel}</Badge>
          </div>

          {(batchError || reviewChanged) && (
            <div
              role="alert"
              className="feedback-message feedback-error flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span>
                {reviewChanged
                  ? "The group changed. Go back and preview your draft again."
                  : isStaleConflict && !needsRefresh
                    ? "Latest phrases loaded. Review any removals before saving your draft."
                    : batchError}
              </span>
              {needsRefresh && (
                <button
                  type="button"
                  className="button-secondary"
                  disabled={isSavingBatch}
                  onClick={() => startSaveTransition(() => router.refresh())}
                >
                  Refresh latest phrases
                </button>
              )}
            </div>
          )}

          {editorStep === "draft" ? (
            <div className="space-y-3">
              <label className="sr-only" htmlFor="cappy-bulk-phrases-textarea">
                {editorMode === "add"
                  ? `New ${groupLabel} phrases, one per line`
                  : `All active ${groupLabel} phrases, one per line`}
              </label>
              <textarea
                id="cappy-bulk-phrases-textarea"
                rows={editorMode === "edit_all" ? 12 : 8}
                value={draftText}
                onChange={(event) => setDraftText(event.target.value)}
                placeholder={
                  editorMode === "add"
                    ? "Enter one phrase per line…\nCommas, quotes, and punctuation are preserved as typed."
                    : "One active phrase per line…"
                }
                className="w-full font-mono text-sm"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted">
                  {preview.additions.length} to add
                  {editorMode === "edit_all"
                    ? ` · ${preview.deletions.length} to remove · ${preview.unchanged.length} unchanged`
                    : ""}
                  {preview.skippedDuplicates.length > 0
                    ? ` · ${preview.skippedDuplicates.length} duplicate${preview.skippedDuplicates.length === 1 ? "" : "s"} skipped`
                    : ""}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={closeEditor}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={needsRefresh || isSavingBatch}
                    onClick={() => {
                      setReviewRevision(revision);
                      setBatchError("");
                      setIsStaleConflict(false);
                      setEditorStep("review");
                    }}
                  >
                    Preview changes
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-md border border-border bg-surface-muted/50 px-3 py-2">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                    Additions
                  </p>
                  <p className="text-lg font-semibold tabular-nums text-success">
                    +{preview.additions.length}
                  </p>
                </div>
                <div className="rounded-md border border-border bg-surface-muted/50 px-3 py-2">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                    Unchanged
                  </p>
                  <p className="text-lg font-semibold tabular-nums text-foreground">
                    {preview.unchanged.length}
                  </p>
                </div>
                <div className="rounded-md border border-border bg-surface-muted/50 px-3 py-2">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                    Skipped duplicates
                  </p>
                  <p className="text-lg font-semibold tabular-nums text-warning">
                    {preview.skippedDuplicates.length}
                  </p>
                </div>
                <div className="rounded-md border border-border bg-surface-muted/50 px-3 py-2">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                    Recoverable deletions
                  </p>
                  <p className="text-lg font-semibold tabular-nums text-danger">
                    {preview.deletions.length > 0
                      ? `-${preview.deletions.length}`
                      : "0"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <PreviewList
                  title="Phrases to add"
                  items={preview.additions}
                  tone="green"
                  emptyLabel="No new phrases to add."
                />
                {editorMode === "edit_all" && (
                  <PreviewList
                    title="Recoverable deletions (move to Deleted values)"
                    items={preview.deletions}
                    tone="red"
                    emptyLabel="No phrases will be removed."
                  />
                )}
                <PreviewList
                  title="Skipped duplicates"
                  items={preview.skippedDuplicates}
                  tone="amber"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <button
                  type="button"
                  className="button-secondary"
                  disabled={isSavingBatch}
                  onClick={() => setEditorStep("draft")}
                >
                  Back to edit
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="button-secondary"
                    disabled={isSavingBatch}
                    onClick={closeEditor}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={
                      isSavingBatch || reviewChanged || !hasBatchChanges
                    }
                    onClick={handleSaveBatch}
                  >
                    {isSavingBatch ? "Saving…" : "Save changes"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search filter */}
      {(groupRecords.length > 6 || filterQuery) && (
        <div className="max-w-sm">
          <input
            type="search"
            value={filterQuery}
            onChange={(event) => setFilterQuery(event.currentTarget.value)}
            placeholder={`Filter ${groupLabel.toLowerCase()} phrases…`}
            aria-label={`Filter ${groupLabel.toLowerCase()} phrases`}
            className="text-sm"
          />
        </div>
      )}

      {visibleRecords.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border-strong bg-surface px-6 py-8 text-center text-sm text-muted">
          {normalizedQuery
            ? `No ${groupLabel.toLowerCase()} phrases match “${filterQuery.trim()}”.`
            : `No ${status === "deleted" ? "deleted " : ""}${groupLabel.toLowerCase()} phrases yet.`}
        </p>
      ) : (
        <ul className="catalog-record-list">
          {visibleRecords.map((record) => {
            const deleted = !record.is_active;
            return (
              <li key={record.id} className="catalog-record-row">
                {readOnly || deleted ? (
                  <span className="min-w-0 flex-1 wrap-anywhere text-sm text-foreground">
                    {record.text}
                  </span>
                ) : (
                  <PhraseInlineEdit record={record} revision={revision} />
                )}
                {deleted && (
                  <span className="catalog-record-status">Deleted</span>
                )}
                {!readOnly && (
                  <PhraseRowActions
                    record={record}
                    deleted={deleted}
                    revision={revision}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
