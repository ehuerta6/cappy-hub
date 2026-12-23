// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/app/(protected)/events/actions", () => ({
  saveEvent: vi.fn(),
}));

import { EventLocationAutocomplete } from "@/components/forms/event-location-autocomplete";
import EventForm from "@/app/(protected)/events/event-form";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const roots: { root: Root; host: HTMLElement }[] = [];
const externalHosts: HTMLElement[] = [];

afterEach(async () => {
  await act(async () => {
    for (const { root, host } of roots.splice(0)) {
      root.unmount();
      host.remove();
    }
    for (const host of externalHosts.splice(0)) host.remove();
  });
});

function mount(node: React.ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push({ root, host });
  return act(async () => {
    root.render(node);
    return host;
  });
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  setter?.call(input, value);
}

it("submits arbitrary location text directly through the required location field", async () => {
  const formHost = document.createElement("form");
  document.body.append(formHost);
  const root = createRoot(formHost);
  roots.push({ root, host: formHost });

  await act(async () => {
    root.render(
      <EventLocationAutocomplete
        locations={[
          { id: 1, name: "Engineering Building" },
          { id: 2, name: "University Library" },
        ]}
      />,
    );
  });

  const input = formHost.querySelector<HTMLInputElement>(
    'input[name="location"]',
  );
  expect(input).not.toBeNull();
  expect(input?.required).toBe(true);

  await act(async () => {
    input!.focus();
    setInputValue(input!, "Custom campus room 1.032");
    input!.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText" }),
    );
    input!.dispatchEvent(new Event("change", { bubbles: true }));
  });

  expect(new FormData(formHost).get("location")).toBe(
    "Custom campus room 1.032",
  );
  expect(formHost.querySelector('[name="location_id"]')).toBeNull();
});

it("preserves unmatched location text after the input blurs and rerenders", async () => {
  const formHost = document.createElement("form");
  document.body.append(formHost);
  const outsideInput = document.createElement("input");
  document.body.append(outsideInput);
  externalHosts.push(outsideInput);
  const root = createRoot(formHost);
  roots.push({ root, host: formHost });

  await act(async () => {
    root.render(
      <EventLocationAutocomplete
        locations={[{ id: 1, name: "Engineering Building" }]}
      />,
    );
  });

  const input = formHost.querySelector<HTMLInputElement>(
    'input[name="location"]',
  )!;
  await act(async () => {
    input.focus();
    setInputValue(input, "Custom campus room 1.032");
    input.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText" }),
    );
  });

  expect(document.body.querySelector('[role="listbox"]')).not.toBeNull();
  await act(async () => {
    outsideInput.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    outsideInput.focus();
    await new Promise((resolve) => setTimeout(resolve, 100));
  });

  expect(document.activeElement).toBe(outsideInput);
  expect(input.value).toBe("Custom campus room 1.032");
  expect(new FormData(formHost).get("location")).toBe(
    "Custom campus room 1.032",
  );
});

it("selects a matching catalog Location with the keyboard and submits its text", async () => {
  const formHost = document.createElement("form");
  document.body.append(formHost);
  const root = createRoot(formHost);
  roots.push({ root, host: formHost });
  await act(async () => {
    root.render(
      <EventLocationAutocomplete
        locations={[
          { id: 1, name: "Engineering Building" },
          { id: 2, name: "University Library" },
        ]}
      />,
    );
  });

  const input = formHost.querySelector<HTMLInputElement>(
    'input[name="location"]',
  )!;
  await act(async () => {
    input.focus();
    setInputValue(input, "engineering");
    input.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText" }),
    );
  });

  const options = document.body.querySelectorAll('[role="option"]');
  expect(options).toHaveLength(1);
  expect(options[0].textContent).toContain("Engineering Building");

  await act(async () => {
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
  });

  expect(new FormData(formHost).get("location")).toBe("Engineering Building");
});

