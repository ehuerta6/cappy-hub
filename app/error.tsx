"use client";

import {
  RecoverySurface,
  recoveryActionClassName,
} from "@/components/ui/recovery-surface";
import { CappyMascot } from "@/components/mascot/cappy-mascot";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <RecoverySurface
      title="Unable to load this page"
      eyebrow="Unexpected Error"
      icon="warning"
      headerMedia={<CappyMascot scene="firefighter" height={84} priority />}
      description="This page could not be loaded. If the problem continues, contact a Cappy Hub maintainer."
    >
      <button
        type="button"
        onClick={reset}
        className={`${recoveryActionClassName} mt-6`}
      >
        Try again
      </button>
    </RecoverySurface>
  );
}
