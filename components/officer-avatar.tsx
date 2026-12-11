"use client";

import { useEffect, useState } from "react";
import {
  CAPYBARA_AVATAR_EVENT,
  CAPYBARA_AVATAR_STORAGE_KEY,
  DEFAULT_CAPYBARA_IMAGE,
  isCapybaraAvatarId,
  isValidHexColor,
  resolveOfficerAvatar,
  type CapybaraAvatarId,
} from "@/lib/capybara-avatars";

export type OfficerAvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

export type LocalAvatarPreference = {
  avatarId?: CapybaraAvatarId;
  bg?: string;
};

const SIZE_CLASSES: Record<OfficerAvatarSize, string> = {
  xs: "size-6 rounded-full",
  sm: "size-8 rounded-full",
  md: "size-10 rounded-full",
  lg: "size-12 rounded-full",
  xl: "size-16 rounded-full",
};

function parseStoredPreference(
  rawValue: unknown,
): LocalAvatarPreference | null {
  if (isCapybaraAvatarId(rawValue)) {
    return { avatarId: rawValue };
  }
  if (rawValue && typeof rawValue === "object") {
    const candidate = rawValue as Record<string, unknown>;
    const avatarId = isCapybaraAvatarId(candidate.avatarId)
      ? candidate.avatarId
      : undefined;
    const bg = isValidHexColor(candidate.bg) ? candidate.bg : undefined;
    if (avatarId || bg) return { avatarId, bg };
  }
  return null;
}

export function readLocalAvatarPreference(
  officerId: number,
): LocalAvatarPreference | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CAPYBARA_AVATAR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return parseStoredPreference(parsed[String(officerId)]);
  } catch {
    return null;
  }
}

export function readLocalAvatarOverride(
  officerId: number,
): CapybaraAvatarId | null {
  return readLocalAvatarPreference(officerId)?.avatarId ?? null;
}

export function writeLocalAvatarPreference(
  officerId: number,
  preference: LocalAvatarPreference | null,
) {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(CAPYBARA_AVATAR_STORAGE_KEY);
    let parsed: Record<string, unknown> = {};
    if (raw) {
      try {
        const value: unknown = JSON.parse(raw);
        if (value && typeof value === "object" && !Array.isArray(value))
          parsed = value as Record<string, unknown>;
      } catch {
        // Replace malformed preferences with a new map.
      }
    }
    if (!preference || (!preference.avatarId && !preference.bg)) {
      delete parsed[String(officerId)];
    } else {
      parsed[String(officerId)] = {
        ...(preference.avatarId ? { avatarId: preference.avatarId } : {}),
        ...(preference.bg && isValidHexColor(preference.bg)
          ? { bg: preference.bg }
          : {}),
      };
    }
    window.localStorage.setItem(
      CAPYBARA_AVATAR_STORAGE_KEY,
      JSON.stringify(parsed),
    );
    window.dispatchEvent(
      new CustomEvent(CAPYBARA_AVATAR_EVENT, {
        detail: { officerId, preference },
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function writeLocalAvatarOverride(
  officerId: number,
  avatarId: CapybaraAvatarId | null,
) {
  const existing = readLocalAvatarPreference(officerId);
  if (avatarId === null) {
    writeLocalAvatarPreference(
      officerId,
      existing?.bg ? { bg: existing.bg } : null,
    );
    return;
  }
  writeLocalAvatarPreference(officerId, {
    ...existing,
    avatarId,
  });
}

export function OfficerAvatar({
  officerId,
  name,
  avatarKey,
  avatarBg,
  size = "sm",
  className = "",
}: {
  officerId: number;
  name: string;
  avatarKey?: string | null;
  avatarBg?: string | null;
  size?: OfficerAvatarSize;
  className?: string;
}) {
  const [preference, setPreference] = useState<LocalAvatarPreference | null>(
    null,
  );
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    const sync = () => {
      setPreference(readLocalAvatarPreference(officerId));
      setImageError(false);
    };
    sync();
    const onCustomEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ officerId?: number }>).detail;
      if (!detail || detail.officerId === officerId) sync();
    };
    window.addEventListener(CAPYBARA_AVATAR_EVENT, onCustomEvent);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CAPYBARA_AVATAR_EVENT, onCustomEvent);
      window.removeEventListener("storage", sync);
    };
  }, [officerId]);

  const avatar = resolveOfficerAvatar(
    officerId,
    preference?.avatarId ?? avatarKey,
  );
  const resolvedBg =
    preference?.bg ?? (isValidHexColor(avatarBg) ? avatarBg : avatar.bg);
  const imageSrc =
    avatar.assetReady && !imageError
      ? avatar.imagePath
      : DEFAULT_CAPYBARA_IMAGE;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-border ${SIZE_CLASSES[size]} ${className}`}
      style={{ backgroundColor: resolvedBg }}
      title={`${name} · ${avatar.label}`}
      data-officer-avatar={avatar.id}
      data-officer-avatar-bg={resolvedBg}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageSrc}
        loading="lazy"
        alt=""
        aria-hidden="true"
        className="size-full object-cover"
        style={{ imageRendering: "pixelated" }}
        onError={() => setImageError(true)}
      />
    </span>
  );
}
