"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FormMessage, fieldLabelClassName } from "@/components/ui";
import { submitMemberCheckIn } from "./actions";

export default function MemberCheckInForm({ token }: { token: string }) {
  const router = useRouter();
  const nameId = useId();
  const emailId = useId();
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const busy = isPending || redirecting;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const formData = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      const result = await submitMemberCheckIn(formData);
      if (result.ok) {
        setRedirecting(true);
        router.replace(`/check-in/${token}/confirmed?role=member`);
      } else {
        setError("Check-in could not be saved. Please try again.");
      }
    });
  }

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
          {redirecting
            ? "Redirecting…"
            : isPending
              ? "Saving check-in…"
              : "Check in"}
        </button>
      </form>
    </section>
  );
}
