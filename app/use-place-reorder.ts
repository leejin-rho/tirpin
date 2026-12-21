"use client";

import { type PointerEvent, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";

export type PlaceDrop = { day: string; place?: string; after?: boolean };

type Drag = {
  pointer: number;
  place: string;
  startY: number;
  x: number;
  y: number;
  left: number;
  width: number;
  offsetY: number;
  moved: boolean;
  target?: PlaceDrop;
};

export function usePlaceReorder(
  planner: RefObject<HTMLDivElement | null>,
  overview: RefObject<HTMLElement | null>,
  onDrop: (place: string, target: PlaceDrop) => void,
  onStart: () => void,
  onEnd: () => void,
) {
  const drag = useRef<Drag>(null);
  const frame = useRef(0);
  const priorRows = useRef<Map<string, number> | null>(null);
  const [preview, setPreview] = useState<Drag>();

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function rows() {
    return Array.from(planner.current?.querySelectorAll<HTMLElement>("[data-order-place]") ?? []);
  }

  function rememberRows() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    priorRows.current = new Map(rows().map((row) => [row.dataset.orderPlace!, row.getBoundingClientRect().top]));
  }

  useLayoutEffect(() => {
    const previous = priorRows.current;
    priorRows.current = null;
    if (!previous) return;
    for (const row of rows()) {
      const id = row.dataset.orderPlace!;
      if (id === preview?.place || !previous.has(id)) continue;
      row.getAnimations().forEach((animation) => animation.cancel());
      const offset = previous.get(id)! - row.getBoundingClientRect().top;
      if (Math.abs(offset) >= 1) row.animate(
        [{ translate: `0 ${offset}px` }, { translate: "0 0" }],
        { duration: 150, easing: "ease-out" },
      );
    }
  }, [preview?.target]);

  function updateTarget(current: Drag) {
    const hit = document.elementFromPoint(current.x, current.y);
    const section = hit?.closest<HTMLElement>("[data-order-day]");
    const day = section?.dataset.orderDay;
    const row = hit?.closest<HTMLElement>("[data-order-place]");
    const place = row?.dataset.orderPlace;
    if (!day || place === current.place) return;
    const bounds = row?.getBoundingClientRect();
    const after = bounds ? current.y > bounds.top + bounds.height / 2 : undefined;
    const previous = current.target;
    if (previous?.day !== day || previous.place !== place || previous.after !== after) {
      rememberRows();
      current.target = { day, place, after };
    }
  }

  function autoScroll() {
    const current = drag.current;
    if (!current?.moved) return;
    const top = (overview.current?.getBoundingClientRect().bottom ?? 0) + 28;
    const bottom = window.innerHeight - 60;
    const speed = current.y < top ? -Math.min(18, Math.ceil((top - current.y) * .2))
      : current.y > bottom ? Math.min(18, Math.ceil((current.y - bottom) * .2)) : 0;
    if (speed) {
      window.scrollBy(0, speed);
      updateTarget(current);
      setPreview({ ...current });
    }
    frame.current = requestAnimationFrame(autoScroll);
  }

  function start(event: PointerEvent<HTMLButtonElement>, place: string) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    const row = event.currentTarget.closest(".place-row")?.getBoundingClientRect();
    const container = planner.current;
    if (!row || !container) return;
    event.stopPropagation();
    container.setPointerCapture(event.pointerId);
    drag.current = {
      pointer: event.pointerId, place, startY: event.clientY, x: event.clientX, y: event.clientY,
      left: row.left, width: row.width, offsetY: event.clientY - row.top, moved: false,
    };
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    current.x = event.clientX;
    current.y = event.clientY;
    if (!current.moved) {
      if (Math.abs(current.y - current.startY) < 5) return;
      current.moved = true;
      onStart();
      frame.current = requestAnimationFrame(autoScroll);
    }
    updateTarget(current);
    setPreview({ ...current });
  }

  function finish(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    const onSchedule = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-order-day]");
    if (current.moved && (cancelled || !onSchedule)) rememberRows();
    drag.current = null;
    cancelAnimationFrame(frame.current);
    setPreview(undefined);
    if (!cancelled && onSchedule && current.moved && current.target) onDrop(current.place, current.target);
    if (current.moved) onEnd();
  }

  return { preview, start, move, finish };
}
