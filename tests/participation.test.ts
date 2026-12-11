import { describe, expect, it } from "vitest";
import {
  displayPoints,
  eventEstimatedPoints,
  formatEventPointsSummary,
  formatPoints,
  formatPointsAria,
} from "@/lib/participation";

describe("participation points helpers", () => {
  it("normalizes non-finite values and -0 in displayPoints and formatPoints", () => {
    expect(displayPoints(0)).toBe("0");
    expect(displayPoints(-0)).toBe("0");
    expect(displayPoints(Number.NaN)).toBe("0");
    expect(displayPoints(Number.POSITIVE_INFINITY)).toBe("0");
    expect(displayPoints(3)).toBe("+3");
    expect(displayPoints(-2.5)).toBe("-2.5");

    expect(formatPoints(1)).toBe("+1 pt");
    expect(formatPoints(2)).toBe("+2 pts");
    expect(formatPoints(-1)).toBe("-1 pt");
    expect(formatPoints(0)).toBe("0 pts");
    expect(formatPoints(-0)).toBe("0 pts");
    expect(formatPoints(Number.NaN)).toBe("0 pts");
    expect(formatPointsAria(1)).toBe("1 point");
    expect(formatPointsAria(2.5)).toBe("2.5 points");
  });

  it("guards negative, NaN, and reversed timestamp inputs in eventEstimatedPoints", () => {
    expect(
      eventEstimatedPoints(
        "2026-10-10T18:00:00.000Z",
        "2026-10-10T20:00:00.000Z",
        Number.NaN,
      ),
    ).toEqual({ volunteer: 0, attendee: 0, durationHours: 2 });

    expect(
      eventEstimatedPoints(
        "2026-10-10T18:00:00.000Z",
        "2026-10-10T20:00:00.000Z",
        -4,
      ),
    ).toEqual({ volunteer: 0, attendee: 0, durationHours: 2 });

    expect(
      eventEstimatedPoints(
        "2026-10-10T20:00:00.000Z",
        "2026-10-10T18:00:00.000Z",
        2,
      ),
    ).toEqual({ volunteer: 0, attendee: 0, durationHours: 0 });
  });

  it("computes elapsed UTC duration accurately across DST transitions", () => {
    // 2026-11-01 is America/Denver fall-back day: 01:00 MDT (-06:00) to 03:00 MST (-07:00) = 3 elapsed hours.
    const result = eventEstimatedPoints(
      "2026-11-01T01:00:00-06:00",
      "2026-11-01T03:00:00-07:00",
      2,
    );
    expect(result).toEqual({ volunteer: 6, attendee: 3, durationHours: 3 });
  });

  it("formats standard event ranges, single-point phrasing, and tiny volunteer-only durations cleanly", () => {
    const standard = formatEventPointsSummary(
      "2026-10-10T18:00:00.000Z",
      "2026-10-10T19:00:00.000Z",
    );
    expect(standard).toEqual({
      label: "+1–2 pts",
      compactLabel: "+1–2p",
      title: "+1 pt Attend · +2 pts Volunteer",
      ariaLabel: "1 point for attending, 2 points for volunteering",
    });

    // Very short event (12s) where attendee rounds to 0 and volunteer rounds to 0.01
    const tiny = formatEventPointsSummary(
      "2026-10-10T18:00:00.000Z",
      "2026-10-10T18:00:12.000Z",
    );
    expect(tiny?.label).toBe("Up to +0.01 pts");
    expect(tiny?.compactLabel).toBe("+0.01p");
    expect(tiny?.ariaLabel).toBe("Up to 0.01 points for volunteering");
  });

  it("uses the canonical legacy rate only for processed legacy Events", () => {
    const start = "2026-10-10T18:00:00.000Z";
    const end = "2026-10-10T20:00:00.000Z";
    expect(
      formatEventPointsSummary(start, end, {
        participation_rate_version: "legacy",
        participation_points_per_hour_at_end: 1,
      })?.label,
    ).toBe("+2 pts");
    expect(
      formatEventPointsSummary(start, end, {
        participation_rate_version: "legacy",
        participation_points_per_hour_at_end: null,
      })?.label,
    ).toBe("+2–4 pts");
    expect(
      formatEventPointsSummary(start, end, {
        event_time_slots: [{ id: 1 }],
      })?.label,
    ).toBe("Per slot");
  });
});
