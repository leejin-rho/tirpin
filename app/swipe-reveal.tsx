"use client";

import { type PointerEvent, type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";

const revealWidth = 76;
const swipeThreshold = 28;

type Start = {
  id: number;
  x: number;
  y: number;
  open: boolean;
  time: number;
  horizontal: boolean;
};

export function SwipeReveal({ open, onOpenChange, onDelete, deleteLabel, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: () => void;
  deleteLabel: string;
  children: ReactNode;
}) {
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const start = useRef<Start>(null);
  const action = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef<HTMLElement>(null);
  const suppressClick = useRef(false);
  const offset = dragOffset ?? (open ? revealWidth : 0);

  function begin(id: number, x: number, y: number, target: EventTarget | null) {
    suppressClick.current = false;
    if (target instanceof Element && target.closest('[draggable="true"], .drag-button, .swipe-delete')) return;
    start.current = { id, x, y, open, time: performance.now(), horizontal: false };
  }

  function move(id: number, x: number, y: number) {
    const origin = start.current;
    if (!origin || origin.id !== id) return false;
    const dx = x - origin.x;
    const dy = y - origin.y;
    if (!origin.horizontal) {
      if (Math.abs(dy) >= 8 && Math.abs(dy) > Math.abs(dx)) {
        start.current = null;
        return false;
      }
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return false;
      if (origin.open ? dx < 0 : dx > 0) {
        start.current = null;
        suppressClick.current = true;
        return false;
      }
      origin.horizontal = true;
      suppressClick.current = true;
    }
    setDragOffset(Math.max(0, Math.min(revealWidth, (origin.open ? revealWidth : 0) - dx)));
    return true;
  }

  function finish(id: number, x: number, canceled = false) {
    const origin = start.current;
    if (!origin || origin.id !== id) return;
    start.current = null;
    setDragOffset(null);
    if (origin.horizontal && !canceled) {
      const dx = x - origin.x;
      const threshold = performance.now() - origin.time <= 180 ? 16 : swipeThreshold;
      if (Math.abs(dx) >= threshold) onOpenChange(dx < 0);
    }
  }

  const touchStart = useEffectEvent((event: TouchEvent) => {
    if (event.touches.length !== 1) {
      if (start.current) finish(start.current.id, 0, true);
      return;
    }
    const touch = event.changedTouches[0];
    if (touch) begin(touch.identifier, touch.clientX, touch.clientY, event.target);
  });

  const touchMove = useEffectEvent((event: TouchEvent) => {
    const touch = Array.from(event.changedTouches).find(({ identifier }) => identifier === start.current?.id);
    if (touch && event.cancelable && move(touch.identifier, touch.clientX, touch.clientY)) event.preventDefault();
  });

  const touchEnd = useEffectEvent((event: TouchEvent) => {
    for (const touch of event.changedTouches) finish(touch.identifier, touch.clientX, event.type === "touchcancel");
  });

  useEffect(() => {
    const element = row.current;
    if (!element) return;
    // Cancel scrolling only after claiming a horizontal touch gesture in WebKit.
    const onStart = (event: TouchEvent) => touchStart(event);
    const onMove = (event: TouchEvent) => touchMove(event);
    const onEnd = (event: TouchEvent) => touchEnd(event);
    element.addEventListener("touchstart", onStart, { passive: true });
    element.addEventListener("touchmove", onMove, { passive: false });
    element.addEventListener("touchend", onEnd);
    element.addEventListener("touchcancel", onEnd);
    return () => {
      element.removeEventListener("touchstart", onStart);
      element.removeEventListener("touchmove", onMove);
      element.removeEventListener("touchend", onEnd);
      element.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch" || !move(event.pointerId, event.clientX, event.clientY)) return;
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId);
    if (event.cancelable) event.preventDefault();
  }

  return (
    <div className="swipe-reveal" ref={row}
      onPointerDown={(event) => {
        if (event.pointerType !== "touch" && event.isPrimary && event.button === 0) {
          begin(event.pointerId, event.clientX, event.clientY, event.target);
        }
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => {
        if (event.pointerType !== "touch") finish(event.pointerId, event.clientX);
      }}
      onPointerCancel={(event) => {
        if (event.pointerType !== "touch") finish(event.pointerId, event.clientX, true);
      }}
      onLostPointerCapture={(event) => {
        if (event.pointerType !== "touch" && event.target === event.currentTarget) finish(event.pointerId, event.clientX, true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "touch" && !start.current?.horizontal) finish(event.pointerId, event.clientX, true);
      }}
      onClickCapture={(event) => {
        if (!event.detail || !suppressClick.current) return;
        suppressClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
      onWheel={(event) => {
        if (Math.abs(event.deltaX) >= 10 && Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
          onOpenChange(event.deltaX > 0);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Delete" || event.key === "ArrowLeft") {
          if (event.target === action.current) return;
          event.preventDefault();
          if (event.target instanceof HTMLElement) restoreFocus.current = event.target;
          onOpenChange(true);
          requestAnimationFrame(() => action.current?.focus());
        } else if (open && (event.key === "Escape" || event.key === "ArrowRight")) {
          event.preventDefault();
          onOpenChange(false);
          if (event.target === action.current) restoreFocus.current?.focus();
        }
      }}>
      <div className="swipe-actions" style={{ width: revealWidth }} hidden={offset === 0}>
        <button ref={action} className="swipe-delete" type="button" aria-label={deleteLabel}
          disabled={!open} onClick={onDelete}>삭제</button>
      </div>
      <div className={`swipe-front${dragOffset !== null ? " swipe-dragging" : ""}`}
        style={{ transform: offset > 0 ? `translateX(-${offset}px)` : undefined }}
        onClickCapture={(event) => {
          if (!open) return;
          event.preventDefault();
          event.stopPropagation();
          onOpenChange(false);
        }}>
        {children}
      </div>
    </div>
  );
}
