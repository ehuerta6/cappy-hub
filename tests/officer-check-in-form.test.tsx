// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import OfficerCheckInForm from "@/app/check-in/[token]/officer-check-in-form";

const refresh = vi.hoisted(() => vi.fn());
const changeOfficerSlots = vi.hoisted(() => vi.fn());
const changeOfficerSignup = vi.hoisted(() => vi.fn());
const confirmAttendance = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/check-in/[token]/actions", () => ({
  changeOfficerSlots,
  changeOfficerSignup,
  confirmAttendance,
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

it("directs Officers to a Lead when a stale QR form submits after Event end", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  refresh.mockReset();
  changeOfficerSignup.mockReset();
  changeOfficerSlots.mockReset();

  // 1. Registered Officer trying to cancel via Manage signup after cutoff keeps attendance open.
  changeOfficerSignup.mockResolvedValueOnce({ ok: false, closed: true });
  const host1 = document.createElement("div");
  const root1 = createRoot(host1);
  try {
    await act(async () =>
      root1.render(
        <OfficerCheckInForm
          {...props}
          slots={[]}
          registered
          hasTimeSlots={false}
          ended={false}
        />,
      ),
    );
    const cancelBtn = Array.from(host1.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("Cancel signup"),
    )!;
    await act(async () => cancelBtn.click());
    expect(host1.textContent).toContain(
      "Signup is closed. Contact a Lead for roster changes.",
    );
    expect(host1.textContent).not.toContain("Manage signup");
    expect(host1.textContent).not.toContain("Event or a Time Slot is full");
    expect(host1.textContent).toContain("Confirm attendance");
    expect(refresh).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root1.unmount());
  }

  // 2. Unregistered Officer submitting a slotted form left open across cutoff.
  changeOfficerSlots.mockResolvedValueOnce({ ok: false, closed: true });
  const host2 = document.createElement("div");
  const root2 = createRoot(host2);
  try {
    await act(async () =>
      root2.render(
        <OfficerCheckInForm
          {...props}
          slots={[slots[0]]}
          registered={false}
          hasTimeSlots
          ended={false}
        />,
      ),
    );
    const checkbox = host2.querySelector<HTMLInputElement>(
      "input[type=checkbox]",
    )!;
    await act(async () => checkbox.click());
    const form = host2.querySelector<HTMLFormElement>("form")!;
    await act(async () => form.requestSubmit());
    expect(host2.textContent).toContain(
      "Signup is closed. Contact a Lead for roster changes.",
    );
    expect(host2.querySelector("form")).toBeNull();
    expect(host2.textContent).not.toContain("Event or a Time Slot is full");
    expect(refresh).toHaveBeenCalledTimes(2);
  } finally {
    await act(async () => root2.unmount());
    vi.unstubAllGlobals();
  }
});
