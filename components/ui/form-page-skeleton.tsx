import { CappyMascot } from "@/components/mascot/cappy-mascot";

export function FormPageSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" data-page-width="wide" className="space-y-5">
      <div className="h-5 w-32 rounded bg-surface-muted/70 motion-safe:animate-pulse" />
      <div className="flex items-center gap-3.5 border-b border-border border-l-[3px] border-l-brand pb-4 pl-3.5">
        <CappyMascot scene="builder" height={48} priority />
        <div>
          <div className="h-7 w-48 rounded bg-surface-muted motion-safe:animate-pulse" />
          <p role="status" className="mt-2 text-sm text-muted">
            {label}
          </p>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4 rounded-lg border border-border bg-surface p-5">
          <div className="h-5 w-36 rounded bg-surface-muted motion-safe:animate-pulse" />
          <div className="space-y-3">
            <div className="h-10 rounded bg-surface-muted/70 motion-safe:animate-pulse" />
            <div className="h-24 rounded bg-surface-muted/70 motion-safe:animate-pulse" />
            <div className="h-10 rounded bg-surface-muted/70 motion-safe:animate-pulse" />
          </div>
        </div>
        <div className="space-y-4 rounded-lg border border-border bg-surface p-5">
          <div className="h-5 w-40 rounded bg-surface-muted motion-safe:animate-pulse" />
          <div className="space-y-3">
            <div className="h-10 rounded bg-surface-muted/70 motion-safe:animate-pulse" />
            <div className="h-10 rounded bg-surface-muted/70 motion-safe:animate-pulse" />
            <div className="h-10 rounded bg-surface-muted/70 motion-safe:animate-pulse" />
          </div>
        </div>
      </div>
      <div className="flex justify-end border-t border-border pt-4">
        <div className="h-10 w-32 rounded bg-surface-muted motion-safe:animate-pulse" />
      </div>
    </div>
  );
}
