# Shared components and interaction patterns

## Component directory organization

Shared components under `components/` are organized by responsibility:

- `components/ui/`: core design-system primitives (`index.tsx` imported as `@/components/ui`, `view-tabs.tsx`, `modal-dialog.tsx`, `confirmation-dialog.tsx`, `copy-button.tsx`, `export-csv-button.tsx`, `toast-region.tsx`, `list-filter-auto-submit.tsx`, `contextual-back-link.tsx`, `route-skeleton.tsx`, `recovery-surface.tsx`).
- `components/layout/`: app shell, navigation, period context, theme, and lifecycle utilities (`site-navigation.tsx`, `academic-period-selector.tsx`, `historical-period-banner.tsx`, `theme.ts`, `theme-toggle.tsx`, `scroll-to-top.tsx`, `service-worker-registrar.tsx`, `notification-review-tracker.tsx`).
- `components/mascot/`: Cappy artwork, empty states, and interactive peek/easter-egg behaviors (`cappy-mascot.tsx`, `cappy-peek.tsx`, `cappy-easter-eggs.tsx`).
- `components/forms/`: reusable form controls and field groups (`searchable-select.tsx`, `officer-checklist-filter.tsx`, `resource-links-editor.tsx`, `resource-links-list.tsx`, `notification-settings-fields.tsx`, `recurrence-fields.tsx`, `recurrence-scope.tsx`, `event-location-autocomplete.tsx`, `task-event-combobox.tsx`).
- `components/officers/`: officer-specific profile visuals (`officer-avatar.tsx`, `officer-avatar-picker.tsx`).
- `components/points/`: points ledger and ranking visuals (`point-transaction-table.tsx`, `ranking-visuals.tsx`).

## Shared components and controls

### Page and section headings

Use one `PageHeader` per page. Use a consistent `SectionHeading` with clear text and a small blue dot. Keep section title size, weight, baseline, and divider treatment aligned throughout Dashboard, lists, detail pages, and Admin. Use the component's `id` when the section is referenced by an accessible label. Detail-page summary KPI strips use `SummaryStatCard` (`@/components/ui`) over a shared 4-column responsive grid.

### Actions and links

Use the shared `buttonClassName({ variant, size, fullWidth, className })` helper (and `ActionLink` for button-styled `<Link>` controls) in `@/components/ui` so `<button>` and `<Link>` controls share consistent height, radius (`rounded-md`), borders, and disabled states.

- **Primary (`variant="primary"`):** One strong filled action for create, save, catalog add/save, and submit operations.
- **Secondary (`variant="secondary"`):** One outlined style for supporting or reversible actions.
- **Danger (`variant="danger"`):** Restrained red (`button-secondary button-danger`) for secondary destructive actions such as Remove and Delete, with the existing confirmation pattern where required.
- **External & resource links:** Render external resource links (such as `ResourceLinksList`) as clean secondary link-buttons (`button-secondary rounded-md border`) with a subtle host hint rather than bare underlined text, without leading or trailing icons. Keep inline entity links (Officer/Event/Task names) clean with `hover:underline` instead of static underlines.
- **Text/link:** Navigation and low-priority actions should read as links, not competing primary buttons.

Give controls consistent height, padding, border, radius, hover, pending, disabled, and keyboard-focus states. Use specific action labels that state the result. Preserve distinctions between different product operations such as cancel, archive, remove, restore, and void.

### Segmented controls and compact officer-flow action trays

Use the shared `.segmented-control` track (defined in `app/globals.css`) both for mutually exclusive switchers (`.segmented-control__item`) and for compact inline officer-flow action buttons (`.compact-action-button`). Keeping inline actions inside the same recessed tray geometry makes interactive controls immediately distinct from passive `rounded-full` status pills and `rounded-md` catalog tags.

