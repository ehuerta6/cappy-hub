import Link from "next/link";
import {
  RecoverySurface,
  recoveryActionClassName,
} from "@/components/recovery-surface";
import { CappyMascot } from "@/components/cappy-mascot";

export default function NotFound() {
  return (
    <RecoverySurface
      title="Record not found"
      eyebrow="404 · Not Found"
      icon="muted"
      headerMedia={<CappyMascot scene="detective" height={84} priority />}
      description="The requested record or page could not be found."
    >
      <Link href="/" className={`${recoveryActionClassName} mt-6`}>
        Back to dashboard
      </Link>
    </RecoverySurface>
  );
}
