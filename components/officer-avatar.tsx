"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import {
  DEFAULT_CAPYBARA_IMAGE,
  resolveOfficerAvatar,
} from "@/lib/capybara-avatars";

export type OfficerAvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

type OfficerAvatarPreferences = Record<
  number,
  { avatarKey: string; avatarBg: string }
>;

const OfficerAvatarContext = createContext<OfficerAvatarPreferences>({});

export function OfficerAvatarProvider({
  preferences,
  children,
}: {
  preferences: OfficerAvatarPreferences;
  children: ReactNode;
}) {
  return (
    <OfficerAvatarContext value={preferences}>{children}</OfficerAvatarContext>
  );
}

export function useOfficerAvatarPreference(officerId: number) {
  return useContext(OfficerAvatarContext)[officerId];
}

const SIZE_CLASSES: Record<OfficerAvatarSize, string> = {
  xs: "size-6 rounded-full",
  sm: "size-8 rounded-full",
  md: "size-10 rounded-full",
  lg: "size-12 rounded-full",
  xl: "size-16 rounded-full",
};

export function OfficerAvatar({
  officerId,
  name,
  size = "sm",
  className = "",
}: {
  officerId: number;
  name: string;
  size?: OfficerAvatarSize;
  className?: string;
}) {
  const preference = useOfficerAvatarPreference(officerId);
  const avatar = resolveOfficerAvatar(officerId, preference?.avatarKey);
  const resolvedBg = preference?.avatarBg ?? avatar.bg;
  const [failedImage, setFailedImage] = useState<string>();
  const imageSrc =
    avatar.assetReady && failedImage !== avatar.imagePath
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
        onError={() => setFailedImage(avatar.imagePath)}
      />
    </span>
  );
}
