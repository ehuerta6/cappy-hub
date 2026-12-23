import { ListSectionSkeleton } from "@/components/ui/route-skeleton";

export default function CatalogsLoading() {
  return <ListSectionSkeleton label="Loading Catalogs" rows={6} />;
}
