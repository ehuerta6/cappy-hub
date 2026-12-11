function normalizePoints(points: number): number {
  if (!Number.isFinite(points)) return 0;
  return Object.is(points, -0) || points === 0 ? 0 : points;
}

export function displayPoints(points: number) {
  const normalized = normalizePoints(points);
  const value = normalized.toLocaleString("en-US", {
    maximumFractionDigits: 6,
  });
  return normalized > 0 ? `+${value}` : value;
}

export function formatPoints(
  points: number,
  options?: { signed?: boolean; maximumFractionDigits?: number },
): string {
  const normalized = normalizePoints(points);
  const signed = options?.signed ?? true;
  const maxFrac = options?.maximumFractionDigits ?? 2;
  const formatted = normalized.toLocaleString("en-US", {
    maximumFractionDigits: maxFrac,
  });
  const unit = Math.abs(normalized) === 1 ? "pt" : "pts";
  const prefix = signed && normalized > 0 ? "+" : "";
  return `${prefix}${formatted} ${unit}`;
}

export function formatPointsAria(points: number): string {
  const normalized = normalizePoints(points);
  const formatted = normalized.toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });
  const unit = Math.abs(normalized) === 1 ? "point" : "points";
  return `${formatted} ${unit}`;
}

export function eventEstimatedPoints(
  startsAt: string,
  endsAt: string,
  pointsPerHour?: number | null,
  legacyRate = false,
): { volunteer: number; attendee: number; durationHours: number } {
  const startMs = new Date(startsAt).getTime();
  const endMs = new Date(endsAt).getTime();
  const durationHours =
    Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(0, (endMs - startMs) / 3_600_000)
      : 0;
  const rate =
    pointsPerHour == null
      ? 2
      : Number.isFinite(pointsPerHour)
        ? Math.max(0, pointsPerHour)
        : 0;
  const volunteer = normalizePoints(
    Math.round(durationHours * rate * 100) / 100,
  );
  const attendee = normalizePoints(
    Math.round(durationHours * (legacyRate ? rate : rate / 2) * 100) / 100,
  );
  return { volunteer, attendee, durationHours };
}

type EventPointsBasis = {
  participation_points_per_hour_at_end?: number | null;
  participation_rate_version?: string;
};

export function usesLegacyEventParticipationRate(event?: EventPointsBasis) {
  return (
    event?.participation_rate_version === "legacy" &&
    event.participation_points_per_hour_at_end != null
  );
}

export function formatEventPointsSummary(
  startsAt: string,
  endsAt: string,
  event?: EventPointsBasis & {
    event_time_slots?: readonly { id: number }[] | null;
  },
): {
  label: string;
  compactLabel: string;
  title: string;
  ariaLabel: string;
} | null {
  if (event?.event_time_slots?.length) {
    return {
      label: "Per slot",
      compactLabel: "Per slot",
      title: "Participation points depend on Volunteer Time Slots",
      ariaLabel: "Participation points depend on Volunteer Time Slots",
    };
  }
  const legacyRate = usesLegacyEventParticipationRate(event);
  const { volunteer, attendee } = eventEstimatedPoints(
    startsAt,
    endsAt,
    legacyRate ? 1 : 2,
    legacyRate,
  );
  if (volunteer <= 0 && attendee <= 0) return null;

  const volStr = volunteer.toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });

  if (attendee === volunteer) {
    const label = formatPoints(volunteer, { maximumFractionDigits: 2 });
    return {
      label,
      compactLabel: `+${volStr}p`,
      title: `${label} participation`,
      ariaLabel: `${formatPointsAria(volunteer)} for participation`,
    };
  }

  if (attendee <= 0) {
    const label = formatPoints(volunteer, { maximumFractionDigits: 2 });
    return {
      label: `Up to ${label}`,
      compactLabel: `+${volStr}p`,
      title: `${label} Volunteer`,
      ariaLabel: `Up to ${formatPointsAria(volunteer)} for volunteering`,
    };
  }

  const attStr = attendee.toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });
  const attUnit = attendee === 1 ? "pt" : "pts";
  const volUnit = volunteer === 1 ? "pt" : "pts";
  return {
    label: `+${attStr}–${volStr} pts`,
    compactLabel: `+${attStr}–${volStr}p`,
    title: `+${attStr} ${attUnit} Attend · +${volStr} ${volUnit} Volunteer`,
    ariaLabel: `${formatPointsAria(attendee)} for attending, ${formatPointsAria(volunteer)} for volunteering`,
  };
}
