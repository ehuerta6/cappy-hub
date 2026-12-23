// @vitest-environment jsdom

import { act, createElement } from "react";
import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/app/(protected)/tasks/actions", () => ({
  approveTaskAssignmentCompletion: vi.fn(),
  bulkAssignTaskOfficers: vi.fn(),
  removeTaskAssignment: vi.fn(),
  rejectTaskAssignmentCompletion: vi.fn(),
  setTaskAssignmentCompletion: vi.fn(),
  setTaskNeedStatus: vi.fn(),
}));

import {
  BulkTaskOfficersForm,
  TaskCompletionControl,
} from "@/app/(protected)/tasks/task-officer-controls";
import { TaskNeedStatusForm } from "@/app/(protected)/tasks/task-remove-form";
import {
  bulkAssignTaskOfficers,
  setTaskAssignmentCompletion,
  setTaskNeedStatus,
} from "@/app/(protected)/tasks/actions";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value() {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value() {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    },
  });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

it("keeps the bulk Officer checklist behind an on-demand dialog", () => {
  const html = renderToStaticMarkup(
    <BulkTaskOfficersForm
      taskId={17}
      officers={[
        { id: 3, name: "Avery Chen" },
        { id: 4, name: "Casey Nguyen" },
      ]}
    />,
  );

  expect(html).toContain(">Add officers</button>");
  expect(html).toContain('<dialog aria-labelledby="task-officers-title"');
  expect(html).toContain("Add officers to this task");
  expect(html).toContain("Choose one or more active officers");
  expect(html).toContain('name="task_id" value="17"');
  expect(html).toContain('name="officer_ids" value="3"');
  expect(html).toContain('name="officer_ids" value="4"');
  expect(html).not.toContain("<dialog open");
  expect(html).toContain(">Cancel</button>");
  expect(html).toContain(">Add selected officers</button>");
});

it("offers an immediate, mutually exclusive completion choice", () => {
  const html = renderToStaticMarkup(
    <TaskCompletionControl
      taskId={17}
      officerId={3}
      officerName="Avery Chen"
      completed={false}
    />,
  );

  expect(html).toContain('aria-label="Completion for Avery Chen"');
  expect(html).toContain('name="completed" checked="" value="false"');
  expect(html).toContain('name="completed" value="true"');
  expect(html).toContain("Not completed");
  expect(html).toContain("Completed");
  expect(html).not.toContain(">Save</button>");
});

it("offers immediate Needed and No longer needed lifecycle choices", () => {
  const closeHtml = renderToStaticMarkup(
    <TaskNeedStatusForm taskId={17} noLongerNeeded={false} />,
  );
  const restoreHtml = renderToStaticMarkup(
    <TaskNeedStatusForm taskId={17} noLongerNeeded />,
  );

  expect(closeHtml).toContain('name="no_longer_needed" value="true"');
  expect(closeHtml).toContain("Mark no longer needed");
  expect(restoreHtml).toContain('name="no_longer_needed" value="false"');
  expect(restoreHtml).toContain("Restore to Needed");
  expect(closeHtml).not.toContain("<dialog");
});