- **Track and geometry:** One `rounded-lg` (`0.5rem`) muted container (`--surface-muted`, `1px solid var(--border)`, `2px` padding) holding `rounded-md` (`0.375rem`) items with `2px` gap. Add `.segmented-control--wrap` when 3–4 items may wrap on narrow viewports.
- **State and view switchers (`.segmented-control__item`):** Use for 2–4 fixed choices—inline state selectors (Event attendance `Checked in / Pending / Absent`, signup participation `Sign Up / Attend` or `Volunteer / Attend`, Task completion `Not completed / Completed`), compact layout switchers (`List / Board`, `Month / Agenda / Timeline`), and short single-select filters/sorts (`All / Volunteers / Attendees`, `All / Unread`, `Name / Task % / Recorded events`). Active tones (`data-tone`):
  - `brand` (default): primary/selection state (`--brand-bg`, `--brand-border`, `--brand`) — use for `Sign Up` / `Volunteer`, filters, sorts, and `Pending` attendance.
  - `teal`: secondary participation state (`--teal-bg`, `--teal-border`, `--teal`) — use for `Attend` so volunteering and attending remain visually distinct.
  - `surface`: neutral elevated keycap (`--surface`, `--border-strong`, `--foreground`) — use for view/layout/group switchers (`List / Board`, `Month / Agenda / Timeline`, `Regular / Dizzy`).
  - `success`: positive terminal state (`--success-bg`, `--success-border`, `--success`) — use for `Checked in` and `Completed`.
  - `danger`: negative terminal state (`--danger-bg`, `--danger-border`, `--danger`) — use for `Absent`.
  - `pending`: amber review state (`--warning-bg`, `--warning-border`, `--warning`) — use when a state is awaiting approval.
- **Compact officer-flow actions (`.compact-action-button` inside `.segmented-control`):** Use for compact row, card, and board actions (`Assign to me`, `Mark complete`, `Approve all pending`, `Approve | Reject`, `Remove`, `Remove signup`, `Cancel signup`, `Edit | Delete`).
  - Single-action trays render an elevated `var(--surface)` keycap (`:only-child`) with a crisp border and subtle shadow; multi-action trays render flat track items separated cleanly inside the shared container.
  - Each action carries a 6px semantic indicator dot (`::before`) and fills to its semantic surface/border/text tokens on hover (`brand` blue for claim/edit, `success` green for complete/approve, `teal` for attend, `warning` amber for pending/undo, `--remove` red for reject/remove/delete).
- **Semantics and accessibility:**
  - Button groups: wrap in `role="group"` with an `aria-label`, set `aria-pressed={active}` on stateful switchers, and disable the active segment when re-selecting is a no-op (`.segmented-control__item:disabled` keeps full visual contrast on the active item).
  - Link switchers: wrap in `role="group"` with an `aria-label` and set `aria-current="page"` on the active `<Link>`.
  - Tab filters: use `role="tablist"` on the track and `role="tab"` + `aria-selected={active}` on each button (for example, Notification inbox `All / Unread`).
  - Radio form controls: use `<fieldset className="segmented-control">` with `<legend className="sr-only">` and visually hidden `<input type="radio" className="sr-only">` inside `<label className="segmented-control__item" data-active={...}>` so native form submission and keyboard arrow navigation keep working.
- **When NOT to use a segmented control:** Do not use it for dynamic or 5+ filter chip lists (use `FilterPill` instead) or full-size page/form submit buttons (use `buttonClassName`).

### Tabs, disclosures, filters, and list scrolling

Use `ViewTabs` (`@/components/ui/view-tabs`) for underlined quick-view navigation tabs (`aria-current="page"` on the active tab, with an optional `trailing` slot for `<CappyPeek>`). Keep filters grouped horizontally above their results (`ListFilterBar`) with visible labels, aligned controls, automatic submission on filter changes (`ListFilterAutoSubmit`), removable active filter chips, and a `Clear filters` secondary button when filters are active. For interactive multi-select or toggleable filter chips (such as Calendar Timeline branch/type filters or Notifications category filters), reuse `FilterPill` (`@/components/ui`, `tone="brand" | "warning"`) instead of hand-rolled chip buttons. Preserve URL-backed filters and return context.

Use `Disclosure` (`@/components/ui`, backed by `.cappy-disclosure`) for collapsible content sections—`variant="button"` for bordered expandable triggers (such as "Add officers" or "Manage signup") and `variant="row"` for full-width expandable rows inside lists or fieldsets—so every disclosure shares a rotating `ChevronRight` indicator and reduced-motion behavior.

List and detail pages render their matching records directly with natural document scrolling—avoid in-page sub-tabs and in-page detail pagination, and keep controls outside nested scrolling containers.

## Data presentation

### Tables, cards, and rankings

Use tables (`TableFrame`) for Events, Tasks, and Point History. Use the cards-only directory with Capybara avatars for Officers. Points Overview uses a table on wider screens and a compact ranked list on narrow screens. Align tables and card grids to the shared content edge with quiet headers, clear row separators, readable cell spacing, stable numeric alignment, and restrained hover. Let long values wrap; use the named, keyboard-focusable table overflow fallback only when needed.

