import { SectionHeading } from "@/components/ui";

type ResourceLinkListItem = {
  id: number;
  kind: string;
  label: string;
  url: string;
};

function formatResourceHost(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return null;
  }
}

export function ResourceLinksList({
  resources,
}: {
  resources: ResourceLinkListItem[];
}) {
  if (!resources.length) return null;

  return (
    <section aria-label="Resource links" className="space-y-2.5">
      <SectionHeading title="Resource links" />
      <ul className="flex flex-wrap gap-2">
        {resources.map((resource) => {
          const host = formatResourceHost(resource.url);
          return (
            <li key={resource.id} className="max-w-full">
              <a
                href={resource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="button-secondary inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium no-underline"
              >
                <span className="truncate">{resource.label}</span>
                {host && (
                  <span className="hidden text-xs font-normal text-muted sm:inline">
                    · {host}
                  </span>
                )}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
          );
        })}
      </ul>
      {resources.some((resource) => resource.kind === "signup_sheet") && (
        <p className="text-sm text-muted">
          Signup sheet links are external resources. Cappy Hub signups,
          capacity, and participation remain separate.
        </p>
      )}
    </section>
  );
}
