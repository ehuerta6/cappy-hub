"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isCapybaraAvatarId, isValidHexColor } from "@/lib/capybara-avatars";

export async function saveOfficerAvatar(
  officerId: number,
  avatarKey: string | null,
  avatarBg: string | null,
) {
  if (!Number.isSafeInteger(officerId)) return false;
  if (
    !(avatarKey === null && avatarBg === null) &&
    (!isCapybaraAvatarId(avatarKey) || !isValidHexColor(avatarBg))
  ) {
    return false;
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_officer_avatar", {
    p_officer_id: officerId,
    p_avatar_key: avatarKey ?? undefined,
    p_avatar_bg: avatarBg ?? undefined,
  });
  if (error) return false;
  refresh();
  return true;
}
