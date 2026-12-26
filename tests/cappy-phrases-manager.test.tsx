// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import CappyPhrasesManager from "@/app/(protected)/officers/catalogs/cappy-phrases-manager";
import { saveCappyPhraseBatch } from "@/app/(protected)/officers/catalogs/actions";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/app/(protected)/officers/catalogs/actions", () => ({
  changeCappyPhrase: vi.fn(),
  saveCappyPhraseBatch: vi.fn(),
}));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.clearAllMocks();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

async function renderCatalog(phrases: string[], revision: number) {
  await act(async () =>
    root.render(
      <CappyPhrasesManager
        records={phrases.map((text, id) => ({
          id: id + 1,
          text,
          phrase_group: "regular",
          is_active: true,
        }))}
        groupVersions={{ regular: revision, dizzy: 1 }}
      />,
    ),
  );
}
function button(label: string) {
  const target = Array.from(host.querySelectorAll("button")).find(
    (b) => b.textContent === label,
  );
  if (!target) throw new Error("Missing button " + label);
  return target;
}
async function click(label: string) {
  await act(async () => button(label).click());
}
function draft() {
  return host.querySelector("textarea")!;
}
async function fillDraft(value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )!.set!.call(draft(), value);
    draft().dispatchEvent(new Event("input", { bubbles: true }));
  });
}
it("preserves a reviewed draft and requires a fresh preview of concurrent removals", async () => {
  vi.mocked(saveCappyPhraseBatch).mockResolvedValueOnce({
    ok: false,
    stale: true,
    error: "Conflict",
  });
  await renderCatalog(["old"], 1);
  await click("Edit all");
  expect(draft().value).toBe("old");
  await fillDraft("mine");
  expect(button("Dizzy (0)").disabled).toBe(true);
  expect(button("Add phrases").disabled).toBe(true);
  await click("Preview changes");
  await click("Back to edit");
  expect(draft().value).toBe("mine");
  await click("Preview changes");
  await click("Save changes");
  expect(draft().value).toBe("mine");
  await click("Refresh latest phrases");
  expect(refresh).toHaveBeenCalledOnce();
  expect(button("Preview changes").disabled).toBe(true);
  await renderCatalog(["old", "theirs"], 2);
  expect(draft().value).toBe("mine");
  await click("Preview changes");
  expect(host.querySelector('[role="region"]')?.textContent).toContain(
    "theirs",
  );
  await renderCatalog(["old", "theirs", "newer"], 3);
  expect(button("Save changes").disabled).toBe(true);
  await click("Cancel");
  expect(saveCappyPhraseBatch).toHaveBeenCalledOnce();
  await click("Edit all");
  expect(draft().value).toBe("old\ntheirs\nnewer");
});

it("starts Add empty and saves the reviewed draft once in the selected group", async () => {
  vi.mocked(saveCappyPhraseBatch).mockResolvedValueOnce({
    ok: true,
    message: "Saved",
  });
  await renderCatalog(["regular phrase"], 4);
  await click("Dizzy (0)");
  await click("Add phrases");
  expect(draft().value).toBe("");
  await fillDraft("hello, world\nhello, world");
  await click("Preview changes");
  await click("Save changes");
  expect(saveCappyPhraseBatch).toHaveBeenCalledExactlyOnceWith({
    group: "dizzy",
    mode: "add",
    expectedRevision: 1,
    rawText: "hello, world\nhello, world",
    writablePeriod: "current",
  });
  expect(draft()).toBeNull();
});

it("communicates permanent deletion with no Restore or Deleted values UI", async () => {
  await renderCatalog(["keep me", "remove me"], 1);
  expect(host.textContent).not.toContain("Restore");
  expect(host.textContent).not.toContain("Deleted values");
  expect(host.textContent).toContain("permanently removes it");

  await click("Edit all");
  await fillDraft("keep me");
  await click("Preview changes");
  expect(host.textContent).toContain("Permanent deletions");
  expect(host.textContent).toContain(
    "Permanent deletions (cannot be restored)",
  );
  expect(host.textContent).not.toContain("Recoverable deletions");
});
