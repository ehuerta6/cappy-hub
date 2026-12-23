import { describe, expect, it } from "vitest";
import { eventHasEnded, eventStatus } from "@/lib/event-status";

describe("event attendance timing", () => {
  it("keeps attendance closed after a cancelled Event has ended", () => {
    const event = {
      status: "cancelled" as const,
      starts_at: "2026-12-22T09:00:00.000Z",
      ends_at: "2026-12-22T11:00:00.000Z",
      event_date: "2026-12-22",
      deleted_at: null,
    };

    expect(eventStatus(event, Date.parse("2026-12-23T12:00:00.000Z"))).toBe(
      "cancelled",
    );
    expect(eventHasEnded(event, Date.parse("2026-12-23T12:00:00.000Z"))).toBe(
      true,
    );
  });
});
