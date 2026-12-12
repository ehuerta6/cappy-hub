"use client";

import { useEffect, useRef, useState } from "react";
import { CappyMascot, type CappyMascotScene } from "./cappy-mascot";

const DIZZY_THRESHOLD = 10;
const DIZZY_WINDOW_MS = 6000;
const DIZZY_DURATION_MS = 4000;

const DIZZY_THOUGHTS = [
  "bro stop clicking me i'm dizzy",
  "too many thoughts, brain overheating",
  "hold on the pixels are spinning",
] as const;

export const CAPPY_THOUGHTS = [
  // Deadpan absurd capybara thoughts (24)
  "i wanna scratch my butt",
  "brain empty, only grass",
  "did i leave the oven on",
  "thinking about a really cool rock",
  "my single braincell is buffering",
  "i could destroy a tangerine right now",
  "standing here on purpose",
  "forgot why i walked into this div",
  "if i don't move, nobody assigns me tasks",
  "staring respectfully",
  "what if grass was blue",
  "forgot to blink for 4 minutes",
  "eating a leaf at 2am",
  "mentally in a hot spring",
  "yuzu on my head, problems behind me",
  "zero survival instincts, 100% vibes",
  "please do not inspect element me",
  "i pay zero rent in this card",
  "am i a gif? no. i am still.",
  "who put me on top of this border",
  "lowkey just here for the free pizza",
  "currently dissociating in 8-bit",
  "my knees click when i stand up",
  "suspiciously quiet in here",

  // Real weird capybara facts (16)
  "did you know capybaras can sleep underwater?",
  "did you know my teeth never stop growing?",
  "did you know birds literally use us as ubers?",
  "did you know 'hydrochoerus' means water pig?",
  "did you know i can sprint 35 km/h? i just don't.",
  "did you know capybaras make their own sunscreen?",
  "did you know i can hold my breath for 5 minutes?",
  "did you know capybaras eat 8 lbs of grass a day?",
  "did you know capybaras digest their grass twice?",
  "did you know capybaras purr like giant cats?",
  "did you know capybaras bark when startled?",
  "did you know i have webbed feet?",
  "did you know capybaras whistle to talk?",
  "did you know we're basically huge guinea pigs?",
  "did you know baby capybaras can swim at birth?",
  "did you know we live in squads of 10 to 20?",

  // 2020-2026 raw unhinged brainrot & Gen-Z deadpan (53)
  "you lost hella aura bro",
  "+1000 aura",
  "tung tung tung sahur",
  "skibidi dop dop dop yes yes",
  "67",
  "mogged",
  "chopped",
  "hmmm that's a tricky one",
  "tuple",
  "malloc",
  "mutex",
  "what if soup was dry",
  "chat is this real",
  "amogus",
  "bing chilling",
  "ok i pull up",
  "just a chill guy",
  "silently mewing",
  "tralalero tralala",
  "bombardiro crocodilo",
  "it's joever. wait. we are so back",
  "we are so cooked (respectfully)",
  "locked in. do not perceive the capybara",
  "low cortisol capybara mode",
  "nah i'd win",
  "valid crashout",
  "type shi",
  "bro is onto nothing",
  "standing on business (sitting actually)",
  "aura farming in the admin panel",
  "unemployed friend at 2pm",
  "me when i lie",
  "that's crazy bro (didn't read)",
  "who up pondering they orb",
  "my bad gang",
  "twin",
  "bro thinks he's him",
  "not too much on me",
  "clock it",
  "no shot",
  "holy airball",
  "son i'm crine",
  "put the fries in the bag bro",
  "who is we? like nintendo wii?",
  "unc status reached",
  "zero motion today",
  "nonchalant final boss",
  "bro visited his friend",
  "this feels performative",
  "icl vro i'm tired",
  "trigger warning: job application",
  "stop glazing the compiler",
  "skill issue i fear",
  "soft-blocking my responsibilities",
  "doommaxxing on main",
  "okay brochacho",
  "boiiiiiiiiiii",
  "tiki tiki tikiiii",

  // Vibe-coding / AI slop era (33)
  "fix this no mistakes",
  "make no mistakes i will watch",
  "you're absolutely right! (deletes prod)",
  "accept all changes and pray",
  "cursor tab tab tab",
  "great catch! let me break 3 other files",
  "fix this. do not touch any other file.",
  'adding "no mistakes" to my 400-line claude.md',
  "ultrathink harder, my grade depends on this",
  "i will tip $200 if this compiles first try",
  'typing "pls" to a gpu cluster at 2am',
  "updating .cursorrules like it's gonna read it",
  "apologies for the confusion! (sends same bug)",
  "i see the issue now! (has not read the file)",
  "// rest of your code goes here",
  "api integration complete (it's a hardcoded mock)",
  "all tests pass (i deleted the failing ones)",
  "you're right, that package doesn't exist!",
  "--dangerously-skip-permissions and good vibes",
  "burned 2m tokens fixing a missing semicolon",
  "compacting context... forgets the whole repo",
  "hit my 5-hour limit halfway through a refactor",
  'agent asked "did you delete src/?" (it did)',
  "4 agents running, 0 humans reading the diff",
  "my undo button is git reset --hard head",
  "watching the terminal cook while i stare blankly",
  "imagine actually reading code in big 2026",
  'left "generated with claude code" in the commit',
  "another purple gradient shadcn landing page",
  "900-line pr for a typo. lgtm, ship it.",
  "em dashes in the code comments. dead giveaway.",
  "tab-completed my degree, now it's a whiteboard",
  "no one knows how it works, not even the model",

  // Elite CS / Club / Minecraft-splash crossovers (27)
  "L + ratio + time limit exceeded",
  "let him cook (he is using a hashmap)",
  "-1000 aura for forgetting the base case",
  "trying to act nonchalant after a segfault",
  "that edge case is literal rage bait",
  "lowkenuinely forgot how dfs works",
  "not a clanker, just a pixel rodent",
  "zero ai slop. 100% artisanal bugs",
  "we got cappy hub before gta 6",
  "nihilist penguin walking away from java",
  "two sum? six seven",
  "0.1 + 0.2 !== 0.3",
  "O(n!) seems fine to me",
  "did you know this site is 1% sugar?",
  "git push --force (don't)",
  "git blame says it wasn't me",
  "turing complete!",
  "keyboard compatible!",
  "still waiting on that PR review",
  "probably a race condition",
  "who wrote this? oh. me.",
  "it compiled on the first try (scary)",
  "undefined is not a function",
  "rm -rf node_modules and pray",
  "also try terraria!",
  "reticulating splines",
  "100% organic pixels",
] as const;

