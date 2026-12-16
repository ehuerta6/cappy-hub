"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type KanbanDragSnapshot<TColumn extends string> = {
  taskId: number;
  fromColumn: TColumn;
  hoveredColumn: TColumn | null;
  width: number;
  height: number;
  x: number;
  y: number;
};

type UseKanbanPointerDragOptions<TColumn extends string> = {
  onDrop: (taskId: number, fromColumn: TColumn, toColumn: TColumn) => void;
};

const INTERACTIVE_SELECTOR =
  'a, button, input, select, textarea, [role="button"], [data-no-drag="true"]';

const EDGE_SCROLL_ZONE_PX = 56;
const EDGE_SCROLL_MAX_SPEED = 14;

export function useKanbanPointerDrag<TColumn extends string>({
  onDrop,
}: UseKanbanPointerDragOptions<TColumn>) {
  const [activeDrag, setActiveDrag] =
    useState<KanbanDragSnapshot<TColumn> | null>(null);
  const columnRefs = useRef(new Map<TColumn, HTMLElement>());
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const onDropRef = useRef(onDrop);
  useEffect(() => {
    onDropRef.current = onDrop;
  }, [onDrop]);

  const sessionRef = useRef<{
    pointerId: number;
    taskId: number;
    fromColumn: TColumn;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
    activated: boolean;
    threshold: number;
    latestX: number;
    latestY: number;
    hoveredColumn: TColumn | null;
    rafId: number | null;
    targetEl: HTMLElement | null;
  } | null>(null);

  const registerColumnRef = useCallback(
    (column: TColumn, node: HTMLElement | null) => {
      if (node) {
        columnRefs.current.set(column, node);
      } else {
        columnRefs.current.delete(column);
      }
    },
    [],
  );

  const hitTestColumn = useCallback(
    (clientX: number, clientY: number): TColumn | null => {
      const target = document.elementFromPoint(clientX, clientY);
      const mobileDrop = target?.closest<HTMLElement>("[data-mobile-drop]");
      for (const [column, element] of columnRefs.current.entries()) {
        if (
          mobileDrop
            ? mobileDrop.dataset.mobileDrop === column
            : element.contains(target)
        ) {
          return column;
        }
      }
      return null;
    },
    [],
  );

  const cleanupSession = useCallback(() => {
    const session = sessionRef.current;
    if (session) {
      if (session.rafId !== null) {
        cancelAnimationFrame(session.rafId);
      }
      if (
        session.targetEl &&
        typeof session.targetEl.releasePointerCapture === "function"
      ) {
        try {
          if (session.targetEl.hasPointerCapture(session.pointerId)) {
            session.targetEl.releasePointerCapture(session.pointerId);
          }
        } catch {
          // Ignore if capture was already released by the browser.
        }
      }
    }
    sessionRef.current = null;
    if (typeof document !== "undefined") {
      document.body.style.userSelect = "";
    }
    setActiveDrag(null);
  }, []);

  useEffect(() => {
    function tick() {
      const session = sessionRef.current;
      if (!session || !session.activated) return;

      const x = session.latestX - session.offsetX;
      const y = session.latestY - session.offsetY;

      if (overlayRef.current) {
        overlayRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      }

      // Gentle horizontal auto-scroll near edges of the board container
      const container = scrollContainerRef.current;
      if (container && container.scrollWidth > container.clientWidth) {
        const rect = container.getBoundingClientRect();
        if (session.latestX < rect.left + EDGE_SCROLL_ZONE_PX) {
          const ratio =
            1 - Math.max(0, session.latestX - rect.left) / EDGE_SCROLL_ZONE_PX;
          container.scrollLeft -= Math.ceil(ratio * EDGE_SCROLL_MAX_SPEED);
        } else if (session.latestX > rect.right - EDGE_SCROLL_ZONE_PX) {
          const ratio =
            1 - Math.max(0, rect.right - session.latestX) / EDGE_SCROLL_ZONE_PX;
          container.scrollLeft += Math.ceil(ratio * EDGE_SCROLL_MAX_SPEED);
        }
      }

      const hovered = hitTestColumn(session.latestX, session.latestY);
      if (hovered !== session.hoveredColumn) {
        session.hoveredColumn = hovered;
        setActiveDrag((prev) =>
          prev
            ? {
                ...prev,
                hoveredColumn: hovered,
                x,
                y,
              }
            : null,
        );
      }

      session.rafId = requestAnimationFrame(tick);
    }

    function handlePointerMove(event: PointerEvent) {
      const session = sessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;

      session.latestX = event.clientX;
      session.latestY = event.clientY;

      if (!session.activated) {
        const dx = event.clientX - session.startX;
        const dy = event.clientY - session.startY;
        if (Math.hypot(dx, dy) < session.threshold) return;

        session.activated = true;
        document.body.style.userSelect = "none";
        const hovered = hitTestColumn(event.clientX, event.clientY);
        session.hoveredColumn = hovered;
        setActiveDrag({
          taskId: session.taskId,
          fromColumn: session.fromColumn,
          hoveredColumn: hovered,
          width: session.width,
          height: session.height,
          x: event.clientX - session.offsetX,
          y: event.clientY - session.offsetY,
        });
        session.rafId = requestAnimationFrame(tick);
      }
    }

    function handlePointerUp(event: PointerEvent) {
      const session = sessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;

      const wasActivated = session.activated;
      const taskId = session.taskId;
      const fromColumn = session.fromColumn;
      const toColumn = wasActivated
        ? hitTestColumn(event.clientX, event.clientY)
        : null;

      cleanupSession();

      if (wasActivated && toColumn && toColumn !== fromColumn) {
        onDropRef.current(taskId, fromColumn, toColumn);
      }
    }

    function handlePointerCancel(event: PointerEvent) {
      const session = sessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;
      cleanupSession();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && sessionRef.current) {
        event.preventDefault();
        cleanupSession();
      }
    }

    function handleBlur() {
      if (sessionRef.current) cleanupSession();
    }

    window.addEventListener("pointermove", handlePointerMove, {
      passive: true,
    });
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("blur", handleBlur);
    };
  }, [cleanupSession, hitTestColumn]);

  useEffect(() => cleanupSession, [cleanupSession]);

  const startPointerDrag = useCallback(
    (
      event: React.PointerEvent<HTMLElement>,
      {
        taskId,
        fromColumn,
        fromHandle,
        cardElement,
      }: {
        taskId: number;
        fromColumn: TColumn;
        fromHandle: boolean;
        cardElement: HTMLElement | null;
      },
    ) => {
      // Only primary mouse button (left click) or touch/pen
      if (sessionRef.current || !event.isPrimary || event.button !== 0) return;

      // On touch, only allow dragging from the dedicated grip handle so vertical scrolling works freely
      if (event.pointerType === "touch" && !fromHandle) return;

      // On whole-card desktop drag, ignore clicks on links/buttons/inputs
      if (!fromHandle) {
        const target = event.target as HTMLElement | null;
        if (target?.closest(INTERACTIVE_SELECTOR)) return;
      }

      const element = cardElement ?? event.currentTarget;
      const rect = element.getBoundingClientRect();

      if (fromHandle && event.pointerType === "touch") {
        event.preventDefault();
      }

      try {
        if (typeof event.currentTarget.setPointerCapture === "function") {
          event.currentTarget.setPointerCapture(event.pointerId);
        }
      } catch {
        // Synthetic or unsupported pointer capture environments
      }

      sessionRef.current = {
        pointerId: event.pointerId,
        taskId,
        fromColumn,
        startX: event.clientX,
        startY: event.clientY,
        offsetX: event.clientX - rect.left,
        offsetY: event.clientY - rect.top,
        width: rect.width,
        height: rect.height,
        activated: false,
        threshold: fromHandle ? 4 : 6,
        latestX: event.clientX,
        latestY: event.clientY,
        hoveredColumn: null,
        rafId: null,
        targetEl: event.currentTarget,
      };
    },
    [],
  );

  return {
    activeDrag,
    overlayRef,
    scrollContainerRef,
    registerColumnRef,
    startPointerDrag,
  };
}
