"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { recoveryActionClassName } from "@/components/recovery-surface";
import type { Route } from "next";

const LOCAL_PASSWORD = "CappyLocal123!";
const LOCAL_ACCOUNTS = [
  { label: "Admin", email: "admin@cappy.test" },
  { label: "President", email: "president@cappy.test" },
  { label: "Intro Lead", email: "intro-lead@cappy.test" },
  { label: "Multi Branch Lead", email: "multi-lead@cappy.test" },
  { label: "Officer", email: "officer@cappy.test" },
  { label: "Inactive Officer", email: "inactive@cappy.test" },
] as const;

export default function GoogleSignIn({ returnTo }: { returnTo?: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  let isLocal = false;
  try {
    const hostname = new URL(supabaseUrl).hostname;
    const ipv4 = hostname.split(".").map(Number);
    const isPrivateIpv4 =
      ipv4.length === 4 &&
      ipv4.every(
        (part) => Number.isInteger(part) && part >= 0 && part <= 255,
      ) &&
      (ipv4[0] === 10 ||
        (ipv4[0] === 192 && ipv4[1] === 168) ||
        (ipv4[0] === 172 && ipv4[1] >= 16 && ipv4[1] <= 31));
    isLocal =
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      isPrivateIpv4;
  } catch {
    isLocal = false;
  }

  async function signInWithGoogle() {
    setBusy("google");
    setError("");
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`,
      },
    });
    if (error) {
      setError("Google sign-in could not start. Please try again.");
      setBusy("");
    }
  }

  async function signInLocally(email: string) {
    setBusy(email);
    setError("");

    const { error } = await createClient().auth.signInWithPassword({
      email,
      password: LOCAL_PASSWORD,
    });

    if (error) {
      setError("Local sign-in could not be completed. Please try again.");
      setBusy("");
      return;
    }

    router.push((returnTo ?? "/") as Route);
    router.refresh();
  }

  return (
    <div className="mt-6">
      {isLocal ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">Local development accounts</p>
          <div className="grid grid-cols-2 gap-2">
            {LOCAL_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                disabled={Boolean(busy)}
                onClick={() => signInLocally(account.email)}
                className="inline-flex min-h-11 w-full items-center justify-center break-words rounded-md border border-border-strong bg-surface-muted px-3 py-2 text-center text-sm font-medium text-foreground hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy === account.email ? "Signing in..." : account.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={signInWithGoogle}
          className={`${recoveryActionClassName} disabled:cursor-not-allowed disabled:opacity-50`}
        >
          {busy === "google" ? "Signing in..." : "Continue with Google"}
        </button>
      )}

      {error && (
        <p role="alert" className="mt-3 break-words text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
