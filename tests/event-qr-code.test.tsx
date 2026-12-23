// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import EventQrCode from "@/app/(protected)/events/[id]/event-qr-code";

vi.mock("qrcode", () => ({
  default: { toDataURL: async () => "data:image/png;base64,raw" },
}));

it("offers only the finished poster after a failed canvas attempt and retry", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  const pending: Array<() => void> = [];
  vi.stubGlobal(
    "Image",
    class {
      onload?: () => void;
      set src(value: string) {
        if (value) pending.push(() => this.onload?.());
      }
    },
  );
  const context = {
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    fillText: vi.fn(),
    measureText: () => ({ width: 10 }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValueOnce(null)
    .mockReturnValue(context as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
    "data:image/png;base64,poster",
  );
  try {
    await act(async () =>
      root.render(<EventQrCode token="test" name="Meeting" date="Oct 10" />),
    );
    host.querySelector("dialog")!.showModal = vi.fn();
    const download = host.querySelector("a[download]")!;
    await act(async () => host.querySelector("button")!.click());
    const retry = host.querySelector<HTMLButtonElement>(
      '[role="alert"] button',
    )!;
    expect(download.hasAttribute("href")).toBe(false);
    await act(async () => retry.click());
    expect(pending.length).toBeGreaterThan(0);
    expect(download.hasAttribute("href")).toBe(false);
    await act(async () => pending.forEach((finish) => finish()));
    expect(context.fillText).toHaveBeenCalledWith(
      "Oct 10",
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
    );
    expect(download.getAttribute("href")).toBe("data:image/png;base64,poster");
  } finally {
    await act(async () => root.unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