it("selects an existing catalog Location with a pointer", async () => {
  const formHost = document.createElement("form");
  document.body.append(formHost);
  const root = createRoot(formHost);
  roots.push({ root, host: formHost });
  await act(async () => {
    root.render(
      <EventLocationAutocomplete
        locations={[{ id: 1, name: "Engineering Building" }]}
      />,
    );
  });

  const input = formHost.querySelector<HTMLInputElement>(
    'input[name="location"]',
  )!;
  await act(async () => {
    input.focus();
    setInputValue(input, "engineering");
    input.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText" }),
    );
  });

  const option = document.body.querySelector<HTMLElement>('[role="option"]');
  expect(option).not.toBeNull();
  await act(async () => option!.click());

  expect(new FormData(formHost).get("location")).toBe("Engineering Building");
});

it("tracks an edited free-text Location for the existing recurring-edit patch", async () => {
  const host = await mount(
    <EventForm
      branches={[]}
      eventTypes={[{ id: 9, name: "Session" }]}
      locations={[{ id: 1, name: "Engineering Building" }]}
      event={
        {
          id: 12,
          name: "CIC meeting",
          description: "Agenda",
          location: "Engineering Building",
          event_type_id: 9,
          slides_url: null,
          meeting_notes_url: null,
          signup_sheet_url: null,
          max_volunteers: null,
          event_date: "2026-10-12",
          starts_at: "2026-10-12T16:00:00.000Z",
          ends_at: "2026-10-12T17:00:00.000Z",
          recurrence_key: "2026-10-12",
        } as never
      }
      branchIds={[]}
      series={
        {
          id: 19,
          revision: 2,
          recurrence_rule: "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO;COUNT=4",
          starts_on: "2026-10-12",
        } as never
      }
      mutationRequestKey="test-request-key"
    />,
  );

  const form = host.querySelector<HTMLFormElement>("form")!;
  const input = form.querySelector<HTMLInputElement>('input[name="location"]')!;
  await act(async () => {
    input.focus();
    setInputValue(input, "New campus room");
    input.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText" }),
    );
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  expect(new FormData(form).get("location")).toBe("New campus room");
  expect(new FormData(form).getAll("edited_fields")).toContain("location");
});

it("tracks a catalog Location selected directly in the recurring Event form with the keyboard", async () => {
  const host = await mount(
    <EventForm
      branches={[]}
      eventTypes={[{ id: 9, name: "Session" }]}
      locations={[{ id: 1, name: "Engineering Building" }]}
      event={
        {
          id: 12,
          name: "CIC meeting",
          description: "Agenda",
          location: "Engineering",
          event_type_id: 9,
          slides_url: null,
          meeting_notes_url: null,
          signup_sheet_url: null,
          max_volunteers: null,
          event_date: "2026-10-12",
          starts_at: "2026-10-12T16:00:00.000Z",
          ends_at: "2026-10-12T17:00:00.000Z",
          recurrence_key: "2026-10-12",
        } as never
      }
      series={
        {
          id: 19,
          revision: 2,
          recurrence_rule: "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO;COUNT=4",
          starts_on: "2026-10-12",
        } as never
      }
      mutationRequestKey="test-request-key"
    />,
  );

  const form = host.querySelector<HTMLFormElement>("form")!;
  const input = form.querySelector<HTMLInputElement>('input[name="location"]')!;
  expect(input.value).toBe("Engineering");
  expect(new FormData(form).getAll("edited_fields")).not.toContain("location");

  await act(async () => {
    input.focus();
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
  });

  const option = document.body.querySelector<HTMLElement>('[role="option"]');
  expect(option?.textContent).toContain("Engineering Building");
  await act(async () => {
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
  });

  const submitted = new FormData(form);
  expect(submitted.get("location")).toBe("Engineering Building");
  expect(submitted.getAll("edited_fields")).toContain("location");
});

it.each([
  ["selecting an individual Branch", [], 1, [1]],
  ["removing a Branch", [1, 2], 1, [2]],
  ["select all", [1], null, [1, 2]],
  ["clear all", [1, 2], null, []],
])(
  "tracks Branch changes in recurring EventForm (%s)",
  async (_label, initial, clickedBranch, expected) => {
    const host = await mount(
      <EventForm
        branches={[
          { id: 1, name: "North" },
          { id: 2, name: "South" },
        ]}
        eventTypes={[{ id: 9, name: "Session" }]}
        locations={[]}
        event={
          {
            id: 12,
            name: "CIC meeting",
            description: "Agenda",
            location: "Engineering Building",
            event_type_id: 9,
            slides_url: null,
            meeting_notes_url: null,
            signup_sheet_url: null,
            max_volunteers: null,
            event_date: "2026-10-12",
            starts_at: "2026-10-12T16:00:00.000Z",
            ends_at: "2026-10-12T17:00:00.000Z",
            recurrence_key: "2026-10-12",
          } as never
        }
        branchIds={initial}
        series={{
          id: 19,
          revision: 2,
          recurrence_rule: "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO;COUNT=4",
          starts_on: "2026-10-12",
        }}
        mutationRequestKey="test-request-key"
      />,
    );
    const form = host.querySelector<HTMLFormElement>("form")!;
    if (clickedBranch === null) {
      const button = [...form.querySelectorAll("button")].find((item) =>
        item.textContent?.includes(
          _label === "select all" ? "Select all" : "Clear all",
        ),
      )!;
      await act(async () => button.click());
    } else {
      const checkbox = form.querySelector<HTMLInputElement>(
        `input[name="branches"][value="${clickedBranch}"]`,
      )!;
      await act(async () => checkbox.click());
    }
    const data = new FormData(form);
    expect(data.getAll("branches").map(Number)).toEqual(expected);
    expect(data.getAll("edited_fields")).toEqual(
      expected.join() === initial.join() ? [] : ["branch_ids"],
    );
  },
);

it("tracks Branch and Location together and removes reverted fields", async () => {
  const host = await mount(
    <EventForm
      branches={[
        { id: 1, name: "North" },
        { id: 2, name: "South" },
      ]}
      eventTypes={[{ id: 9, name: "Session" }]}
      locations={[{ id: 1, name: "Engineering Building" }]}
      event={
        {
          id: 12,
          name: "CIC meeting",
          description: "Agenda",
          location: "Engineering Building",
          event_type_id: 9,
          slides_url: null,
          meeting_notes_url: null,
          signup_sheet_url: null,
          max_volunteers: null,
          event_date: "2026-10-12",
          starts_at: "2026-10-12T16:00:00.000Z",
          ends_at: "2026-10-12T17:00:00.000Z",
          recurrence_key: "2026-10-12",
        } as never
      }
      branchIds={[1]}
      series={{
        id: 19,
        revision: 2,
        recurrence_rule: "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO;COUNT=4",
        starts_on: "2026-10-12",
      }}
      mutationRequestKey="test-request-key"
    />,
  );
  const form = host.querySelector<HTMLFormElement>("form")!;
  const branch = form.querySelector<HTMLInputElement>(
    'input[name="branches"][value="2"]',
  )!;
  await act(async () => branch.click());
  const location = form.querySelector<HTMLInputElement>(
    'input[name="location"]',
  )!;
  await act(async () => {
    location.focus();
    setInputValue(location, "New campus room");
    location.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText" }),
    );
    location.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(new FormData(form).getAll("edited_fields")).toEqual([
    "location",
    "branch_ids",
  ]);

  await act(async () => branch.click());
  expect(new FormData(form).getAll("edited_fields")).toEqual(["location"]);

  await act(async () => {
    setInputValue(location, "Engineering Building");
    location.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText" }),
    );
    location.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(new FormData(form).getAll("edited_fields")).toEqual([]);
});