Use shared badge and progress primitives from `@/components/ui` rather than ad-hoc spans or bars:

- **Status and award pills (`Badge`, `StatusBadge`, `AwardTypeBadge`):** Compact `rounded-full` pills for real record states, overdue/pending flags, and point-award categories (`Event`, `Task`, `Adjustment`, `Warning`), never for ordinary metadata.
- **Catalog value tags (`CatalogValueBadge`, `BranchBadges`):** Soft-tinted `rounded-md` tags tinted from the configured catalog color via `color-mix()` (subtle tint background, soft border, and high-contrast foreground) so Branch, Event Type, and Task Type values stay distinct from `rounded-full` status pills and `.segmented-control` actions.
- **Completion and capacity bars (`ProgressBar`, `CapacityProgress`):** Use only for actual measured ratios (Task officer completion, Event slot/capacity fill, and Officer/Dashboard metrics), sharing the same compact track, semantic fill tone (`brand`, `green`, `amber`, `red`), and tabular count label.

Other profile details remain neutral. Points ranking emphasizes rank (with top-3 accents), Officer, instant search filtering, and total points; Point History summarizes the filtered transaction count and filtered net points.

### Dates and times

Use the existing helpers in `lib/presentation.ts` for human-readable display. Event schedules use the application's El Paso time zone (`America/Denver`); SQL date-only values must not shift across time zones. Pair absolute dates with concise relative cues (`Today`, `Tomorrow`, `In N days`) and a live indicator dot for happening Events where helpful. Time Slot editors show 12-hour formatted time labels and live point previews. Do not introduce raw timestamps, seconds, or repeated time-zone labels without a clear need. Calendar opens at today for the current period and remains anchored within an explicitly selected historical period.

## Forms, dialogs, and popups

Create/edit Event, Task, and Officer forms share the same centered form grid, bordered `rounded-lg` fieldsets, blue-tinted legends, label spacing, error placement, and action row. Group fields by purpose. Do not wrap a form in an extra card when its fieldsets already provide the needed grouping.

Keep labels visible and connected to controls. Place validation next to the relevant field and retain error descriptions. Preserve pending text and disabled states without changing control geometry. Reuse `ModalDialog` (`@/components/ui/modal-dialog`) and `ConfirmationDialog` (`@/components/ui/confirmation-dialog`) along with the shared `dialogSurfaceClassName` (`border-border`, `backdrop:bg-black/60`), title, description, field, and footer patterns. Popups (`SearchableSelect`, `TaskEventCombobox`, `EventLocationAutocomplete`) use `rounded-lg` containers and `rounded-md` options, keep inner clear/chip-remove controls borderless inside the input shell, stay visually connected to their triggers, and remain keyboard-operable. Multi-officer pickers (`SearchableOfficerChecklist`) support live search and select-by-branch chips.

In the shared Resource links editor, quick-add presets (`+ Slides`, `+ Meeting notes`, `+ Documentation`) prefill the label and move focus into the URL input; `Add link` moves focus into the label input; removing a row moves focus to the next row, then the previous row, or `Add link` when none remain. Give rows stable identities so removing one does not change another row's values or focus. Associate resource validation with the group and its controls, announce the error, and let keyboard users reach and correct the affected fields.

## Feedback and interface states

Use semantic success, info, warning, danger, and neutral tokens for toast (`ToastRegion`), form, and inline feedback. Mutation controls emit concise bottom-right lifecycle toasts (auto-dismissing with hover-pause and manual dismiss) alongside inline error feedback and `aria-busy` pending states. State copy must explain what happened or what needs attention. Use `CappyEmptyState` (`compact` for secondary sections) for empty views and `InlineEmpty` (`@/components/ui`) for inline empty notes inside forms or cards. Keep loading/pending (including route loading skeletons), error, empty, filtered-zero, success, disabled, and historical read-only (`HistoricalPeriodBanner`) states explicit. Do not invent success or real-time claims.

## Accessibility and interaction

Use semantic headings, landmarks, tables, labels, fieldsets, buttons, and status regions. Preserve accessible names, error descriptions, and safe return navigation. Every interactive control must work by keyboard and show the shared blue focus ring. Maintain readable contrast in both themes, browser zoom, and long-content cases. Do not rely on color alone for selection or state.
