// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/browser", () => ({ createClient: () => ({ rpc }) }));
import { CappyPeek } from "@/components/mascot/cappy-peek";
import type { CappyPhraseCatalog } from "@/lib/cappy-phrases";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

let root: Root;
let host: HTMLDivElement;

describe("CappyPeek", () => {
  beforeEach(() => {
    rpc.mockReset();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T12:00:00Z"));
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  async function renderCappy(phrases: CappyPhraseCatalog) {
    rpc.mockResolvedValue({
      data: Object.entries(phrases).map(([phrase_group, phrases]) => ({
        phrase_group,
        phrases,
      })),
      error: null,
    });
    await act(async () => {
      root.render(<CappyPeek />);
    });
  }

  it("keeps the artwork and hides the bubble on a failed read", async () => {
    rpc.mockRejectedValue(new Error("Offline"));
    await act(async () => {
      root.render(<CappyPeek />);
    });
    expect(host.querySelector(".cappy-peek-trigger")).not.toBeNull();
    expect(host.querySelector(".cappy-thought-cloud")).toBeNull();
  });

  it("hides the speech bubble when there are no usable phrases while keeping artwork", async () => {
    await renderCappy({ regular: [], dizzy: [] });

    const button = host.querySelector<HTMLButtonElement>(
      "button.cappy-peek-trigger",
    );
    expect(button).not.toBeNull();
    expect(host.querySelector(".cappy-thought-cloud")).toBeNull();

    // Clicking with empty phrases never throws
    await act(async () => {
      button?.click();
    });
    expect(host.querySelector(".cappy-thought-cloud")).toBeNull();
  });

  it("works cleanly with a single phrase without errors", async () => {
    await renderCappy({
      regular: ["only one phrase"],
      dizzy: [],
    });

    expect(host.querySelector(".cappy-thought-cloud")?.textContent).toBe(
      "only one phrase",
    );
    const button = host.querySelector<HTMLButtonElement>(
      "button.cappy-peek-trigger",
    );
    await act(async () => {
      button?.click();
    });
    expect(host.querySelector(".cappy-thought-cloud")?.textContent).toBe(
      "only one phrase",
    );
  });

  it("avoids immediate repeats when multiple regular phrases exist and cycles locally", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    await renderCappy({
      regular: ["first phrase", "second phrase"],
      dizzy: ["dizzy spin"],
    });

    const button = host.querySelector<HTMLButtonElement>(
      "button.cappy-peek-trigger",
    );
    const initial = host.querySelector(".cappy-thought-cloud")?.textContent;
    expect(initial).toBe("first phrase");

    await act(async () => {
      button?.click();
    });
    const next = host.querySelector(".cappy-thought-cloud")?.textContent;

    expect(next).toBe("second phrase");
    expect(next).not.toBe(initial);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("get_active_cappy_phrases");
  });

  it("enters dizzy state after 10 clicks within 6 seconds and recovers after 4 seconds", async () => {
    await renderCappy({
      regular: ["steady thought", "another steady thought"],
      dizzy: ["whoa… too fast!!"],
    });

    const button = host.querySelector<HTMLButtonElement>(
      "button.cappy-peek-trigger",
    );

    // 9 rapid clicks: not dizzy yet
    for (let i = 0; i < 9; i++) {
      await act(async () => {
        button?.click();
        vi.advanceTimersByTime(200);
      });
    }
    expect(host.textContent).not.toContain("whoa… too fast!!");

    // 10th click within 6 seconds triggers dizzy
    await act(async () => {
      button?.click();
    });
    expect(host.textContent).toContain("whoa… too fast!!");

    // Still dizzy at 3.5s
    await act(async () => {
      vi.advanceTimersByTime(3500);
    });
    expect(host.textContent).toContain("whoa… too fast!!");

    // Recovers after 4s total
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    expect(host.textContent).not.toContain("whoa… too fast!!");
  });
});
