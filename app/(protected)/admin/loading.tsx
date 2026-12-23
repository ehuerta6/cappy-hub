import { ListSectionSkeleton } from "@/components/ui/route-skeleton";

export default function AdminLoading() {
  return <ListSectionSkeleton label="Loading Admin" rows={4} />;
}
