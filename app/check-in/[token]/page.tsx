import { fetchAllPages } from "@/lib/csv";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Calendar, Clock, LogIn } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { eventStatus } from "@/lib/event-status";
import { formatCalendarDate, formatEventSchedule } from "@/lib/presentation";
import { CappyEmptyState } from "@/components/mascot/cappy-mascot";
import { CappyPeek } from "@/components/mascot/cappy-peek";
import MemberCheckInForm from "./member-check-in-form";
import OfficerCheckInForm from "./officer-check-in-form";

export default async function CheckInPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("get_event_checkin", { p_token: token })
    .maybeSingle();
  if (error || !data) notFound();

  const unavailable =
    !data.attendance_enabled ||
    data.deleted ||
    data.cancelled ||
    !data.period_writable;
  const {
    data: { user },
  } = unavailable ? { data: { user: null } } : await supabase.auth.getUser();
  const { data: officerId, error: officerError } =
    unavailable || !user
      ? { data: null, error: null }
      : await supabase.rpc("current_linked_active_officer_id");
  if (officerError) throw new Error("Could not resolve Officer session");
  const officer = officerId ? { id: officerId } : null;
  let officerFlow = null;
  if (officer) {
    const [signup, slotRows, assignments] = await Promise.all([
      supabase
        .from("event_officers")
        .select("participation_type,checked_in_at,attendance_absent_at")
        .eq("event_id", data.event_id)
        .eq("officer_id", officer.id)
        .is("removed_at", null)
        .maybeSingle(),
      fetchAllPages((from, to) =>
        supabase
          .from("event_time_slots")
          .select("id,starts_at,ends_at")
          .eq("event_id", data.event_id)
          .order("starts_at")
          .order("id")
          .range(from, to),
      ),
      fetchAllPages((from, to) =>
        supabase
          .from("event_time_slot_officers")
          .select("slot_id,checked_in_at,attendance_absent_at")
          .eq("event_id", data.event_id)
          .eq("officer_id", officer.id)
          .order("slot_id")
          .range(from, to),
      ),
    ]);
    if (signup.error) throw new Error("Could not load Event attendance");
    const bySlot = new Map(assignments.map((row) => [row.slot_id, row]));
    officerFlow = {
      registered: Boolean(signup.data),
      checkedInAt: signup.data?.checked_in_at ?? null,
      absentAt: signup.data?.attendance_absent_at ?? null,
      ended:
        eventStatus({
          status: "scheduled",
          starts_at: data.starts_at,
          ends_at: data.ends_at,
          event_date: data.event_date,
          deleted_at: null,
        }) === "past",
      hasTimeSlots: data.has_time_slots,
      participationType: signup.data?.participation_type ?? "volunteer",
      slots: slotRows.map((slot, index) => {
        const assignment = signup.data && bySlot.get(slot.id);
        return {
          ...slot,
          position: index + 1,
          label: formatEventSchedule(slot.starts_at, slot.ends_at),
          registered: Boolean(assignment),
          checkedInAt: assignment?.checked_in_at ?? null,
          absentAt: assignment?.attendance_absent_at ?? null,
        };
      }),
    };
  }

  const eventDateLabel = formatCalendarDate(data.event_date);
  const eventScheduleLabel = formatEventSchedule(data.starts_at, data.ends_at);

  return (
    <main className="flex w-full flex-1 items-center justify-center px-4 py-12">
      <div className="mt-10 w-full max-w-md space-y-3">
        <div className="relative space-y-5 rounded-lg border border-border bg-surface p-6 shadow-sm sm:p-7">
          <CappyPeek
            height={64}
            priority
            className="absolute -top-[58px] right-5"
          />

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
              <p className="text-xs font-semibold uppercase tracking-wider text-brand">
                Coding Interview Club
              </p>
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                Event check-in
              </h1>
            </div>
          </header>

          <section
            aria-label="Event summary"
            className="space-y-1.5 border-t border-border pt-4"
          >
            <h2 className="break-words text-base font-semibold tracking-tight text-foreground">
              {data.name}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Calendar aria-hidden="true" size={14} className="text-muted" />
                <span>{eventDateLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock aria-hidden="true" size={14} className="text-muted" />
                <span>{eventScheduleLabel}</span>
              </span>
            </div>
          </section>

          <div className="border-t border-border pt-5">
            {unavailable ? (
              <CappyEmptyState
                scene="bouncer"
                compact
                role="status"
                title="Check-in is unavailable for this Event."
                description="This Event may have been cancelled, removed, or belongs to a read-only Academic Period."
              />
            ) : officer && officerFlow ? (
              <OfficerCheckInForm
                key={`${officerFlow.registered}:${officerFlow.participationType}:${officerFlow.slots.map((slot) => `${slot.id}-${slot.registered}-${slot.checkedInAt ?? ""}-${slot.absentAt ?? ""}`).join(",")}`}
                eventId={data.event_id}
                token={token}
                eventSchedule={eventScheduleLabel}
                {...officerFlow}
              />
            ) : (
              <MemberCheckInForm token={token} />
            )}
          </div>
        </div>

        {!unavailable && (!officer || !officerFlow) && (
          <div className="flex flex-col items-center justify-between gap-3 rounded-lg border border-border bg-surface px-6 py-3.5 shadow-xs sm:flex-row">
            <p className="text-sm text-secondary">Are you a CIC Officer?</p>
            <Link
              className="button-secondary inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-md border px-3.5 py-2 text-sm font-medium sm:w-auto lg:min-h-0"
              href={`/login?returnTo=${encodeURIComponent(`/check-in/${token}`)}`}
            >
              <LogIn aria-hidden="true" size={15} />
              <span>Sign in as Officer</span>
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
