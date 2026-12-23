"use client";

import { useEffect, useRef, useState } from "react";
import { CappyMascot } from "./cappy-mascot";
import { emitToast } from "@/components/ui/toast-region";

const KONAMI_SEQUENCE = [
  "arrowup",
  "arrowup",
  "arrowdown",
  "arrowdown",
  "arrowleft",
  "arrowright",
  "arrowleft",
  "arrowright",
  "b",
  "a",
] as const;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export default function CappyEasterEggs() {
  const [isOffline, setIsOffline] = useState(false);
  const progressRef = useRef(0);

  useEffect(() => {
    const syncOnlineState = () => {
      setIsOffline(!window.navigator.onLine);
    };
    const frame = window.requestAnimationFrame(syncOnlineState);
    window.addEventListener("online", syncOnlineState);
    window.addEventListener("offline", syncOnlineState);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("online", syncOnlineState);
      window.removeEventListener("offline", syncOnlineState);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      const key = event.key.toLowerCase();
      const expected = KONAMI_SEQUENCE[progressRef.current];
      if (key === expected) {
        progressRef.current += 1;
        if (progressRef.current === KONAMI_SEQUENCE.length) {
          progressRef.current = 0;
          emitToast("Secret Wizard Cappy unlocked! +9999 aura", "success", {
            celebrate: true,
            mascot: "wizard",
          });
        }
      } else {
        progressRef.current = key === KONAMI_SEQUENCE[0] ? 1 : 0;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-4 z-50 flex w-fit max-w-xs items-center gap-3 rounded-lg border border-warning-border bg-surface/95 px-3.5 py-2.5 text-xs text-foreground shadow-lg backdrop-blur-sm lg:bottom-5 lg:left-5"
    >
      <CappyMascot scene="offline" height={42} />
      <div className="min-w-0 space-y-0.5">
        <p className="m-0 font-semibold text-foreground">
          Offline — no wifi, only vibes
        </p>
        <p className="m-0 text-[11px] leading-4 text-muted">
          Reconnect and retry any changes you attempted offline.
        </p>
      </div>
    </div>
  );
}
