"use client";

import { useState, useTransition } from "react";
import { Check, Palette, RotateCcw, Sparkles, X } from "lucide-react";
import {
  CAPYBARA_AVATARS,
  CAPYBARA_AVATAR_CATEGORIES,
  CAPYBARA_BG_PRESETS,
  DEFAULT_CAPYBARA_IMAGE,
  defaultAvatarIdForOfficer,
  isValidHexColor,
  resolveOfficerAvatar,
  type CapybaraAvatarCategory,
  type CapybaraAvatarId,
} from "@/lib/capybara-avatars";
import { emitToast } from "@/components/toast-region";
import { CappyMascot } from "@/components/cappy-mascot";
import { useOfficerAvatarPreference } from "./officer-avatar";
import {
  clearLegacyOfficerAvatar,
  readLegacyOfficerAvatar,
} from "@/lib/legacy-officer-avatar";
import { saveOfficerAvatar } from "@/app/(protected)/officers/avatar-actions";

export default function OfficerAvatarPicker({
  officerId,
  officerName,
  isOwnProfile,
}: {
  officerId: number;
  officerName: string;
  isOwnProfile: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<
    "all" | CapybaraAvatarCategory
  >("all");
  const preference = useOfficerAvatarPreference(officerId);
  const [pending, startTransition] = useTransition();
  const [draftAvatarId, setDraftAvatarId] = useState<CapybaraAvatarId | null>(
    null,
  );
  const [draftBg, setDraftBg] = useState<string | null>(null);

  const savedAvatar = resolveOfficerAvatar(officerId, preference?.avatarKey);
  const savedBg = preference?.avatarBg ?? savedAvatar.bg;
  const defaultId = defaultAvatarIdForOfficer(officerId);
  const defaultAvatar = resolveOfficerAvatar(officerId, defaultId);

  const previewAvatar = resolveOfficerAvatar(
    officerId,
    draftAvatarId ?? savedAvatar.id,
  );
  const previewBg = draftBg ?? savedBg;

  const hasUnsavedChanges =
    previewAvatar.id !== savedAvatar.id ||
    previewBg.toLowerCase() !== savedBg.toLowerCase();
  const isAtDefault =
    previewAvatar.id === defaultId &&
    previewBg.toLowerCase() === defaultAvatar.bg.toLowerCase();

  const readyAvatars = CAPYBARA_AVATARS.filter((item) => item.assetReady);
  const availableCategories = CAPYBARA_AVATAR_CATEGORIES.filter((cat) =>
    readyAvatars.some((item) => item.category === cat.id),
  );
  const visibleAvatars =
    activeCategory === "all"
      ? readyAvatars
      : readyAvatars.filter((item) => item.category === activeCategory);

  function openPicker() {
    const legacy =
      isOwnProfile && !preference ? readLegacyOfficerAvatar(officerId) : null;
    const initialAvatar = resolveOfficerAvatar(
      officerId,
      legacy?.avatarKey ?? savedAvatar.id,
    );
    setDraftAvatarId(initialAvatar.id);
    setDraftBg(
      legacy?.avatarBg ?? (legacy?.avatarKey ? initialAvatar.bg : savedBg),
    );
    setOpen(true);
  }

  function closePicker() {
    setDraftAvatarId(null);
    setDraftBg(null);
    setOpen(false);
  }

  function selectDraftAvatar(id: CapybaraAvatarId) {
    setDraftAvatarId(id);
  }

  function selectDraftBg(hex: string) {
    if (!isValidHexColor(hex)) return;
    setDraftBg(hex);
  }

  function resetDraftToDefault() {
    setDraftAvatarId(defaultId);
    setDraftBg(defaultAvatar.bg);
  }

  function saveAvatar() {
    startTransition(async () => {
      try {
        const saved = await saveOfficerAvatar(
          officerId,
          isAtDefault ? null : previewAvatar.id,
          isAtDefault ? null : previewBg,
        );
        if (!saved) {
          emitToast("Could not save your avatar. Try again.");
          return;
        }
        if (isOwnProfile) clearLegacyOfficerAvatar(officerId);
        emitToast(
          isAtDefault ? "Avatar reset to default" : "Avatar saved",
          "success",
          {
            celebrate: !isAtDefault,
          },
        );
        closePicker();
      } catch {
        emitToast("Could not save your avatar. Try again.");
      }
    });
  }

  return (
    <div className="space-y-3 border-t border-border/80 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-surface-muted text-secondary">
            <Sparkles aria-hidden="true" size={14} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">
              Capybara avatar
            </p>
            <p className="truncate text-xs text-muted">
              {savedAvatar.label} · {savedAvatar.mood}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => (open ? closePicker() : openPicker())}
          disabled={pending}
          aria-expanded={open}
          className="button-secondary inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
        >
          {open ? (
            <>
              <X aria-hidden="true" size={13} />
              Cancel
            </>
          ) : (
            <>
              <Palette aria-hidden="true" size={13} />
              Customize avatar
            </>
          )}
        </button>
      </div>

      {open && (
        <fieldset
          disabled={pending}
          className="relative grid min-w-0 gap-4 overflow-hidden rounded-xl border border-border bg-surface-muted/40 p-4 lg:grid-cols-[15.5rem_minmax(0,1fr)]"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-2 hidden opacity-90 xl:block"
          >
            <CappyMascot scene="sidePeek" height={56} />
          </span>
          {/* Left column: live draft preview + background color + save actions */}
          <div className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-surface p-3.5">
            <div className="space-y-4">
              <div className="flex items-center gap-3 lg:flex-col lg:text-center">
                <span
                  data-avatar-preview={previewAvatar.id}
                  data-avatar-preview-bg={previewBg}
                  className="size-16 shrink-0 overflow-hidden rounded-full border-2 border-border shadow-xs lg:size-20"
                  style={{ backgroundColor: previewBg }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewAvatar.imagePath || DEFAULT_CAPYBARA_IMAGE}
                    alt=""
                    aria-hidden="true"
                    className="size-full object-cover"
                    style={{ imageRendering: "pixelated" }}
                  />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {previewAvatar.label}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {previewAvatar.mood}
                  </p>
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <Palette
                      aria-hidden="true"
                      size={13}
                      className="text-muted"
                    />
                    Background
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface-muted/60 px-2 py-0.5 text-[11px] font-medium text-secondary hover:border-border-strong">
                    <input
                      type="color"
                      aria-label="Custom avatar background color"
                      value={previewBg}
                      onChange={(event) =>
                        selectDraftBg(event.currentTarget.value)
                      }
                      className="size-4 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                    <code className="text-[11px] uppercase text-muted">
                      {previewBg}
                    </code>
                  </label>
                </div>

                <div
                  role="group"
                  aria-label="Preset avatar background colors"
                  className="grid grid-cols-6 gap-2"
                >
                  {CAPYBARA_BG_PRESETS.map((swatch) => {
                    const selected =
                      previewBg.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        aria-pressed={selected}
                        aria-label={swatch.name}
                        title={swatch.name}
                        onClick={() => selectDraftBg(swatch.hex)}
                        className={`!size-7 !min-h-0 !w-7 !h-7 justify-self-center !rounded-full border !p-0 transition-transform ${
                          selected
                            ? "scale-110 !border-brand ring-2 ring-brand ring-offset-2 ring-offset-surface"
                            : "!border-border-strong hover:scale-105"
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <button
                type="button"
                onClick={saveAvatar}
                disabled={pending || !hasUnsavedChanges}
                className="button-primary inline-flex !min-h-9 w-full items-center justify-center gap-1.5 !rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                <Check aria-hidden="true" size={13} />
                {pending ? "Saving avatar…" : "Save avatar"}
              </button>
              {!isAtDefault && (
                <button
                  type="button"
                  onClick={resetDraftToDefault}
                  className="button-secondary inline-flex !min-h-8 w-full items-center justify-center gap-1.5 !rounded-lg border px-2.5 py-1 text-xs font-medium"
                >
                  <RotateCcw aria-hidden="true" size={12} />
                  Reset to default
                </button>
              )}
            </div>
          </div>

          {/* Right column: wide category-filtered gallery */}
          {readyAvatars.length > 1 && (
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {availableCategories.length > 1 && (
                  <div
                    role="group"
                    aria-label="Filter capybaras by category"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    <button
                      type="button"
                      aria-pressed={activeCategory === "all"}
                      onClick={() => setActiveCategory("all")}
                      className={`!min-h-0 !rounded-full border !px-3 !py-1 text-xs font-medium transition-colors ${
                        activeCategory === "all"
                          ? "!border-brand !bg-brand-bg !text-foreground"
                          : "!border-border !bg-surface !text-secondary hover:!border-border-strong hover:!text-foreground"
                      }`}
                    >
                      All ({readyAvatars.length})
                    </button>
                    {availableCategories.map((category) => {
                      const selected = activeCategory === category.id;
                      return (
                        <button
                          key={category.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setActiveCategory(category.id)}
                          className={`!min-h-0 !rounded-full border !px-3 !py-1 text-xs font-medium transition-colors ${
                            selected
                              ? "!border-brand !bg-brand-bg !text-foreground"
                              : "!border-border !bg-surface !text-secondary hover:!border-border-strong hover:!text-foreground"
                          }`}
                        >
                          {category.label}
                        </button>
                      );
                    })}
                  </div>
                )}
                <span className="text-xs tabular-nums text-muted">
                  {visibleAvatars.length} of {readyAvatars.length}
                </span>
              </div>

              <div
                role="group"
                aria-label={`Choose a capybara avatar for ${officerName}`}
                className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6"
              >
                {visibleAvatars.map((item) => {
                  const selected = previewAvatar.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => selectDraftAvatar(item.id)}
                      className={`group flex !min-h-0 flex-col items-center gap-1.5 !rounded-lg border !p-2 text-center transition-all ${
                        selected
                          ? "!border-brand !bg-brand-bg !text-foreground ring-1 ring-brand"
                          : "!border-border !bg-surface !text-secondary hover:!border-border-strong hover:!bg-surface-muted/40 hover:!text-foreground"
                      }`}
                    >
                      <span
                        className="size-12 overflow-hidden rounded-full border border-border transition-transform group-hover:scale-105"
                        style={{ backgroundColor: previewBg }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.imagePath || DEFAULT_CAPYBARA_IMAGE}
                          alt=""
                          aria-hidden="true"
                          loading="lazy"
                          className="size-full object-cover"
                          style={{ imageRendering: "pixelated" }}
                        />
                      </span>
                      <span className="w-full truncate text-[11px] font-medium leading-tight">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </fieldset>
      )}
    </div>
  );
}
