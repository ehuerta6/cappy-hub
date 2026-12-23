import Image from "next/image";
import { getCurrentOfficer } from "@/lib/current-officer";
import { redirect } from "next/navigation";
import GoogleSignIn from "./sign-in";
import { RecoverySurface } from "@/components/ui/recovery-surface";
import { CappyPeek } from "@/components/mascot/cappy-peek";
import type { Route } from "next";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; returnTo?: string }>;
}) {
  const { error, returnTo: rawReturnTo } = await searchParams;
  const returnTo =
    rawReturnTo && /^\/check-in\/[0-9a-f-]{36}$/i.test(rawReturnTo)
      ? rawReturnTo
      : undefined;
  if (await getCurrentOfficer()) redirect((returnTo ?? "/") as Route);
  return (
    <RecoverySurface
      title="Cappy Hub"
      eyebrow="Officer Administration Portal"
      description="Coding Interview Club administration"
      icon="brand"
      topOverlay={
        <CappyPeek
          height={68}
          priority
          className="absolute -top-[62px] right-5"
        />
      }
      headerMedia={
        <div className="inline-flex size-12 items-center justify-center rounded-xl border border-brand-border bg-brand-bg shadow-sm">
          <Image
            src="/favicon.ico"
            alt=""
            aria-hidden="true"
            width={28}
            height={28}
            className="size-7"
          />
        </div>
      }
    >
      {error === "auth" && (
        <p
          role="alert"
          className="feedback-message feedback-error mt-4 break-words text-sm"
        >
          Google sign-in could not be completed. Please try again.
        </p>
      )}
      <GoogleSignIn returnTo={returnTo} />
    </RecoverySurface>
  );
}
