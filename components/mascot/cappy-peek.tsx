"use client";

import { useEffect, useRef, useState } from "react";
import { CappyMascot, type CappyMascotScene } from "./cappy-mascot";
import { createClient } from "@/lib/supabase/browser";
import {
  EMPTY_CAPPY_PHRASE_CATALOG,
  groupActiveCappyPhrases,
} from "@/lib/cappy-phrases";

const DIZZY_THRESHOLD = 10;
const DIZZY_WINDOW_MS = 6000;
const DIZZY_DURATION_MS = 4000;

function pickRandomIndex(length: number, exclude?: number | null): number {
  if (length <= 0) return -1;
  if (length === 1) return 0;
  let next = Math.floor(Math.random() * length);
  if (exclude !== null && exclude !== undefined && next === exclude) {
    next = (next + 1) % length;
  }
  return next;
}

export function CappyPeek({
  scene = "peek",
  height = 46,
  priority = false,
  className = "",
  thoughtSide = "left",
}: {
  scene?: CappyMascotScene;
  height?: number;
  priority?: boolean;
  className?: string;
  thoughtSide?: "left" | "right";
}) {
  const [{ regular: regularPhrases, dizzy: dizzyPhrases }, setCatalog] =
    useState(EMPTY_CAPPY_PHRASE_CATALOG);
  const [thoughtIndex, setThoughtIndex] = useState<number | null>(null);
  const [cycleCount, setCycleCount] = useState(0);
  const [isLateNight, setIsLateNight] = useState(false);
  const [isDizzy, setIsDizzy] = useState(false);
  const [dizzyIndex, setDizzyIndex] = useState<number | null>(null);
  const clickTimestampsRef = useRef<number[]>([]);
  const dizzyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    // A slow or unavailable catalog must never delay sign-in or page content.
    let disposed = false;
    async function loadPhrases() {
      try {
        const { data, error } = await createClient().rpc(
          "get_active_cappy_phrases",
        );
        if (disposed || error || !data) return;
        const catalog = groupActiveCappyPhrases(data);
        setCatalog(catalog);
        setThoughtIndex(pickRandomIndex(catalog.regular.length));
      } catch {
        // The artwork and its click reaction work even without a bubble.
      }
    }
    void loadPhrases();
    const frame = window.requestAnimationFrame(() => {
      const hour = new Date().getHours();
      setIsLateNight(hour >= 23 || hour < 5);
    });
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      if (dizzyTimerRef.current !== null) {
        window.clearTimeout(dizzyTimerRef.current);
      }
    };
  }, []);

  const cycleThought = () => {
    const now = Date.now();
    const recent = clickTimestampsRef.current.filter(
      (ts) => now - ts < DIZZY_WINDOW_MS,
    );
    recent.push(now);
    clickTimestampsRef.current = recent;

    if (recent.length >= DIZZY_THRESHOLD) {
      clickTimestampsRef.current = [];
      setIsDizzy(true);
      setDizzyIndex((prev) =>
        dizzyPhrases.length > 0
          ? pickRandomIndex(dizzyPhrases.length, prev)
          : null,
      );
      setCycleCount((count) => count + 1);
      if (dizzyTimerRef.current !== null) {
        window.clearTimeout(dizzyTimerRef.current);
      }
      dizzyTimerRef.current = window.setTimeout(() => {
        setIsDizzy(false);
        dizzyTimerRef.current = null;
      }, DIZZY_DURATION_MS);
      return;
    }

    setIsDizzy(false);
    setThoughtIndex((prev) =>
      regularPhrases.length > 0
        ? pickRandomIndex(regularPhrases.length, prev)
        : null,
    );
    setCycleCount((count) => count + 1);
  };

  const thought = isDizzy
    ? dizzyPhrases[dizzyIndex ?? -1]
    : regularPhrases[thoughtIndex ?? -1];

  const isLeft = thoughtSide === "left";
  const activeScene: CappyMascotScene = isDizzy
    ? "dizzy"
    : scene === "peek" && isLateNight
      ? "nightOwl"
      : scene;

  return (
    <div className={`cappy-peek-anchor ${className}`.trim()}>
      <button
        type="button"
        onClick={cycleThought}
        title="Click Cappy for another thought"
        aria-label={
          thought
            ? `Cappy thinks: ${thought}. Click for another thought.`
            : "Cappy peeking. Click for a random thought."
        }
        className="cappy-peek-trigger group relative inline-flex items-end"
      >
        {thought && (
          <span
            key={cycleCount}
            aria-hidden="true"
            className={`cappy-thought-cloud ${
              isLeft
                ? "right-full mr-2.5 text-left"
                : "left-full ml-2.5 text-left"
            }`}
          >
            <span className="block wrap-anywhere">{thought}</span>
            <span
              className={`cappy-thought-dot cappy-thought-dot--lg ${
                isLeft ? "-right-2" : "-left-2"
              }`}
            />
            <span
              className={`cappy-thought-dot cappy-thought-dot--sm ${
                isLeft ? "-right-3.5" : "-left-3.5"
              }`}
            />
          </span>
        )}
        <CappyMascot
          scene={activeScene}
          height={height}
          priority={priority}
          className="transition-transform duration-150 group-hover:-translate-y-0.5 group-active:translate-y-0"
        />
      </button>
    </div>
  );
}
