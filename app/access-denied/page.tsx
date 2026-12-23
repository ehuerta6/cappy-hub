import { signOut } from "@/app/auth/actions";
import {
  RecoverySurface,
  recoveryActionClassName,
} from "@/components/ui/recovery-surface";
import { CappyMascot } from "@/components/mascot/cappy-mascot";

export default function AccessDeniedPage() {
  return (
    <RecoverySurface
      title="Access denied"
      eyebrow="403 · Restricted"
      icon="danger"
      headerMedia={<CappyMascot scene="bouncer" height={88} priority />}
      description="This Google account does not have access to Cappy Hub."
    >
      <form action={signOut} className="mt-6">
        <button type="submit" className={recoveryActionClassName}>
          Sign out and try another account
        </button>
      </form>
    </RecoverySurface>
  );
}
