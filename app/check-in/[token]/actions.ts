"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

const TOKEN_RE = /^[0-9a-f-]{36}$/i;

export async function confirmAttendance(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const slotIds = formData
    .getAll("slot_ids")
    .filter((value): value is string => typeof value === "string")
    .map(Number);
  if (
    !TOKEN_RE.test(token) ||
    slotIds.some((id) => !Number.isSafeInteger(id) || id === 0)
  )
    return { ok: false } as const;
  const supabase = await createClient();
  const { data: event, error: lookupError } = await supabase
    .rpc("get_event_checkin", { p_token: token })
    .maybeSingle();
  if (lookupError || !event) return { ok: false } as const;
  const { error } = await supabase.rpc("confirm_event_attendance", {
    p_event_id: event.event_id,
    p_slot_ids: slotIds,
  });
  if (error) return { ok: false } as const;
  return {
    ok: true,
    cleared: event.has_time_slots && slotIds.length === 0,
  } as const;
}

export async function changeOfficerSignup(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const remove = formData.get("remove") === "true";
  const participationType = String(
    formData.get("participation_type") ?? "volunteer",
  );
  if (
    !TOKEN_RE.test(token) ||
    !["volunteer", "attendee"].includes(participationType)
  )
    return { ok: false, registered: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qr_change_event_signup", {
    p_token: token,
    p_remove: remove,
    p_participation_type: participationType,
  });
  if (error?.message === "QR signup is closed")
    return { ok: false, closed: true };
  if (!error) revalidatePath("/check-in/[token]", "page");
  return { ok: !error, registered: Boolean(data) };
}

export async function changeOfficerSlots(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const slotIds = formData
    .getAll("slot_ids")
    .filter((value): value is string => typeof value === "string")
    .map(Number);
  if (
    !TOKEN_RE.test(token) ||
    slotIds.some((id) => !Number.isSafeInteger(id) || id === 0)
  )
    return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("qr_set_event_time_slots", {
    p_token: token,
    p_slot_ids: slotIds,
  });
  if (error?.message === "QR signup is closed")
    return { ok: false, closed: true };
  if (!error) revalidatePath("/check-in/[token]", "page");
  return { ok: !error };
}

export async function submitMemberCheckIn(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const fullName = String(formData.get("full_name") ?? "");
  const email = String(formData.get("email") ?? "");
  if (!TOKEN_RE.test(token)) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_event_member_checkin", {
    p_token: token,
    p_full_name: fullName,
    p_email: email,
  });
  return { ok: !error };
}
