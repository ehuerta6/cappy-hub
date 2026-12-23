"use client";

import { useId, useState, useTransition } from "react";
import { CheckCircle2 } from "lucide-react";
import { FormMessage, fieldLabelClassName } from "@/components/ui";
import { submitMemberCheckIn } from "./actions";

export default function MemberCheckInForm({ token }: { token: string }) {
  const nameId = useId();
  const emailId = useId();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      const result = await submitMemberCheckIn(formData);
      if (result.ok) {
        setSaved(true);
      } else {
        setError("Check-in could not be saved. Please try again.");
      }
    });
  }

  if (saved) {
    return (
      <section
        role="status"
        className="space-y-4 rounded-lg border border-success-border bg-surface p-5"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2
            aria-hidden="true"
            size={22}
            className="mt-0.5 shrink-0 text-success"
          />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              Check-in saved
            </h2>
            <p className="text-sm text-secondary">
              Your attendance has been recorded for this Event. You can close
              this page.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setSaved(false);
            setError("");
          }}
          className="button-secondary inline-flex min-h-11 w-full items-center justify-center rounded-md border px-3.5 py-2 text-sm font-medium sm:w-auto lg:min-h-0"
        >
          Check in another person
        </button>
      </section>
    );
  }

  return (
    <section
      aria-label="Member check-in"
      className="space-y-4 rounded-lg border border-border bg-surface p-5"
    >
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
            disabled={isPending}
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
            disabled={isPending}
            className="min-h-11 w-full rounded-md border border-border bg-surface-muted/50 px-3 py-2 text-sm text-foreground placeholder:text-muted"
          />
        </div>

        {error && <FormMessage kind="error">{error}</FormMessage>}

        <button
          className="button-primary min-h-11 w-full rounded-md px-4 py-2.5 text-sm font-medium disabled:opacity-60"
          type="submit"
          disabled={isPending}
          aria-busy={isPending}
        >
          {isPending ? "Saving check-in…" : "Check in"}
        </button>
      </form>
    </section>
  );
}