it("hides previous lifecycle feedback while the opposite change is saving", async () => {
  let resolveRestore:
    ((state: { error: string; success: string }) => void) | undefined;
  let submissions = 0;
  vi.mocked(setTaskNeedStatus).mockImplementation(
    async (_previous, formData) => {
      void _previous;
      submissions += 1;
      expect(formData.get("no_longer_needed")).toBe(
        submissions === 1 ? "true" : "false",
      );
      if (submissions === 1)
        return { error: "", success: "Task marked no longer needed" };
      return new Promise((resolve) => {
        resolveRestore = resolve;
      });
    },
  );

  const render = (noLongerNeeded: boolean) =>
    root.render(
      createElement(TaskNeedStatusForm, { taskId: 17, noLongerNeeded }),
    );
  await act(async () => render(false));
  const submit = async () => {
    const button = host.querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    );
    if (!button) throw new Error("Task lifecycle button not found");
    await act(async () => {
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };

  await submit();
  expect(host.textContent).toContain("Task marked no longer needed");
  await act(async () => render(true));
  await submit();

  expect(host.textContent).toContain("Saving…");
  expect(host.textContent).not.toContain("Task marked no longer needed");
  await act(async () => {
    resolveRestore?.({ error: "", success: "Task restored to Needed" });
  });
  expect(host.textContent).toContain("Task restored to Needed");
});

it("lets a Lead or Admin decide a pending completion with the same two-state control", () => {
  const html = renderToStaticMarkup(
    <TaskCompletionControl
      taskId={17}
      officerId={3}
      officerName="Avery Chen"
      completed
      pendingApproval
    />,
  );
  expect(html).toContain("Reported completion awaiting review");
  expect(html).not.toContain('name="completed" value="false" checked=""');
  expect(html).not.toContain('name="completed" value="true" checked=""');
  expect(html).not.toContain("Approve completion");
  expect(html).not.toContain("Reject completion");
});

it("hides previous completion feedback while a new choice is saving", async () => {
  let resolveSecond:
    ((state: { error: string; success: string }) => void) | undefined;
  let submissions = 0;
  vi.mocked(setTaskAssignmentCompletion).mockImplementation(
    async (_previous, formData) => {
      submissions += 1;
      if (submissions === 1) {
        return {
          error: "",
          success:
            formData.get("completed") === "true"
              ? "Marked completed"
              : "Marked not completed",
        };
      }
      return new Promise((resolve) => {
        resolveSecond = resolve;
      });
    },
  );

  const render = (completed: boolean) =>
    root.render(
      createElement(TaskCompletionControl, {
        taskId: 17,
        officerId: 3,
        officerName: "Avery Chen",
        completed,
      }),
    );
  await act(async () => render(false));
  const completedChoice = host.querySelector<HTMLInputElement>(
    'input[type="radio"][value="true"]',
  );
  const notCompletedChoice = host.querySelector<HTMLInputElement>(
    'input[type="radio"][value="false"]',
  );
  if (!completedChoice || !notCompletedChoice)
    throw new Error("Task completion choices not found");

  await act(async () => {
    completedChoice.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(host.textContent).toContain("Marked completed");
  await act(async () => render(true));

  await act(async () => {
    notCompletedChoice.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(host.textContent).toContain("Saving…");
  expect(host.textContent).not.toContain("Marked completed");

  await act(async () => {
    resolveSecond?.({ error: "", success: "Marked not completed" });
  });
  expect(host.textContent).toContain("Marked not completed");
});

it("saves a completion choice immediately and restores it after a failure", async () => {
  let persisted = false;
  let submissions = 0;
  vi.mocked(setTaskAssignmentCompletion).mockImplementation(
    async (_previous, formData) => {
      submissions += 1;
      const requested = formData.get("completed") === "true";
      if (submissions === 4) {
        return {
          error: "Could not update task completion",
          success: "",
          values: { task_id: "17", officer_id: "3", completed: "false" },
        };
      }
      persisted = requested;
      return {
        error: "",
        success: requested ? "Marked completed" : "Marked not completed",
      };
    },
  );

  const render = (completed: boolean) =>
    root.render(
      createElement(TaskCompletionControl, {
        taskId: 17,
        officerId: 3,
        officerName: "Avery Chen",
        completed,
      }),
    );
  await act(async () => render(false));
  const completedChoice = host.querySelector<HTMLInputElement>(
    'input[type="radio"][value="true"]',
  );
  const notCompletedChoice = host.querySelector<HTMLInputElement>(
    'input[type="radio"][value="false"]',
  );
  const form = host.querySelector<HTMLFormElement>("form");
  if (!completedChoice || !notCompletedChoice || !form)
    throw new Error("Task completion choices not found");

  expect(notCompletedChoice.checked).toBe(true);
  expect(host.textContent).toContain("Not completed");

  await act(async () => {
    completedChoice.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(setTaskAssignmentCompletion).toHaveBeenCalledTimes(1);
  expect(persisted).toBe(true);
  await act(async () => render(persisted));
  expect(completedChoice.checked).toBe(true);
  expect(new FormData(form).get("completed")).toBe("true");
  expect(host.textContent).toContain("Completed");
  expect(host.textContent).toContain("Marked completed");

  await act(async () => {
    notCompletedChoice.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(persisted).toBe(false);
  await act(async () => render(persisted));
  expect(notCompletedChoice.checked).toBe(true);
  expect(new FormData(form).get("completed")).toBe("false");
  expect(host.textContent).toContain("Not completed");
  expect(host.textContent).toContain("Marked not completed");

  await act(async () => {
    completedChoice.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(persisted).toBe(true);
  await act(async () => render(persisted));
  expect(host.textContent).toContain("Marked completed");

  await act(async () => {
    notCompletedChoice.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(persisted).toBe(true);
  expect(completedChoice.checked).toBe(true);
  expect(new FormData(form).get("completed")).toBe("true");
  expect(host.textContent).toContain("Could not update task completion");
  expect(host.textContent).not.toContain("Marked not completed");
});

it("reports when there are no active Officers left to add", () => {
  const html = renderToStaticMarkup(
    <BulkTaskOfficersForm taskId={17} officers={[]} />,
  );

  expect(html).toContain("No active officers are available to add.");
  expect(html).toMatch(
    /<button type="button" class="button-secondary [^"]*min-h-11[^"]*" disabled="">Add officers<\/button>/,
  );
});

it.each(["Assignment preview", "Officers"])(
  "keeps success visible and restores focus in the %s section after the last Officer is added",
  async (sectionLabel) => {
    vi.mocked(bulkAssignTaskOfficers).mockResolvedValue({
      error: "",
      success: "1 officer added",
    });

    const render = (officers: { id: number; name: string }[]) =>
      root.render(
        createElement(
          "section",
          { "aria-label": sectionLabel },
          createElement(BulkTaskOfficersForm, { taskId: 17, officers }),
        ),
      );

    await act(async () => render([{ id: 3, name: "Avery Chen" }]));
    const trigger = host.querySelector<HTMLButtonElement>(
      'button[type="button"]',
    );
    if (!trigger) throw new Error("Add officers button not found");

    await act(async () => trigger.click());
    const dialog = host.querySelector<HTMLDialogElement>("dialog");
    const checkbox = dialog?.querySelector<HTMLInputElement>(
      'input[name="officer_ids"]',
    );
    const form = dialog?.querySelector<HTMLFormElement>("form");
    if (!dialog || !checkbox || !form)
      throw new Error("Assignment dialog not found");
    expect(dialog.open).toBe(true);

    await act(async () => {
      checkbox.click();
      form.requestSubmit();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(dialog.open).toBe(false);

    await act(async () => render([]));
    expect(host.textContent).toContain("1 officer added");
    expect(host.textContent).toContain(
      "No active officers are available to add.",
    );
    expect(
      host.querySelector<HTMLButtonElement>('button[type="button"]')?.disabled,
    ).toBe(true);
    expect(document.activeElement).toBe(host.querySelector('p[tabindex="-1"]'));
  },
);

it("restores focus to the empty-state message when the roster empties before the dialog closes", async () => {
  let completeAction: (() => void) | undefined;
  vi.mocked(bulkAssignTaskOfficers).mockImplementation(async () => {
    await new Promise<void>((resolve) => {
      completeAction = resolve;
    });
    return { error: "", success: "1 officer added" };
  });

  const render = (officers: { id: number; name: string }[]) =>
    root.render(
      createElement(
        "section",
        { "aria-label": "Assignment preview" },
        createElement(BulkTaskOfficersForm, { taskId: 17, officers }),
      ),
    );

  await act(async () => render([{ id: 3, name: "Avery Chen" }]));
  const trigger = host.querySelector<HTMLButtonElement>(
    'button[type="button"]',
  );
  if (!trigger) throw new Error("Add officers button not found");
  await act(async () => trigger.click());

  const dialog = host.querySelector<HTMLDialogElement>("dialog");
  const checkbox = dialog?.querySelector<HTMLInputElement>(
    'input[name="officer_ids"]',
  );
  const form = dialog?.querySelector<HTMLFormElement>("form");
  if (!dialog || !checkbox || !form)
    throw new Error("Assignment dialog not found");

  await act(async () => {
    checkbox.click();
    form.requestSubmit();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(completeAction).toBeDefined();

  await act(async () => render([]));
  expect(dialog.open).toBe(true);
  await act(async () => completeAction?.());

  expect(dialog.open).toBe(false);
  expect(document.activeElement).toBe(host.querySelector('p[tabindex="-1"]'));
});

it.each([
  {
    failure: "validation",
    taskId: 0,
    state: {
      error: "Task not found",
      success: "",
      fieldErrors: { task_id: "Task not found" },
      values: { task_id: "0", officer_ids: ["3", "4"] },
    },
    message: "Task not found",
  },
  {
    failure: "persistence",
    taskId: 17,
    state: {
      error: "Could not update task assignments",
      success: "",
      values: { task_id: "17", officer_ids: ["3", "4"] },
    },
    message: "Could not update task assignments",
  },
])(
  "preserves selected Officers after $failure failure",
  async ({ state, taskId, message }) => {
    vi.mocked(bulkAssignTaskOfficers).mockResolvedValue(state);

    await act(async () =>
      root.render(
        createElement(BulkTaskOfficersForm, {
          taskId,
          officers: [
            { id: 3, name: "Avery Chen" },
            { id: 4, name: "Casey Nguyen" },
          ],
        }),
      ),
    );
    const trigger = host.querySelector<HTMLButtonElement>(
      'button[type="button"]',
    );
    if (!trigger) throw new Error("Add officers button not found");
    await act(async () => trigger.click());

    const dialog = host.querySelector<HTMLDialogElement>("dialog");
    const checkboxes = Array.from(
      host.querySelectorAll<HTMLInputElement>('input[name="officer_ids"]'),
    );
    const form = host.querySelector<HTMLFormElement>("dialog form");
    if (!dialog || checkboxes.length !== 2 || !form)
      throw new Error("Assignment dialog controls not found");
    await act(async () => {
      checkboxes.forEach((checkbox) => checkbox.click());
      form.requestSubmit();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(dialog.open).toBe(true);
    expect(checkboxes.map((checkbox) => checkbox.checked)).toEqual([
      true,
      true,
    ]);
    expect(host.textContent).toContain(message);
  },
);
