"use client";

import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";

type Drop = { day: string; place?: string; after?: boolean };
type Drag = {
  pointer: number;
  place: string;
  name: string;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
  target?: Drop;
};

export function usePlaceReorder(
  map: RefObject<HTMLElement | null>,
  onDrop: (place: string, target: Drop) => void,
  onStart: () => void,
) {
  const drag = useRef<Drag>(null);
  const frame = useRef(0);
  const [preview, setPreview] = useState<Pick<Drag, "place" | "name" | "x" | "y" | "target">>();

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function updateTarget(current: Drag) {
    const hit = document.elementFromPoint(current.x, current.y);
    const day = hit?.closest<HTMLElement>("[data-order-day]")?.dataset.orderDay;
    const row = hit?.closest<HTMLElement>("[data-order-place]");
    const bounds = row?.getBoundingClientRect();
    current.target = day ? {
      day, place: row?.dataset.orderPlace, after: bounds ? current.y > bounds.top + bounds.height / 2 : undefined,
    } : undefined;
  }

  function autoScroll() {
    const current = drag.current;
    if (!current?.moved) return;
    const top = (map.current?.getBoundingClientRect().bottom ?? 0) + 28;
    const bottom = window.innerHeight - 60;
    const speed = current.y < top ? -Math.min(18, (top - current.y) * .2)
      : current.y > bottom ? Math.min(18, (current.y - bottom) * .2) : 0;
    if (speed) {
      window.scrollBy(0, speed);
      updateTarget(current);
      setPreview({ ...current });
    }
    frame.current = requestAnimationFrame(autoScroll);
  }

  function start(event: PointerEvent<HTMLButtonElement>, place: string, name: string) {
    if (!event.isPrimary || event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointer: event.pointerId, place, name, startY: event.clientY,
      x: event.clientX, y: event.clientY, moved: false,
    };
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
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

  function finish(event: PointerEvent<HTMLButtonElement>, cancelled = false) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    drag.current = null;
    cancelAnimationFrame(frame.current);
    setPreview(undefined);
    if (!cancelled && current.moved && current.target) onDrop(current.place, current.target);
  }

  return { preview, start, move, finish };
}
