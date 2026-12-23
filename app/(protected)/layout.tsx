import Link from "next/link";
import SiteNavigation from "@/components/layout/site-navigation";
import { requireCurrentOfficer } from "@/lib/current-officer";
import { signOut } from "@/app/auth/actions";
import { getAcademicPeriodData } from "@/lib/academic-periods";
import { enrichOfficerNotifications } from "@/lib/notification-enrichment";
import { createClient } from "@/lib/supabase/server";
import NotificationReviewTracker from "@/components/layout/notification-review-tracker";
import HistoricalPeriodBanner from "@/components/layout/historical-period-banner";
import ToastRegion from "@/components/ui/toast-region";
import CappyEasterEggs from "@/components/mascot/cappy-easter-eggs";
import ScrollToTop from "@/components/layout/scroll-to-top";
import {
  OfficerAvatar,
  OfficerAvatarProvider,
} from "@/components/officers/officer-avatar";
import { fetchAllPages } from "@/lib/csv";

export default async function ProtectedLayout({ children }: LayoutProps<"/">) {
  const officer = await requireCurrentOfficer();
  const supabase = await createClient();
  const [academicPeriods, recentNotifications, unreadNotifications, avatars] =
    await Promise.all([
      getAcademicPeriodData(),
      supabase
        .from("notifications")
        .select(
          "id,title,message,kind,entity_type,entity_id,href,created_at,read_at",
        )
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(5),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .is("read_at", null),
      fetchAllPages(async (from, to) => {
        const result = await supabase
          .from("officers")
          .select("id,avatar_key,avatar_bg")
          .not("avatar_key", "is", null)
          .order("id")
          .range(from, to);
        // Preview can run before the migration reaches its database.
        return result.error?.code === "42703"
          ? { data: [], error: null }
          : result;
      }),
    ]);
  if (recentNotifications.error || unreadNotifications.error)
    throw new Error("Failed to load the notification preview");
  const enrichedRecentNotifications = await enrichOfficerNotifications(
    supabase,
    recentNotifications.data ?? [],
  );
  const avatarPreferences = Object.fromEntries(
    avatars.flatMap(({ id, avatar_key, avatar_bg }) =>
      avatar_key && avatar_bg
        ? [[id, { avatarKey: avatar_key, avatarBg: avatar_bg }]]
        : [],
    ),
  );
  const shell = (
    <div className="app-shell">
      <NotificationReviewTracker />
      <a
        href="#main-content"
        className="sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:not-sr-only focus:rounded-md focus:border focus:border-border-strong focus:bg-surface focus:px-3 focus:py-2 focus:text-foreground focus:outline-2 focus:outline-offset-2 focus:outline-brand"
      >
        Skip to content
      </a>
      <SiteNavigation
        isAdmin={officer.applicationRole === "admin"}
        academicPeriods={academicPeriods}
        recentNotifications={enrichedRecentNotifications}
        unreadNotificationCount={unreadNotifications.count ?? 0}
        account={
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2 text-sm">
            <Link
              href={`/officers/${officer.id}`}
              className="group -mx-1 flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-0.5 transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              title="View your profile"
            >
              <OfficerAvatar
                officerId={officer.id}
                name={officer.name}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-medium text-foreground group-hover:text-brand">
                    {officer.name}
                  </span>
                  {officer.applicationRole !== "officer" && (
                    <span className="shrink-0 rounded-full border border-brand-border bg-brand-bg px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand">
                      {officer.applicationRole}
                    </span>
                  )}
                </div>
                <span className="block truncate text-xs text-muted">
                  {officer.positionName}
                </span>
              </div>
            </Link>
            <form action={signOut} className="w-auto max-w-full shrink-0">
              <button
                type="submit"
                className="header-control button-secondary max-w-full text-left"
              >
                Sign out
              </button>
            </form>
          </div>
        }
      />
      <div className="app-main-wrap">
        <main id="main-content" tabIndex={-1} className="protected-page-width">
          <HistoricalPeriodBanner academicPeriods={academicPeriods} />
          {children}
        </main>
      </div>
      <ScrollToTop />
      <CappyEasterEggs />
      <ToastRegion />
    </div>
  );
  return (
    <OfficerAvatarProvider preferences={avatarPreferences}>
      {shell}
    </OfficerAvatarProvider>
  );
}
