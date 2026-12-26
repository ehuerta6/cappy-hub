// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import OfficerCheckInForm from "@/app/check-in/[token]/officer-check-in-form";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/check-in/[token]/actions", () => ({
  changeOfficerSlots: vi.fn(),
  changeOfficerSignup: vi.fn(),
  confirmAttendance: vi.fn(),
}));

const props = {
  eventId: 1,
  token: "test",
  eventSchedule: "9–11",
  participationType: "volunteer",
  checkedInAt: null,
  absentAt: null,
};
const slots = ["09:00", "09:30"].map((label, i) => ({
  id: i + 1,
  position: i + 1,
  label,
  registered: false,
  checkedInAt: null,
  absentAt: null,
  starts_at: "2026-12-01T" + label + ":00Z",
  ends_at: "2026-12-01T10:00:00Z",
}));

it("identifies overlapping QR shifts and enables saving after correction", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <OfficerCheckInForm
          {...props}
          slots={slots}
          registered={false}
          hasTimeSlots
          ended={false}
        />,
      ),
    );
    const save = host.querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    )!;
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[type="button"]')!.click(),
    );
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      "09:00 overlaps 09:30",
    );
    expect(save.disabled).toBe(true);
    const first = host.querySelector(
      "input[type=checkbox]",
    ) as HTMLInputElement;
    await act(async () => first.click());
    expect(save.disabled).toBe(false);
    await act(async () => first.click());
    expect(save.disabled).toBe(true);
    await act(async () =>
      root.render(
        <OfficerCheckInForm
          {...props}
          slots={slots}
          registered={false}
          hasTimeSlots
          ended
        />,
      ),
    );
    expect(host.textContent).toContain("Contact a Lead");
    expect(host.querySelector("button")).toBeNull();
    await act(async () =>
      root.render(
        <OfficerCheckInForm
          {...props}
          slots={[]}
          registered
          hasTimeSlots={false}
          ended
        />,
      ),
    );
    expect(host.textContent).toContain("Confirm attendance");
    expect(host.textContent).not.toContain("Manage signup");
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
