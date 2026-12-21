"use client";

import { type PointerEvent, type ReactNode, useRef, useState } from "react";

const revealWidth = 76;
const swipeThreshold = 28;

type Start = {
  pointerId: number;
  x: number;
  y: number;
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
  const start = useRef<Start>(null);
  const action = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef<HTMLElement>(null);
  const suppressClickUntil = useRef(0);
  const offset = dragOffset ?? (open ? revealWidth : 0);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 ||
      (event.target instanceof Element && event.target.closest('[draggable="true"], .swipe-delete'))) return;

    suppressClickUntil.current = 0;
    start.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, horizontal: false };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    if (!origin || origin.pointerId !== event.pointerId) return;
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    if (!origin.horizontal) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        start.current = null;
        return;
      }
      if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy) * 1.2) return;
      origin.horizontal = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (event.cancelable) event.preventDefault();
    setDragOffset(Math.max(0, Math.min(revealWidth, (open ? revealWidth : 0) - dx)));
  }

  function finish(event: PointerEvent<HTMLDivElement>, canceled = false) {
    const origin = start.current;
    if (!origin || origin.pointerId !== event.pointerId) return;
    start.current = null;
    setDragOffset(null);
    if (origin.horizontal) {
      suppressClickUntil.current = Date.now() + 350;
      if (!canceled) {
        const dx = event.clientX - origin.x;
        if (Math.abs(dx) >= swipeThreshold) onOpenChange(dx < 0);
      }
    }
  }

  return (
    <div className="swipe-reveal"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => finish(event)}
      onPointerCancel={(event) => finish(event, true)}
      onLostPointerCapture={(event) => {
        if (event.target === event.currentTarget) finish(event, true);
      }}
      onPointerLeave={(event) => { if (!start.current?.horizontal) finish(event, true); }}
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
          if (!open && Date.now() >= suppressClickUntil.current) return;
          event.preventDefault();
          event.stopPropagation();
          if (Date.now() >= suppressClickUntil.current) onOpenChange(false);
        }}>
        {children}
      </div>
    </div>
  );
}
