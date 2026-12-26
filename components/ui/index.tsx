import type { CSSProperties, ReactNode } from "react";
import type { Route } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { displayPoints } from "@/lib/participation";
import { formatLabel } from "@/lib/presentation";
import type { FormActionState } from "@/lib/form-feedback";
import { successNotice } from "@/lib/mutation-feedback";
import {
  AutoSubmitFilterForm,
  FilterSubmitButton,
} from "@/components/ui/list-filter-auto-submit";

export const fieldLabelClassName = "block text-sm font-medium text-secondary";
export const fieldDescriptionClassName = "text-sm text-muted";
export const dialogSurfaceClassName =
  "cappy-dialog m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-lg border border-border bg-surface p-5 text-foreground backdrop:bg-black/60 sm:p-6";
export const dialogContentClassName = "space-y-4";
export const dialogHeaderClassName = "space-y-1.5";
export const dialogTitleClassName =
  "text-lg font-semibold tracking-tight text-foreground";
export const dialogDescriptionClassName = "text-sm leading-5 text-secondary";
export const dialogFooterClassName =
  "flex flex-wrap justify-end gap-2 border-t border-border pt-4";
export const popupSurfaceClassName =
  "cappy-popup overflow-hidden rounded-lg border border-border-strong bg-surface text-foreground shadow-lg";
export const popupListClassName = "max-h-72 overflow-y-auto";
export const popupOptionClassName =
  "flex cursor-default items-start gap-2 rounded-md px-2 py-2 text-sm text-secondary outline-none data-[highlighted]:bg-hover data-[selected]:bg-hover data-[selected]:font-medium data-[selected]:text-foreground";

export type ButtonVariant = "primary" | "secondary" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const buttonVariantClasses: Record<ButtonVariant, string> = {
  primary: "button-primary",
  secondary: "button-secondary border",
  danger: "button-secondary button-danger border",
};

const buttonSizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-8 px-2.5 py-1 text-xs",
  md: "min-h-11 px-3 py-2 text-sm lg:min-h-0",
  lg: "min-h-11 px-4 py-2.5 text-sm",
};

