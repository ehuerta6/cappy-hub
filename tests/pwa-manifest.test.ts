import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import manifest from "@/app/manifest";
import { config as proxyConfig } from "@/proxy";

describe("PWA manifest, static assets, and proxy matcher", () => {
  it("exports an installable standalone manifest backed by existing static assets", () => {
    const data = manifest();
    expect(data.start_url).toBe("/");
    expect(data.scope).toBe("/");
    expect(data.display).toBe("standalone");

    const icons = data.icons ?? [];
    expect(icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          src: "/icons/icon-192.png",
          sizes: "192x192",
          purpose: "any",
        }),
        expect.objectContaining({
          src: "/icons/icon-512.png",
          sizes: "512x512",
          purpose: "any",
        }),
        expect.objectContaining({
          src: "/icons/icon-maskable-512.png",
          sizes: "512x512",
          purpose: "maskable",
        }),
      ]),
    );

    for (const icon of icons) {
      const filePath = path.join(process.cwd(), "public", icon.src);
      expect(fs.existsSync(filePath)).toBe(true);
    }
    expect(fs.existsSync(path.join(process.cwd(), "app/apple-icon.png"))).toBe(
      true,
    );
    expect(fs.existsSync(path.join(process.cwd(), "public/sw.js"))).toBe(true);
    expect(fs.existsSync(path.join(process.cwd(), "public/offline.html"))).toBe(
      true,
    );
  });

  it("excludes exact root PWA assets from auth proxy without opening nested paths", () => {
    const pattern = proxyConfig.matcher[0];
    const regex = new RegExp(`^${pattern}$`);

    // Public PWA assets bypass auth proxy
    expect(regex.test("/sw.js")).toBe(false);
    expect(regex.test("/manifest.webmanifest")).toBe(false);
    expect(regex.test("/offline.html")).toBe(false);
    expect(regex.test("/icons/icon-192.png")).toBe(false);

    // Protected routes and sneaky nested paths remain matched by auth proxy
    expect(regex.test("/")).toBe(true);
    expect(regex.test("/calendar")).toBe(true);
    expect(regex.test("/notifications")).toBe(true);
    expect(regex.test("/sw.js/sneaky")).toBe(true);
    expect(regex.test("/offline.html/extra")).toBe(true);
    expect(regex.test("/manifest.webmanifest/foo")).toBe(true);
  });

  it("limits Service Worker cache cleanup to previous cappy-hub-offline-* caches", async () => {
    const swSource = fs.readFileSync(
      path.join(process.cwd(), "public/sw.js"),
      "utf8",
    );
    const listeners = new Map<string, (event: unknown) => void>();
    const deleted: string[] = [];
    const mockCaches = {
      keys: async () => [
        "cappy-hub-offline-v1",
        "cappy-hub-offline-v2",
        "independent-origin-cache",
      ],
      delete: async (key: string) => {
        deleted.push(key);
        return true;
      },
      open: async () => ({ add: async () => {}, match: async () => null }),
    };
    const mockSelf = {
      addEventListener: (type: string, fn: (event: unknown) => void) => {
        listeners.set(type, fn);
      },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    };

    const runSw = new Function("self", "caches", swSource);
    runSw(mockSelf, mockCaches);

    let pending: Promise<unknown> | undefined;
    listeners.get("activate")?.({
      waitUntil: (promise: Promise<unknown>) => {
        pending = promise;
      },
    });
    await pending;

    expect(deleted).toEqual(["cappy-hub-offline-v1"]);
  });

  it("preserves the original URL query string on offline retry", () => {
    const offlineHtml = fs.readFileSync(
      path.join(process.cwd(), "public/offline.html"),
      "utf8",
    );
    expect(offlineHtml).not.toMatch(/<form\s+method=["']get["']/i);
    expect(offlineHtml).toContain("window.location.reload()");
  });
});
