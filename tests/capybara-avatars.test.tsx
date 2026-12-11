// @vitest-environment jsdom

import fs from "node:fs";
import path from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CAPYBARA_AVATARS,
  CAPYBARA_AVATAR_CATEGORIES,
  CAPYBARA_AVATAR_STORAGE_KEY,
  CAPYBARA_BG_PRESETS,
  DEFAULT_CAPYBARA_IMAGE,
  defaultAvatarIdForOfficer,
  isValidHexColor,
  resolveOfficerAvatar,
} from "@/lib/capybara-avatars";
import { OfficerAvatar } from "@/components/officer-avatar";
import OfficerAvatarPicker from "@/components/officer-avatar-picker";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

describe("8-bit capybara avatar catalog & picker", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    window.localStorage.clear();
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

  it("defines 50 ready capybaras across 5 categories with cappy_cappy.png as default and every PNG present on disk", () => {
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

    expect(defaultAvatarIdForOfficer(7)).toBe("classic");
    expect(resolveOfficerAvatar(7, "wizard").id).toBe("wizard");
    expect(resolveOfficerAvatar(7, "unknown-id").id).toBe("classic");
  });

  it("previews draft changes inside the picker and only persists on Save avatar", async () => {
    await act(async () => {
      root.render(
        <div>
          <OfficerAvatar officerId={42} name="Emiliano" size="sm" />
          <OfficerAvatarPicker officerId={42} officerName="Emiliano" />
        </div>,
      );
    });

    const avatarEl = host.querySelector("[data-officer-avatar]");
    const imgEl = avatarEl?.querySelector("img");
    expect(avatarEl?.className).toContain("rounded-full");
    expect(imgEl?.getAttribute("src")).toBe(
      "/avatars/capybaras/cappy_cappy.png",
    );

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

    // Draft preview updates, but persisted OfficerAvatar and localStorage remain untouched until Save
    const previewEl = host.querySelector("[data-avatar-preview]");
    expect(previewEl?.getAttribute("data-avatar-preview")).toBe("wizard");
    expect(previewEl?.getAttribute("data-avatar-preview-bg")).toBe("#1e293b");
    expect(avatarEl?.getAttribute("data-officer-avatar")).toBe("classic");
    expect(window.localStorage.getItem(CAPYBARA_AVATAR_STORAGE_KEY)).toBeNull();

    const saveButton = Array.from(host.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("Save avatar"),
    ) as HTMLButtonElement | undefined;
    expect(saveButton).toBeTruthy();
    expect(saveButton?.disabled).toBe(false);

    await act(async () => {
      saveButton!.click();
    });

    expect(avatarEl?.getAttribute("data-officer-avatar")).toBe("wizard");
    expect(avatarEl?.getAttribute("data-officer-avatar-bg")).toBe("#1e293b");
    expect(avatarEl?.querySelector("img")?.getAttribute("src")).toBe(
      "/avatars/capybaras/cappy_wizard.png",
    );
    expect(
      JSON.parse(
        window.localStorage.getItem(CAPYBARA_AVATAR_STORAGE_KEY) ?? "{}",
      )["42"],
    ).toEqual({ avatarId: "wizard", bg: "#1e293b" });
  });
});
