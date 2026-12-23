// @vitest-environment jsdom

import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CAPYBARA_AVATARS,
  CAPYBARA_AVATAR_CATEGORIES,
  CAPYBARA_BG_PRESETS,
  DEFAULT_CAPYBARA_IMAGE,
  defaultAvatarIdForOfficer,
  isValidHexColor,
  resolveOfficerAvatar,
} from "@/lib/capybara-avatars";
import {
  OfficerAvatar,
  OfficerAvatarProvider,
} from "@/components/officers/officer-avatar";
import OfficerAvatarPicker from "@/components/officers/officer-avatar-picker";

const saveOfficerAvatar = vi.hoisted(() => vi.fn());
vi.mock("@/app/(protected)/officers/avatar-actions", () => ({
  saveOfficerAvatar,
}));

const legacyStorageKey = "cappy-hub-avatar-overrides-v1";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

describe("8-bit capybara avatar catalog & picker", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    window.localStorage.clear();
    saveOfficerAvatar.mockReset().mockResolvedValue(true);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  it("defines 50 ready capybaras across 5 categories with every PNG present on disk", () => {
    expect(CAPYBARA_AVATARS).toHaveLength(50);
    expect(CAPYBARA_AVATAR_CATEGORIES).toHaveLength(5);
    expect(new Set(CAPYBARA_AVATARS.map((a) => a.id)).size).toBe(50);
    expect(new Set(CAPYBARA_AVATARS.map((a) => a.filename)).size).toBe(50);
    expect(CAPYBARA_AVATARS.every((a) => a.assetReady)).toBe(true);
    for (const category of CAPYBARA_AVATAR_CATEGORIES) {
      expect(
        CAPYBARA_AVATARS.filter((a) => a.category === category.id),
      ).toHaveLength(10);
    }
    for (const avatar of CAPYBARA_AVATARS) {
      const fullPath = path.join(
        process.cwd(),
        "public",
        avatar.imagePath.replace(/^\//, ""),
      );
      expect(fs.existsSync(fullPath), `Missing ${avatar.imagePath}`).toBe(true);
    }
    expect(CAPYBARA_BG_PRESETS.every((p) => isValidHexColor(p.hex))).toBe(true);
    expect(DEFAULT_CAPYBARA_IMAGE).toBe("/avatars/capybaras/cappy_cappy.png");

    const defaults = Array.from({ length: 20 }, (_, i) =>
      resolveOfficerAvatar(i + 1),
    );
    expect(new Set(defaults.map((avatar) => avatar.id)).size).toBeGreaterThan(
      10,
    );
    expect(new Set(defaults.map((avatar) => avatar.bg)).size).toBeGreaterThan(
      5,
    );
    expect(resolveOfficerAvatar(-1001)).toEqual(resolveOfficerAvatar(-1001));
    expect(resolveOfficerAvatar(7, "wizard").id).toBe("wizard");
    expect(resolveOfficerAvatar(7, "unknown-id").id).toBe(
      defaultAvatarIdForOfficer(7),
    );
  });

  it("previews draft changes inside the picker and only persists on Save avatar", async () => {
    await act(async () => {
      root.render(
        <div>
          <OfficerAvatar officerId={42} name="Emiliano" size="sm" />
          <OfficerAvatarPicker
            officerId={42}
            officerName="Emiliano"
            isOwnProfile
          />
        </div>,
      );
    });

    const avatarEl = host.querySelector("[data-officer-avatar]");
    const imgEl = avatarEl?.querySelector("img");
    expect(avatarEl?.className).toContain("rounded-full");
    const defaultAvatar = resolveOfficerAvatar(42);
    expect(imgEl?.getAttribute("src")).toBe(defaultAvatar.imagePath);

    const toggleButton = Array.from(host.querySelectorAll("button")).find(
      (btn) => btn.textContent?.includes("Customize avatar"),
    );
    expect(toggleButton).toBeTruthy();

    await act(async () => {
      toggleButton!.click();
    });

    const slateSwatch = host.querySelector(
      'button[aria-pressed][aria-label="Midnight Slate"]',
    ) as HTMLButtonElement | null;
    expect(slateSwatch).toBeTruthy();

    await act(async () => {
      slateSwatch!.click();
    });

    const fantasyTab = Array.from(
      host.querySelectorAll("button[aria-pressed]"),
    ).find((tab) => tab.textContent?.includes("Fantasy & Fun")) as
      HTMLButtonElement | undefined;
    expect(fantasyTab).toBeTruthy();

    await act(async () => {
      fantasyTab!.click();
    });

    const wizardOption = Array.from(
      host.querySelectorAll("button[aria-pressed]"),
    ).find((btn) => btn.textContent?.includes("Algo Wizard")) as
      HTMLButtonElement | undefined;
    expect(wizardOption).toBeTruthy();

    await act(async () => {
      wizardOption!.click();
    });

    const previewEl = host.querySelector("[data-avatar-preview]");
    expect(previewEl?.getAttribute("data-avatar-preview")).toBe("wizard");
    expect(previewEl?.getAttribute("data-avatar-preview-bg")).toBe("#1e293b");
    expect(avatarEl?.getAttribute("data-officer-avatar")).toBe(
      defaultAvatar.id,
    );
    expect(saveOfficerAvatar).not.toHaveBeenCalled();

    const saveButton = Array.from(host.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("Save avatar"),
    ) as HTMLButtonElement | undefined;
    expect(saveButton).toBeTruthy();
    expect(saveButton?.disabled).toBe(false);

    await act(async () => {
      saveButton!.click();
    });

    expect(saveOfficerAvatar).toHaveBeenCalledWith(42, "wizard", "#1e293b");
    expect(host.textContent).toContain("Customize avatar");
  });

  it("renders saved avatar and background independently of the viewer's browser storage", async () => {
    window.localStorage.setItem(
      legacyStorageKey,
      JSON.stringify({ 42: { avatarId: "coder", bg: "#ff0000" } }),
    );
    await act(async () => {
      root.render(
        <OfficerAvatarProvider
          preferences={{ 42: { avatarKey: "wizard", avatarBg: "#1e293b" } }}
        >
          <OfficerAvatar officerId={42} name="Emiliano" />
        </OfficerAvatarProvider>,
      );
    });
    const avatar = host.querySelector("[data-officer-avatar]");
    expect(avatar?.getAttribute("data-officer-avatar")).toBe("wizard");
    expect(avatar?.getAttribute("data-officer-avatar-bg")).toBe("#1e293b");
    expect(avatar?.querySelector("img")?.getAttribute("src")).toBe(
      "/avatars/capybaras/cappy_wizard.png",
    );
  });

  it("prefills a legacy choice for the owner without publishing it until saved", async () => {
    const legacy = { 42: { avatarId: "wizard", bg: "#123456" } };
    window.localStorage.setItem(legacyStorageKey, JSON.stringify(legacy));
    await act(async () => {
      root.render(
        <OfficerAvatarPicker
          officerId={42}
          officerName="Emiliano"
          isOwnProfile
        />,
      );
    });
    const button = (text: string) =>
      Array.from(host.querySelectorAll("button")).find((item) =>
        item.textContent?.includes(text),
      );
    await act(async () => button("Customize avatar")?.click());
    expect(
      host
        .querySelector("[data-avatar-preview]")
        ?.getAttribute("data-avatar-preview-bg"),
    ).toBe("#123456");
    expect(saveOfficerAvatar).not.toHaveBeenCalled();

    saveOfficerAvatar.mockResolvedValueOnce(false);
    await act(async () => button("Save avatar")?.click());
    expect(button("Save avatar")).toBeDefined();
    expect(JSON.parse(window.localStorage.getItem(legacyStorageKey)!)).toEqual(
      legacy,
    );

    await act(async () => button("Save avatar")?.click());
    expect(saveOfficerAvatar).toHaveBeenLastCalledWith(42, "wizard", "#123456");
    expect(JSON.parse(window.localStorage.getItem(legacyStorageKey)!)).toEqual(
      {},
    );
  });
});
