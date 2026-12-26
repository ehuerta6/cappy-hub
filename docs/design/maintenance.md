# Design review and maintenance

## Design approval checklist

Before accepting a visual change, confirm:

- The page's main job is clear and existing functionality is preserved.
- Permissions, fields, validation, routes, statuses, filters, and return context still match current behavior.
- No fake metrics, integrations, features, or permissions have been introduced.
- Hierarchy works without color alone; names, titles, rows, and branch lists remain readable.
- Empty, filtered-zero, error, pending, success, disabled, and read-only states are considered.
- Keyboard focus, accessible names, and contrast work in both themes.
- Shared components (`Badge`, `StatusBadge`, `AwardTypeBadge`, `CatalogValueBadge`, `FilterPill`, `CapacityProgress`, `buttonClassName`) keep consistent geometry, interactive controls stay visually distinct from passive badges via `.segmented-control` trays or standard buttons, and the page aligns with the application frame.
- A redundant accessory or container has been considered for removal.

## Scope and maintenance

This guide describes the approved visual and interaction system. It does not authorize new workflows, routes, metrics, data, permission changes, or changes to audit behavior. Update it when the shared design system changes; keep product requirements and durable decisions in their canonical sources.
