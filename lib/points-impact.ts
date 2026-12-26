// Informational confirmation copy for edits that change existing automatic
// Points. The database remains the authority for the actual recalculation.

export type EventSchedule = {
  event_date: string;
  start_time: string;
  end_time: string;
};

export type TaskPointsImpact = {
  activeAwardCount: number;
  correctableAwardCount: number;
  today: string;
};

export type RecurrencePointsImpactOccurrence = {
  recurrenceKey: string | null;
  officerIds: string[];
  activeOfficerIds?: string[];
};

export function recurrencePointsImpact(
  occurrences: RecurrencePointsImpactOccurrence[],
  scope: string,
  selectedKey: string | null | undefined,
) {
  const affected = occurrences.filter(({ recurrenceKey }) => {
    if (scope === "series") return true;
    if (scope === "following")
      return (
        recurrenceKey !== null &&
        selectedKey != null &&
        recurrenceKey >= selectedKey
      );
    return recurrenceKey === selectedKey;
  });
  return {
    correctableAwardCount: new Set(
      affected.flatMap(({ officerIds }) => officerIds),
    ).size,
    activeAwardCount: new Set(
      affected.flatMap(({ activeOfficerIds }) => activeOfficerIds ?? []),
    ).size,
  };
}

function officers(count: number) {
  return `${count} ${count === 1 ? "Officer" : "Officers"}`;
}

function points(value: number) {
  return `${value} ${value === 1 ? "Point" : "Points"}`;
}

export function eventPointsImpactMessage(
  original: EventSchedule,
  next: EventSchedule,
  affectedOfficerCount: number,
  recurrenceScheduleChanged = false,
) {
  if (affectedOfficerCount < 1) return null;
  const scheduleChanged =
    next.event_date !== original.event_date ||
    next.start_time !== original.start_time ||
    next.end_time !== original.end_time ||
    recurrenceScheduleChanged;
  if (!scheduleChanged) return null;
  return `Saving recalculates automatic participation Points for ${officers(affectedOfficerCount)} on the affected Event occurrence${affectedOfficerCount === 1 ? "" : "s"}.`;
}

export function taskPointsImpactMessage(
  original: { points: number; due_date: string },
  next: { points: string; due_date: string },
  impact: TaskPointsImpact,
) {
  const messages: string[] = [];
  const nextPoints = next.points.trim() === "" ? NaN : Number(next.points);
  if (
    impact.correctableAwardCount > 0 &&
    Number.isFinite(nextPoints) &&
    nextPoints >= 0 &&
    nextPoints !== original.points
  ) {
    messages.push(
      `Saving changes the automatic award for ${officers(impact.correctableAwardCount)} from ${points(original.points)} to ${points(nextPoints)}.`,
    );
  }
  return messages.length ? messages.join(" ") : null;
}