export function buttonClassName({
  variant = "secondary",
  size = "md",
  fullWidth = false,
  className = "",
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
} = {}) {
  return [
    buttonVariantClasses[variant],
    "inline-flex items-center justify-center gap-1.5 rounded-md font-medium disabled:opacity-60",
    buttonSizeClasses[size],
    fullWidth ? "w-full" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

export function Disclosure({
  summary,
  children,
  variant = "button",
  open,
  className = "",
  summaryClassName = "",
  contentClassName = "mt-3",
}: {
  summary: ReactNode;
  children: ReactNode;
  variant?: "button" | "row";
  open?: boolean;
  className?: string;
  summaryClassName?: string;
  contentClassName?: string;
}) {
  return (
    <details
      open={open}
      className={`cappy-disclosure cappy-disclosure--${variant} group ${className}`.trim()}
    >
      <summary className={summaryClassName || undefined}>
        {variant === "button" ? (
          <>
            <ChevronRight
              aria-hidden="true"
              size={14}
              className="cappy-disclosure__chevron"
            />
            <span>{summary}</span>
          </>
        ) : (
          <>
            <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
              {summary}
            </span>
            <ChevronRight
              aria-hidden="true"
              size={15}
              className="cappy-disclosure__chevron"
            />
          </>
        )}
      </summary>
      <div className={contentClassName}>{children}</div>
    </details>
  );
}

export function InlineEmpty({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={`rounded-md border border-dashed border-border bg-surface-muted/30 px-3 py-2.5 text-sm text-muted ${className}`.trim()}
    >
      {children}
    </p>
  );
}

export function SummaryStatCard({
  label,
  children,
  meta,
  className = "",
}: {
  label: string;
  children: ReactNode;
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-lg border border-border bg-surface px-4 py-3.5 ${className}`.trim()}
    >
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
        {label}
      </p>
      <div className="mt-1">{children}</div>
      {meta ? <div className="mt-1 text-xs text-muted">{meta}</div> : null}
    </div>
  );
}

export function FormMessage({
  kind,
  children,
  className = "",
}: {
  kind: "error" | "success";
  children: ReactNode;
  className?: string;
}) {
  if (!children) return null;
  const tone = kind === "error" ? "feedback-error" : "feedback-success";
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={`feedback-message rounded-md border px-3 py-2 text-sm ${tone} ${className}`}
    >
      {children}
    </p>
  );
}

export function FieldError({
  id,
  children,
}: {
  id: string;
  children?: string;
}) {
  if (!children) return null;
  return (
    <span id={id} className="text-sm text-danger">
      {children}
    </span>
  );
}

export function FieldDescription({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) {
  return (
    <p id={id} className={fieldDescriptionClassName}>
      {children}
    </p>
  );
}

export function ActionFeedback({
  state,
}: {
  state: Pick<FormActionState, "error" | "success">;
}) {
  if (state.error) return <FormMessage kind="error">{state.error}</FormMessage>;
  if (state.success)
    return <FormMessage kind="success">{state.success}</FormMessage>;
  return null;
}

export function SuccessNotice({ status }: { status: unknown }) {
  const message = successNotice(status);
  return message ? <FormMessage kind="success">{message}</FormMessage> : null;
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div className="page-header__copy">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="page-header__actions">{action}</div>}
    </div>
  );
}

export function SectionHeading({
  title,
  description,
  action,
  id,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <div className="section-heading">
      <div className="section-heading__copy">
        <h2 id={id}>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function ActionLink<T extends string>({
  href,
  children,
  variant = "primary",
}: {
  href: Route<T>;
  children: ReactNode;
  variant?: ButtonVariant;
}) {
  return (
    <Link
      href={href}
      className={buttonClassName({
        variant,
        size: "md",
        className: "w-fit max-w-full break-words",
      })}
    >
      {children}
    </Link>
  );
}

const badgeTone = {
  neutral: "badge-neutral",
  green: "badge-green",
  blue: "badge-blue",
  amber: "badge-amber",
  violet: "badge-violet",
  teal: "badge-teal",
  red: "badge-red",
};

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: ReactNode;
  tone?: keyof typeof badgeTone;
  className?: string;
}) {
  return (
    <span
      className={`status-badge inline-flex items-center rounded-full border px-1.5 py-0.5 text-xs font-medium leading-4 ${badgeTone[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}

export function CatalogValueBadge({
  children,
  color,
}: {
  children: ReactNode;
  color?: string | null;
}) {
  const safeColor =
    color && /^#[0-9A-Fa-f]{6}$/.test(color) ? color : "var(--muted)";
  return (
    <span
      className="catalog-value-badge status-badge inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium leading-4"
      style={{ "--catalog-value-color": safeColor } as CSSProperties}
    >
      {children}
    </span>
  );
}

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const normalizedStatus = status
    .toLowerCase()
    .replaceAll("_", " ")
    .replaceAll("-", " ");
  const tone =
    normalizedStatus === "active" ||
    normalizedStatus === "happening" ||
    normalizedStatus === "approved" ||
    normalizedStatus === "complete" ||
    normalizedStatus === "completed" ||
    normalizedStatus === "signed up"
      ? "green"
      : normalizedStatus === "upcoming" ||
          normalizedStatus === "pending" ||
          normalizedStatus === "suspended" ||
          normalizedStatus === "reminder due"
        ? "blue"
        : normalizedStatus === "open" ||
            normalizedStatus === "in progress" ||
            normalizedStatus === "awaiting approval" ||
            normalizedStatus === "needs decision" ||
            normalizedStatus === "needs review"
          ? "amber"
          : normalizedStatus === "deleted" || normalizedStatus === "archived"
            ? "violet"
            : normalizedStatus === "cancelled" ||
                normalizedStatus === "rejected" ||
                normalizedStatus === "removed" ||
                normalizedStatus === "overdue"
              ? "red"
              : "neutral";
  return <Badge tone={tone}>{label ?? formatLabel(status)}</Badge>;
}

export function AwardTypeBadge({ type }: { type: string }) {
  const normalized = type
    .toLowerCase()
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .trim();
  const tone: keyof typeof badgeTone =
    normalized === "participation"
      ? "blue"
      : normalized === "task"
        ? "teal"
        : normalized === "manual"
          ? "violet"
          : normalized === "correction"
            ? "amber"
            : normalized === "negative" || normalized === "warning"
              ? "red"
              : "neutral";
  return <Badge tone={tone}>{formatLabel(type)}</Badge>;
}

export function FilterPill({
  active,
  onClick,
  children,
  tone = "brand",
  className = "",
  disabled = false,
  title,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  tone?: "brand" | "warning";
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      data-tone={tone === "warning" ? "warning" : undefined}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`filter-pill ${className}`.trim()}
    >
      {children}
    </button>
  );
}

export function ProgressBar({
  value,
  max,
  label,
  tone = "brand",
  className = "",
}: {
  value: number;
  max: number;
  label?: string;
  tone?: "brand" | "green" | "amber" | "red";
  className?: string;
}) {
  const safeMax = Math.max(max, 1);
  const safeValue = Math.min(Math.max(value, 0), safeMax);
  return (
    <progress
      aria-label={label}
      value={safeValue}
      max={safeMax}
      data-tone={tone !== "brand" ? tone : undefined}
      className={`task-assignment-progress-bar ${className}`.trim()}
    />
  );
}

export function CapacityProgress({
  value,
  max,
  unit,
  label,
  fullLabel,
  fullBadgeClassName,
  tone = "brand",
  className = "",
}: {
  value: number;
  max: number;
  unit: string;
  label: string;
  fullLabel?: string;
  fullBadgeClassName?: string;
  tone?: "brand" | "green" | "amber" | "red";
  className?: string;
}) {
  if (value >= max) {
    return (
      <Badge tone="green" className={fullBadgeClassName}>
        {fullLabel ?? `Full (${value}/${max})`}
      </Badge>
    );
  }
  return (
    <div className={`task-assignment-progress ${className}`.trim()}>
      <span className="task-assignment-progress-copy">
        <strong className="task-assignment-progress-count">{value}</strong> of{" "}
        {max} {unit}
      </span>
      <ProgressBar value={value} max={max} label={label} tone={tone} />
    </div>
  );
}

export function BranchBadges({
  branches,
}: {
  branches: (string | { name: string; color?: string | null })[];
}) {
  if (!branches.length) return <span className="text-subtle">None</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {branches.map((branch) => {
        const name = typeof branch === "string" ? branch : branch.name;
        return (
          <CatalogValueBadge
            key={name}
            color={typeof branch === "string" ? undefined : branch.color}
          >
            {formatLabel(name)}
          </CatalogValueBadge>
        );
      })}
    </span>
  );
}

export function PointValue({ value }: { value: number }) {
  const tone =
    value > 0 ? "text-success" : value < 0 ? "text-danger" : "text-secondary";
  return (
    <span className={`tabular-nums font-medium ${tone}`}>
      {displayPoints(value)}
    </span>
  );
}

export function NegativePointValue({ value }: { value: number }) {
  return (
    <span
      className={`tabular-nums font-medium ${value === 0 ? "text-secondary" : "text-danger"}`}
    >
      {Math.abs(value).toLocaleString("en-US", { maximumFractionDigits: 6 })}
    </span>
  );
}

export function TableFrame({
  children,
  compact = false,
  label,
}: {
  children: ReactNode;
  compact?: boolean;
  label: string;
}) {
  return (
    <div
      className={
        "table-frame overflow-x-auto rounded-lg border border-border" +
        (compact ? " table-frame--compact" : "") +
        " table-frame--keyboard-scroll"
      }
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      {children}
    </div>
  );
}

export type ActiveFilterChip = {
  label: string;
  removeHref: Route;
};

export function ListFilterBar({
  action,
  label,
  active,
  clearHref,
  activeFilters,
  children,
}: {
  action: Route;
  label: string;
  active: boolean;
  clearHref: Route;
  activeFilters?: ActiveFilterChip[];
  children: ReactNode;
}) {
  return (
    <div className="list-filter-bar rounded-lg border border-border bg-surface/40 p-3">
      <AutoSubmitFilterForm
        action={action}
        label={label}
        className="flex w-full max-w-none flex-wrap items-end gap-2.5"
      >
        {children}
        <div className="flex w-full min-h-10 flex-wrap items-center gap-3 sm:w-auto">
          <FilterSubmitButton />
          {active && (
            <Link
              href={clearHref}
              aria-label={`Clear current ${label.toLowerCase()}`}
              className={buttonClassName({ variant: "secondary", size: "md" })}
            >
              Clear filters
            </Link>
          )}
        </div>
      </AutoSubmitFilterForm>
      {activeFilters && activeFilters.length > 0 && (
        <div
          className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5"
          aria-label="Active filters"
        >
          {activeFilters.map((chip) => (
            <Link
              key={`${chip.label}-${chip.removeHref}`}
              href={chip.removeHref}
              aria-label={`Remove filter: ${chip.label}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-secondary transition-colors hover:border-brand-border hover:bg-brand-bg hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <span>{chip.label}</span>
              <span aria-hidden="true" className="text-muted">
                ×
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
