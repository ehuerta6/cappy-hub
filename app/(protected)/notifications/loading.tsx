import { ListSectionSkeleton } from "@/components/ui/route-skeleton";

export default function NotificationsLoading() {
  return <ListSectionSkeleton label="Loading Notifications" rows={6} />;
}
