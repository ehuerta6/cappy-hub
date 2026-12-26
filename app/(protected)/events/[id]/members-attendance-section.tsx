"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Search, UserPlus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { formatDateTime } from "@/lib/presentation";
import { CappyEmptyState } from "@/components/mascot/cappy-mascot";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { ExportCsvButton } from "@/components/ui/export-csv-button";
import { emitToast } from "@/components/ui/toast-region";
import {
  FormMessage,
  SectionHeading,
  TableFrame,
  buttonClassName,
  fieldLabelClassName,
} from "@/components/ui";

type Member = {
  id: number;
  full_name: string;
  email: string;
  checked_in_at: string;
};

export default function MembersAttendanceSection({
  eventId,
  count,
  members,
  canView,
  canEdit,
}: {
  eventId: number;
  count: number;
  members: Member[];
  canView: boolean;
  canEdit: boolean;
}) {
  const router = useRouter();
  const nameInputId = useId();
  const emailInputId = useId();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [savingEditId, setSavingEditId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  async function createMember(formEvent: React.FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (creating) return;
    setError("");
    setCreating(true);
    const { error: rpcError } = await createClient().rpc("save_event_member", {
      p_event_id: eventId,
      p_full_name: name.trim(),
      p_email: email.trim(),
    });
    setCreating(false);
    if (rpcError) {
      setError("Could not save the Member check-in. Please check the details.");
    } else {
      setName("");
      setEmail("");
      emitToast("Member check-in added");
      router.refresh();
    }
  }

  function startEditing(member: Member) {
    setError("");
    setEditingId(member.id);
    setEditName(member.full_name);
    setEditEmail(member.email);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditName("");
    setEditEmail("");
  }

  async function saveEdit(
    formEvent: React.FormEvent<HTMLFormElement>,
    memberId: number,
  ) {
    formEvent.preventDefault();
    if (savingEditId !== null) return;
    setError("");
    setSavingEditId(memberId);
    const { error: rpcError } = await createClient().rpc("save_event_member", {
      p_event_id: eventId,
      p_full_name: editName.trim(),
      p_email: editEmail.trim(),
      p_member_id: memberId,
    });
    setSavingEditId(null);
    if (rpcError) {
      setError("Could not update the Member check-in.");
    } else {
      cancelEditing();
      emitToast("Member check-in updated");
      router.refresh();
    }
  }

  async function remove(member: Member) {
    if (deletingId !== null) return;
    setError("");
    setDeletingId(member.id);
    const { error: rpcError } = await createClient().rpc(
      "delete_event_member",
      {
        p_event_id: eventId,
        p_member_id: member.id,
      },
    );
    setDeletingId(null);
    if (rpcError) {
      setError("Could not delete the Member check-in.");
    } else {
      if (editingId === member.id) cancelEditing();
      emitToast("Member check-in removed");
      router.refresh();
    }
  }

  const trimmedSearch = search.trim().toLocaleLowerCase();
  const visibleMembers = members.filter((member) =>
    `${member.full_name} ${member.email}`
      .toLocaleLowerCase()
      .includes(trimmedSearch),
  );

  return (
    <section
      aria-label="Members attendance"
      className="space-y-4 rounded-lg border border-border bg-surface p-5 [&>.section-heading:first-child]:mt-0"
    >
      <SectionHeading
        title={`Members present (${count})`}
        description={
          canView
            ? "Accountless check-ins recorded for this Event."
            : "Only Leads, VPs, President, and Admins can view individual Member records."
        }
        action={
          canView ? (
            <ExportCsvButton
              href={`/api/exports/events/${eventId}/attendance`}
              label="Export Attendance CSV"
              emptyMessage="No attendance records to export for this Event."
            />
          ) : undefined
        }
      />

      {error && <FormMessage kind="error">{error}</FormMessage>}

      {canView && (
        <div className="space-y-4">
          {canEdit && (
            <form
              className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface-muted/35 p-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
              onSubmit={(event) => void createMember(event)}
            >
              <div className="space-y-1">
                <label htmlFor={nameInputId} className={fieldLabelClassName}>
                  Full name
                </label>
                <input
                  id={nameInputId}
                  required
                  aria-label="Member name"
                  placeholder="Ada Lovelace"
                  value={name}
                  disabled={creating}
                  onChange={(event) => setName(event.target.value)}
                  className="min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor={emailInputId} className={fieldLabelClassName}>
                  Email
                </label>
                <input
                  id={emailInputId}
                  required
                  type="email"
                  aria-label="Member email"
                  placeholder="member@example.com"
                  value={email}
                  disabled={creating}
                  onChange={(event) => setEmail(event.target.value)}
                  className="min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted"
                />
              </div>
              <button
                className={buttonClassName({
                  variant: "primary",
                  className: "min-h-10 gap-1.5 px-3.5 disabled:opacity-60",
                })}
                type="submit"
                disabled={creating}
                aria-busy={creating}
              >
                <UserPlus aria-hidden="true" size={15} />
                <span>{creating ? "Adding…" : "Add Member"}</span>
              </button>
            </form>
          )}

          {members.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative w-full max-w-xs">
                <Search
                  aria-hidden="true"
                  size={14}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
                />
                <input
                  type="search"
                  aria-label="Search Members"
                  placeholder="Search Members by name or email"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="min-h-9 w-full rounded-md border border-border bg-surface py-1.5 pl-8 pr-7 text-sm text-foreground placeholder:text-muted"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Clear Member search"
                    onClick={() => setSearch("")}
                    className="absolute right-2 top-1/2 inline-flex h-6 min-h-0 w-6 -translate-y-1/2 items-center justify-center rounded border-0 bg-transparent p-0 text-muted hover:bg-hover hover:text-foreground"
                  >
                    <X aria-hidden="true" size={12} />
                  </button>
                )}
              </div>
              {trimmedSearch && (
                <p className="text-xs tabular-nums text-muted">
                  Showing {visibleMembers.length} of {members.length}
                </p>
              )}
            </div>
          )}

          {members.length === 0 ? (
            <CappyEmptyState
              scene="ticket"
              compact
              title="No Members have checked in yet."
              description={
                canEdit
                  ? "Share the Event QR code so Members can check in without an account, or add them manually above."
                  : "Share the Event QR code so Members can check in without an account."
              }
            />
          ) : visibleMembers.length === 0 ? (
            <CappyEmptyState
              scene="detective"
              compact
              title="No matching Members."
              action={
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className={buttonClassName({
                    variant: "secondary",
                    className: "min-h-8 px-3 py-1 text-xs",
                  })}
                >
                  Clear search
                </button>
              }
            />
          ) : (
            <TableFrame compact label="Member check-ins">
              <table className="min-w-full">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Checked in</th>
                    {canEdit && <th scope="col">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {visibleMembers.map((member) => {
                    const isEditing = editingId === member.id;
                    const isSaving = savingEditId === member.id;
                    const isDeleting = deletingId === member.id;

                    if (isEditing) {
                      return (
                        <tr key={member.id}>
                          <td colSpan={canEdit ? 4 : 3}>
                            <form
                              className="grid grid-cols-1 gap-2.5 py-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center"
                              onSubmit={(event) =>
                                void saveEdit(event, member.id)
                              }
                              onKeyDown={(event) => {
                                if (event.key === "Escape") cancelEditing();
                              }}
                            >
                              <input
                                required
                                aria-label="Edit Member name"
                                value={editName}
                                disabled={isSaving}
                                onChange={(event) =>
                                  setEditName(event.target.value)
                                }
                                className="min-h-9 w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-foreground"
                              />
                              <input
                                required
                                type="email"
                                aria-label="Edit Member email"
                                value={editEmail}
                                disabled={isSaving}
                                onChange={(event) =>
                                  setEditEmail(event.target.value)
                                }
                                className="min-h-9 w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-foreground"
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="submit"
                                  disabled={isSaving}
                                  aria-busy={isSaving}
                                  className={buttonClassName({
                                    variant: "primary",
                                    className:
                                      "min-h-9 px-3 py-1.5 text-xs disabled:opacity-60",
                                  })}
                                >
                                  {isSaving ? "Saving…" : "Save"}
                                </button>
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={cancelEditing}
                                  className={buttonClassName({
                                    variant: "secondary",
                                    className: "min-h-9 px-3 py-1.5 text-xs",
                                  })}
                                >
                                  Cancel
                                </button>
                              </div>
                            </form>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={member.id}>
                        <td className="font-medium text-foreground">
                          {member.full_name}
                        </td>
                        <td className="break-all text-secondary">
                          {member.email}
                        </td>
                        <td className="whitespace-nowrap tabular-nums text-muted">
                          {formatDateTime(member.checked_in_at)}
                        </td>
                        {canEdit && (
                          <td>
                            <div className="segmented-control segmented-control--wrap">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => startEditing(member)}
                                className="compact-action-button compact-action-button--option gap-1"
                              >
                                <Pencil aria-hidden="true" size={12} />
                                <span>Edit</span>
                              </button>
                              <ConfirmationDialog
                                title="Delete Member check-in?"
                                description={`Remove ${member.full_name} (${member.email}) from this Event's attendance record? This does not affect Officer participation or Points.`}
                                triggerLabel={
                                  isDeleting ? "Deleting…" : "Delete"
                                }
                                confirmLabel="Delete"
                                destructive
                                pending={isDeleting}
                                triggerClassName="compact-action-button compact-action-button--remove"
                                onConfirm={() => void remove(member)}
                              />
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableFrame>
          )}
        </div>
      )}
    </section>
  );
}
