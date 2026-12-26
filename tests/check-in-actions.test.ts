import { beforeEach, expect, it, vi } from "vitest";
import {
  changeOfficerSignup,
  changeOfficerSlots,
  confirmAttendance,
  submitMemberCheckIn,
} from "@/app/check-in/[token]/actions";
import CheckInConfirmedPage from "@/app/check-in/[token]/confirmed/page";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc }),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`Redirect to ${path}`);
  },
  notFound: () => {
    throw new Error("Not found");
  },
}));

const token = "00000000-0000-4000-8000-000000000001";
beforeEach(() => {
  rpc.mockReset();
});

it("redirects direct confirmation visits even with forged officer status", async () => {
  const request = {
    params: Promise.resolve({ token }),
    searchParams: Promise.resolve({ role: "officer", cleared: "1" }),
  };
  await expect(CheckInConfirmedPage(request)).rejects.toThrow(
    `Redirect to /check-in/${token}`,
  );
  expect(rpc).not.toHaveBeenCalled();
});

it.each([
  { hasSlots: false, slots: [], cleared: false },
  { hasSlots: true, slots: [12], cleared: false },
  { hasSlots: true, slots: [], cleared: true },
])(
  "derives officer confirmation from the Event and submitted slots %o",
  async ({ hasSlots, slots, cleared }) => {
    const form = new FormData();
    form.set("token", token);
    form.set("event_id", "88");
    for (const slot of slots) form.append("slot_ids", String(slot));
    rpc
      .mockReturnValueOnce({
        maybeSingle: async () => ({
          data: { event_id: 7, has_time_slots: hasSlots },
          error: null,
        }),
      })
      .mockResolvedValueOnce({ error: null });
    await expect(confirmAttendance(form)).resolves.toEqual({
      ok: true,
      cleared,
    });
    expect(rpc).toHaveBeenLastCalledWith("confirm_event_attendance", {
      p_event_id: 7,
      p_slot_ids: slots,
    });
  },
);

it("withholds confirmation when the officer write fails", async () => {
  const form = new FormData();
  form.set("token", token);
  rpc
    .mockReturnValueOnce({
      maybeSingle: async () => ({
        data: { event_id: 7, has_time_slots: true },
        error: null,
      }),
    })
    .mockResolvedValueOnce({ error: { message: "Unavailable" } });
  await expect(confirmAttendance(form)).resolves.toEqual({ ok: false });
});

it("confirms a member only after a successful write", async () => {
  const form = new FormData();
  form.set("token", token);
  form.set("full_name", "Test Member");
  form.set("email", "member@example.test");
  rpc
    .mockResolvedValueOnce({ error: { message: "Unavailable" } })
    .mockResolvedValueOnce({ error: null });
  await expect(submitMemberCheckIn(form)).resolves.toEqual({ ok: false });
  await expect(submitMemberCheckIn(form)).resolves.toEqual({ ok: true });
});

it("distinguishes a stale QR page from a capacity failure", async () => {
  const form = new FormData();
  form.set("token", token);
  rpc.mockResolvedValue({ error: { message: "QR signup is closed" } });
  for (const action of [changeOfficerSignup, changeOfficerSlots]) {
    await expect(action(form)).resolves.toMatchObject({
      ok: false,
      closed: true,
    });
  }
});
