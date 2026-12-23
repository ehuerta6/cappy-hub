import type { ReactNode } from "react";
import Image from "next/image";

export const CAPPY_MASCOT_SCENES = {
  peek: {
    src: "/mascot/cappy_peek_banner.png",
    width: 640,
    height: 587,
  },
  detective: {
    src: "/mascot/cappy_detective_scene.png",
    width: 460,
    height: 512,
  },
  zen: {
    src: "/mascot/cappy_zen_caughtup.png",
    width: 512,
    height: 496,
  },
  party: {
    src: "/mascot/cappy_party_highfive.png",
    width: 339,
    height: 512,
  },
  firefighter: {
    src: "/mascot/cappy_firefighter_scene.png",
    width: 432,
    height: 512,
  },
  calendar: {
    src: "/mascot/cappy_calendar_chill.png",
    width: 512,
    height: 465,
  },
  archive: {
    src: "/mascot/cappy_archive_scholar.png",
    width: 512,
    height: 481,
  },
  trophy: {
    src: "/mascot/cappy_trophy_ready.png",
    width: 472,
    height: 512,
  },
  bouncer: {
    src: "/mascot/cappy_bouncer_403.png",
    width: 375,
    height: 512,
  },
  sweat: {
    src: "/mascot/cappy_sweat_confirm.png",
    width: 453,
    height: 512,
  },
  nap: {
    src: "/mascot/cappy_nap_inbox.png",
    width: 512,
    height: 381,
  },
  coder: {
    src: "/mascot/cappy_coder_loading.png",
    width: 512,
    height: 444,
  },
  megaphone: {
    src: "/mascot/cappy_megaphone_review.png",
    width: 512,
    height: 458,
  },
  sidePeek: {
    src: "/mascot/cappy_side_peek.png",
    width: 430,
    height: 512,
  },
  pluggedOut: {
    src: "/mascot/cappy_plugged_out.png",
    width: 343,
    height: 512,
  },
  dizzy: {
    src: "/mascot/cappy_dizzy_easteregg.png",
    width: 427,
    height: 512,
  },
  nightOwl: {
    src: "/mascot/cappy_night_owl.png",
    width: 440,
    height: 512,
  },
  offline: {
    src: "/mascot/cappy_offline_tangerine.png",
    width: 436,
    height: 512,
  },
  judge: {
    src: "/mascot/cappy_judge_gavel.png",
    width: 512,
    height: 454,
  },
  welcome: {
    src: "/mascot/cappy_welcome_backpack.png",
    width: 468,
    height: 512,
  },
  wizard: {
    src: "/mascot/cappy_wizard_konami.png",
    width: 470,
    height: 512,
  },
  ticket: {
    src: "/mascot/cappy_ticket_events.png",
    width: 501,
    height: 512,
  },
  checklist: {
    src: "/mascot/cappy_checklist_tasks.png",
    width: 512,
    height: 412,
  },
  clock: {
    src: "/mascot/cappy_clock_calendar.png",
    width: 501,
    height: 512,
  },
  directory: {
    src: "/mascot/cappy_directory_glasses.png",
    width: 512,
    height: 435,
  },
  builder: {
    src: "/mascot/cappy_builder_form.png",
    width: 442,
    height: 512,
  },
} as const;

export type CappyMascotScene = keyof typeof CAPPY_MASCOT_SCENES;

export function CappyMascot({
  scene,
  height = 80,
  className = "",
  priority = false,
}: {
  scene: CappyMascotScene;
  height?: number;
  className?: string;
  priority?: boolean;
}) {
  const asset = CAPPY_MASCOT_SCENES[scene];
  const width = Math.round((asset.width / asset.height) * height);
  return (
    <Image
      src={asset.src}
      alt=""
      aria-hidden="true"
      width={width}
      height={height}
      unoptimized
      priority={priority}
      className={`cappy-pixel-art cappy-sprite-glow shrink-0 ${className}`.trim()}
    />
  );
}

export function CappyEmptyState({
  scene,
  title,
  description,
  action,
  compact = false,
  role,
}: {
  scene: CappyMascotScene;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  role?: "status";
}) {
  return (
    <div
      role={role}
      className={`flex flex-col items-center justify-center rounded-lg border border-dashed border-border-strong bg-surface text-center ${
        compact ? "gap-2.5 px-5 py-6" : "gap-3 px-6 py-10"
      }`}
    >
      <CappyMascot scene={scene} height={compact ? 64 : 84} />
      <div className="space-y-1">
        <p
          className={`m-0 font-medium text-foreground ${
            compact ? "text-sm" : "text-[0.9375rem]"
          }`}
        >
          {title}
        </p>
        {description && (
          <p className="m-0 max-w-md text-xs leading-5 text-muted">
            {description}
          </p>
        )}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
