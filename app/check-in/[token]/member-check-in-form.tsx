"use client";

import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { CappyMascot } from "@/components/cappy-mascot";
import { FormMessage, fieldLabelClassName } from "@/components/ui";
import { submitMemberCheckIn } from "./actions";

export default function MemberCheckInForm({ token }: { token: string }) {
  const nameId = useId();
  const emailId = useId();
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const busy = isPending || confirmed;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const formData = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      const result = await submitMemberCheckIn(formData);
      if (result.ok) {
        setConfirmed(true);
      } else {
        setError("Check-in could not be saved. Please try again.");
      }
    });
  }

  if (confirmed) return <CheckInConfirmation />;

  return (
    <section aria-label="Member check-in" className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">
          Member check-in
        </h2>
        <p className="text-sm text-muted">
          Enter your name and email to record your attendance for this Event. No
          account is required.
        </p>
      </div>

      <form className="space-y-4" onSubmit={handleSubmit}>
        <input type="hidden" name="token" value={token} />

        <div className="space-y-1.5">
          <label htmlFor={nameId} className={fieldLabelClassName}>
            Full name
          </label>
          <input
            id={nameId}
            required
            name="full_name"
            autoComplete="name"
            placeholder="Your full name"
            disabled={busy}
            className="min-h-11 w-full rounded-md border border-border bg-surface-muted/50 px-3 py-2 text-sm text-foreground placeholder:text-muted"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={emailId} className={fieldLabelClassName}>
            Email
          </label>
          <input
            id={emailId}
            required
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            disabled={busy}
            className="min-h-11 w-full rounded-md border border-border bg-surface-muted/50 px-3 py-2 text-sm text-foreground placeholder:text-muted"
          />
        </div>

        {error && <FormMessage kind="error">{error}</FormMessage>}

        <button
          className="button-primary min-h-11 w-full rounded-md px-4 py-2.5 text-sm font-medium disabled:opacity-60"
          type="submit"
          disabled={busy}
          aria-busy={busy}
        >
          {isPending ? "Saving check-in…" : "Check in"}
        </button>
      </form>
    </section>
  );
}

export function CheckInConfirmation({
  eventId,
  cleared: isCleared = false,
}: {
  eventId?: number;
  cleared?: boolean;
}) {
  const isOfficer = eventId !== undefined;
  const heading = isCleared ? "Attendance updated" : "You're checked in!";
  const subtitle = isCleared
    ? "Your shift attendance has been recorded as not attended. You can close this page."
    : isOfficer
      ? "Your Officer attendance has been recorded for this Event. You can close this page."
      : "Your attendance has been recorded for this Event. You can close this page.";

  return (
    <div className="space-y-5">
      <section
        role="status"
        className="flex flex-col items-center gap-3 text-center"
      >
        <CappyMascot scene={isCleared ? "zen" : "party"} height={96} priority />
        <div className="space-y-1.5">
          <h2 className="inline-flex items-center justify-center gap-2 text-lg font-semibold tracking-tight text-foreground">
            <CheckCircle2
              aria-hidden="true"
              size={20}
              className="shrink-0 text-success"
            />
            <span>{heading}</span>
          </h2>
          <p className="text-sm text-secondary">{subtitle}</p>
        </div>
      </section>

      <div className="flex flex-col gap-2 border-t border-border pt-4">
        {isOfficer && (
          <Link
            href={`/events/${eventId}`}
            className="button-primary inline-flex min-h-11 w-full items-center justify-center rounded-md px-4 py-2.5 text-sm font-medium"
          >
            Open Event in Cappy Hub
          </Link>
        )}
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="button-secondary inline-flex min-h-11 w-full items-center justify-center rounded-md border px-4 py-2.5 text-sm font-medium"
        >
          {isOfficer ? "Change shifts or signup" : "Check in another person"}
        </button>
      </div>
    </div>
  );
}
