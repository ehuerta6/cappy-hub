import { isCapybaraAvatarId, isValidHexColor } from "@/lib/capybara-avatars";

const storageKey = "cappy-hub-avatar-overrides-v1";

export function readLegacyOfficerAvatar(officerId: number) {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "{}")?.[
      officerId
    ];
    if (isCapybaraAvatarId(raw)) return { avatarKey: raw };
    if (!raw || typeof raw !== "object") return null;
    const avatarKey =
      "avatarId" in raw && isCapybaraAvatarId(raw.avatarId)
        ? raw.avatarId
        : undefined;
    const avatarBg =
      "bg" in raw && isValidHexColor(raw.bg) ? raw.bg : undefined;
    return { avatarKey, avatarBg };
  } catch {
    return null;
  }
}

export function clearLegacyOfficerAvatar(officerId: number) {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    if (
      stored &&
      typeof stored === "object" &&
      Object.hasOwn(stored, officerId)
    ) {
      delete stored[officerId];
      localStorage.setItem(storageKey, JSON.stringify(stored));
    }
  } catch {
    // The saved profile is authoritative even if browser storage is unavailable.
  }
}
