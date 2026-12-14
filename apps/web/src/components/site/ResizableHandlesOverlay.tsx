'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCw } from 'lucide-react';
import type { ResizeHandleDirection } from '@/hooks/useResizable';

interface ResizableHandlesOverlayProps {
  visible: boolean;
  targetRef: React.RefObject<HTMLElement | null>;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  rotate: number;
  isDragging?: boolean;
  onResizeStart: (dir: ResizeHandleDirection, e: React.PointerEvent<HTMLElement>) => void;
  onRotateStart?: (e: React.PointerEvent<HTMLElement>) => void;
}

const HANDLES: Array<{
  dir: ResizeHandleDirection;
  left: string;
  top: string;
  cursor: string;
  label: string;
}> = [
  { dir: 'nw', left: '0%', top: '0%', cursor: 'nwse-resize', label: 'Resize top-left corner' },
  { dir: 'n', left: '50%', top: '0%', cursor: 'ns-resize', label: 'Resize top edge' },
  { dir: 'ne', left: '100%', top: '0%', cursor: 'nesw-resize', label: 'Resize top-right corner' },
  { dir: 'e', left: '100%', top: '50%', cursor: 'ew-resize', label: 'Resize right edge' },
  { dir: 'se', left: '100%', top: '100%', cursor: 'nwse-resize', label: 'Resize bottom-right corner' },
  { dir: 's', left: '50%', top: '100%', cursor: 'ns-resize', label: 'Resize bottom edge' },
  { dir: 'sw', left: '0%', top: '100%', cursor: 'nesw-resize', label: 'Resize bottom-left corner' },
  { dir: 'w', left: '0%', top: '50%', cursor: 'ew-resize', label: 'Resize left edge' },
];

export function ResizableHandlesOverlay({
  visible,
  targetRef,
  width,
  height,
  offsetX,
  offsetY,
  rotate,
  isDragging,
  onResizeStart,
  onRotateStart,
}: ResizableHandlesOverlayProps) {
  const [mounted, setMounted] = useState(false);
  const [box, setBox] = useState<{ left: number; top: number; w: number; h: number } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!visible) {
      setBox(null);
      return;
    }

    let rafId: number | null = null;
    const sync = () => {
      rafId = null;
      const el = targetRef.current;
      if (!el) return;
      const b = el.getBoundingClientRect();
      const w = el.offsetWidth || b.width;
      const h = el.offsetHeight || b.height;
      const cx = b.left + b.width / 2;
      const cy = b.top + b.height / 2;
      setBox({
        left: cx - w / 2,
        top: cy - h / 2,
        w,
        h,
      });
    };

    const scheduleSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(sync);
    };

    sync();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleSync) : null;
    if (ro && targetRef.current) ro.observe(targetRef.current);

    window.addEventListener('scroll', scheduleSync, { capture: true, passive: true });
    window.addEventListener('resize', scheduleSync, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('scroll', scheduleSync, { capture: true });
      window.removeEventListener('resize', scheduleSync);
    };
  }, [visible, targetRef, width, height, offsetX, offsetY, rotate, isDragging]);

  if (!mounted || !visible || !box) return null;

  // Keep top-centered rotate handle clear of the top edge if target sits right at viewport y=0
  const rotateOffsetY = box.top < 36 ? -Math.max(22, Math.round(box.top - 4)) : -30;

  return createPortal(
    <div
      aria-hidden={!visible}
      className="pointer-events-none fixed z-[9999]"
      style={{
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.w}px`,
        height: `${box.h}px`,
        transform: `rotate(${rotate}deg)`,
        transformOrigin: 'center center',
      }}
    >
      {/* Dashed selection outline */}
      <div
        className="pointer-events-none absolute inset-0 rounded-[inherit]"
        style={{
          outline: '2px dashed #D1F568',
          outlineOffset: '3px',
        }}
      />

      {/* Top-centered Rotate Handle positioned above the element so it never overlaps label text */}
      {onRotateStart && (
        <div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 flex flex-col items-center"
          style={{ top: `${rotateOffsetY}px` }}
        >
          <button
            type="button"
            onPointerDown={onRotateStart}
            onClick={(e) => e.stopPropagation()}
            aria-label="Drag to rotate element"
            title="Drag to rotate (0°–360°)"
            className="pointer-events-auto flex h-6 w-6 min-h-[24px] min-w-[24px] cursor-grab items-center justify-center rounded-full border-2 border-[#0A1020] bg-white text-[#0A1020] shadow-md hover:scale-110 active:cursor-grabbing touch-none"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <span className="h-2.5 w-px bg-[#D1F568]" />
        </div>
      )}

      {/* 8 Resize Handles: invisible 24px corner/edge hit targets with exact resize cursors */}
      {HANDLES.map((h) => (
        <button
          key={h.dir}
          type="button"
          onPointerDown={(e) => onResizeStart(h.dir, e)}
          onClick={(e) => e.stopPropagation()}
          aria-label={h.label}
          title={`${h.label} (Shift: lock ratio, Alt: from center)`}
          className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 min-h-[24px] min-w-[24px] items-center justify-center bg-transparent touch-none"
          style={{
            left: h.left,
            top: h.top,
            cursor: h.cursor,
          }}
        />
      ))}
    </div>,
    document.body
  );
}