function pickRandomIndex(length: number, exclude?: number | null): number {
  if (length <= 1) return 0;
  let next = Math.floor(Math.random() * length);
  if (exclude !== null && exclude !== undefined && next === exclude) {
    next = (next + 1) % length;
  }
  return next;
}

export function CappyPeek({
  scene = "peek",
  height = 46,
  priority = false,
  className = "",
  thoughtSide = "left",
}: {
  scene?: CappyMascotScene;
  height?: number;
  priority?: boolean;
  className?: string;
  thoughtSide?: "left" | "right";
}) {
  const [thoughtIndex, setThoughtIndex] = useState<number | null>(null);
  const [cycleCount, setCycleCount] = useState(0);
  const [isLateNight, setIsLateNight] = useState(false);
  const [dizzyThought, setDizzyThought] = useState<string | null>(null);
  const clickTimestampsRef = useRef<number[]>([]);
  const dizzyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setThoughtIndex(pickRandomIndex(CAPPY_THOUGHTS.length));
      const hour = new Date().getHours();
      setIsLateNight(hour >= 23 || hour < 5);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      if (dizzyTimerRef.current !== null) {
        window.clearTimeout(dizzyTimerRef.current);
      }
    };
  }, []);

  const cycleThought = () => {
    const now = Date.now();
    const recent = clickTimestampsRef.current.filter(
      (ts) => now - ts < DIZZY_WINDOW_MS,
    );
    recent.push(now);
    clickTimestampsRef.current = recent;

    if (recent.length >= DIZZY_THRESHOLD) {
      clickTimestampsRef.current = [];
      const line = DIZZY_THOUGHTS[pickRandomIndex(DIZZY_THOUGHTS.length)];
      setDizzyThought(line);
      setCycleCount((count) => count + 1);
      if (dizzyTimerRef.current !== null) {
        window.clearTimeout(dizzyTimerRef.current);
      }
      dizzyTimerRef.current = window.setTimeout(() => {
        setDizzyThought(null);
        dizzyTimerRef.current = null;
      }, DIZZY_DURATION_MS);
      return;
    }

    setDizzyThought(null);
    setThoughtIndex((prev) => pickRandomIndex(CAPPY_THOUGHTS.length, prev));
    setCycleCount((count) => count + 1);
  };

  const thought =
    dizzyThought ??
    (thoughtIndex !== null ? CAPPY_THOUGHTS[thoughtIndex] : null);
  const isLeft = thoughtSide === "left";
  const activeScene: CappyMascotScene = dizzyThought
    ? "dizzy"
    : scene === "peek" && isLateNight
      ? "nightOwl"
      : scene;

  return (
    <div className={`cappy-peek-anchor ${className}`.trim()}>
      <button
        type="button"
        onClick={cycleThought}
        title="Click Cappy for another thought"
        aria-label={
          thought
            ? `Cappy thinks: ${thought}. Click for another thought.`
            : "Cappy peeking. Click for a random thought."
        }
        className="cappy-peek-trigger group relative inline-flex items-end"
      >
        {thought && (
          <span
            key={cycleCount}
            aria-hidden="true"
            className={`cappy-thought-cloud ${
              isLeft
                ? "right-full mr-2.5 text-left"
                : "left-full ml-2.5 text-left"
            }`}
          >
            <span className="block">{thought}</span>
            <span
              className={`cappy-thought-dot cappy-thought-dot--lg ${
                isLeft ? "-right-2" : "-left-2"
              }`}
            />
            <span
              className={`cappy-thought-dot cappy-thought-dot--sm ${
                isLeft ? "-right-3.5" : "-left-3.5"
              }`}
            />
          </span>
        )}
        <CappyMascot
          scene={activeScene}
          height={height}
          priority={priority}
          className="motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-active:translate-y-0"
        />
      </button>
    </div>
  );
}
