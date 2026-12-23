import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Calendar, CheckCircle2, Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCalendarDate, formatEventSchedule } from "@/lib/presentation";
import { CappyMascot } from "@/components/cappy-mascot";

export default async function CheckInConfirmedPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ role?: string; cleared?: string }>;
}) {
  const [{ token }, { role, cleared }] = await Promise.all([
    params,
    searchParams,
  ]);
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("get_event_checkin", { p_token: token })
    .maybeSingle();
  if (error || !data) notFound();

  const isOfficer = role === "officer";
  const isCleared = isOfficer && cleared === "1";

  const eventDateLabel = formatCalendarDate(data.event_date);
  const eventScheduleLabel = formatEventSchedule(data.starts_at, data.ends_at);

  const heading = isCleared ? "Attendance updated" : "You're checked in!";
  const subtitle = isCleared
    ? "Your shift attendance has been recorded as not attended. You can close this page."
    : isOfficer
      ? "Your Officer attendance has been recorded for this Event. You can close this page."
      : "Your attendance has been recorded for this Event. You can close this page.";

  return (
    <main className="flex w-full flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-3">
        <div className="space-y-5 rounded-lg border border-border bg-surface p-6 shadow-sm sm:p-7">
          <header className="flex items-center gap-3">
            <div className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-brand-border bg-brand-bg shadow-xs">
              <Image
                src="/favicon.ico"
                alt=""
                aria-hidden="true"
                width={24}
                height={24}
                className="size-6"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand">
                Coding Interview Club
              </p>
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                {isCleared ? "Attendance updated" : "Check-in confirmed"}
              </h1>
            </div>
          </header>

          <section
            role="status"
            className="flex flex-col items-center gap-3 border-t border-border pt-6 text-center"
          >
            <CappyMascot
              scene={isCleared ? "zen" : "party"}
              height={96}
              priority
            />
            <div className="space-y-1.5">
              <h2 className="inline-flex items-center justify-center gap-2 text-lg font-semibold tracking-tight text-foreground">
                <CheckCircle2
                  aria-hidden="true"
                  size={20}
                  className="shrink-0 text-success"
                />
                <span>{heading}</span>
              </h2>
              <p className="text-sm text-secondary">{subtitle}</p>
            </div>
          </section>

          <section
            aria-label="Event summary"
            className="space-y-1.5 rounded-lg border border-border bg-surface-muted/40 px-4 py-3"
          >
            <h3 className="break-words text-sm font-semibold tracking-tight text-foreground">
              {data.name}
            </h3>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Calendar aria-hidden="true" size={13} className="text-muted" />
                <span>{eventDateLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock aria-hidden="true" size={13} className="text-muted" />
                <span>{eventScheduleLabel}</span>
              </span>
            </div>
          </section>

          <div className="flex flex-col gap-2 border-t border-border pt-4">
            {isOfficer ? (
              <>
                <Link
                  href={`/events/${data.event_id}`}
                  className="button-primary inline-flex min-h-11 w-full items-center justify-center rounded-md px-4 py-2.5 text-sm font-medium"
                >
                  Open Event in Cappy Hub
                </Link>
                <Link
                  href={`/check-in/${token}`}
                  className="button-secondary inline-flex min-h-11 w-full items-center justify-center rounded-md border px-4 py-2.5 text-sm font-medium"
                >
                  Change shifts or signup
                </Link>
              </>
            ) : (
              <Link
                href={`/check-in/${token}`}
                className="button-secondary inline-flex min-h-11 w-full items-center justify-center rounded-md border px-4 py-2.5 text-sm font-medium"
              >
                Check in another person
              </Link>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
