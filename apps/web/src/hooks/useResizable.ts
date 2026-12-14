'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type ResizeHandleDirection = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface ResizableRect {
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  rotate: number;
}

export interface UseResizableOptions {
  initialWidth?: number;
  initialHeight?: number;
  minWidth?: number;
  minHeight?: number;
  // TODO: Adjust maxHeight if taller multi-line header controls are added later
  maxHeight?: number;
  containerRef?: React.RefObject<HTMLElement | null>;
  controlledValue?: Partial<ResizableRect>;
  storageKey?: string;
  enabled?: boolean;
  onCommit?: (rect: ResizableRect) => void;
}

function clamp(val: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, val));
}

export function useResizable({
  initialWidth = 148,
  initialHeight = 38,
  minWidth = 120,
  minHeight = 36,
  maxHeight = 160,
  containerRef,
  controlledValue,
  storageKey,
  enabled = true,
  onCommit,
}: UseResizableOptions) {
  const [rect, setRect] = useState<ResizableRect>(() => ({
    width: Math.max(minWidth, controlledValue?.width ?? initialWidth),
    height: Math.max(minHeight, controlledValue?.height ?? initialHeight),
    offsetX: controlledValue?.offsetX ?? 0,
    offsetY: controlledValue?.offsetY ?? 0,
    rotate: controlledValue?.rotate ?? 0,
  }));
  const [isDragging, setIsDragging] = useState(false);

  const rectRef = useRef<ResizableRect>(rect);
  const rafRef = useRef<number | null>(null);
  const hydratedRef = useRef(false);

  const updateRect = useCallback((next: ResizableRect) => {
    rectRef.current = next;
    setRect(next);
  }, []);

  // Restore persisted rect from localStorage when available
  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') {
      hydratedRef.current = true;
      return;
    }
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw && controlledValue?.width === undefined && controlledValue?.height === undefined) {
        const parsed = JSON.parse(raw) as Partial<ResizableRect>;
        if (typeof parsed.width === 'number' && typeof parsed.height === 'number') {
          updateRect({
            width: Math.max(minWidth, parsed.width),
            height: clamp(parsed.height, minHeight, maxHeight),
            offsetX: Number(parsed.offsetX ?? 0),
            offsetY: Number(parsed.offsetY ?? 0),
            rotate: Number(parsed.rotate ?? 0),
          });
        }
      }
    } catch {
      // Ignore malformed localStorage entries
    }
    hydratedRef.current = true;
  }, [storageKey, minWidth, minHeight, maxHeight, controlledValue?.width, controlledValue?.height, updateRect]);

  // Keep local state in sync when controlled project state changes (e.g. Reset button or draft load)
  useEffect(() => {
    if (isDragging) return;
    if (
      controlledValue?.width === undefined &&
      controlledValue?.height === undefined &&
      controlledValue?.offsetX === undefined &&
      controlledValue?.offsetY === undefined &&
      controlledValue?.rotate === undefined
    ) {
      return;
    }
    const next: ResizableRect = {
      width: Math.max(minWidth, controlledValue.width ?? initialWidth),
      height: clamp(controlledValue.height ?? initialHeight, minHeight, maxHeight),
      offsetX: controlledValue.offsetX ?? 0,
      offsetY: controlledValue.offsetY ?? 0,
      rotate: controlledValue.rotate ?? 0,
    };
    const prev = rectRef.current;
    if (
      prev.width !== next.width ||
      prev.height !== next.height ||
      prev.offsetX !== next.offsetX ||
      prev.offsetY !== next.offsetY ||
      prev.rotate !== next.rotate
    ) {
      updateRect(next);
    }
  }, [
    isDragging,
    controlledValue?.width,
    controlledValue?.height,
    controlledValue?.offsetX,
    controlledValue?.offsetY,
    controlledValue?.rotate,
    minWidth,
    minHeight,
    maxHeight,
    initialWidth,
    initialHeight,
    updateRect,
  ]);

  const persistAndCommit = useCallback(
    (finalRect: ResizableRect) => {
      if (storageKey && typeof window !== 'undefined' && hydratedRef.current) {
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(finalRect));
        } catch {
          // Ignore storage quota errors
        }
      }
      onCommit?.(finalRect);
    },
    [storageKey, onCommit]
  );

  const startResize = useCallback(
    (dir: ResizeHandleDirection, e: React.PointerEvent<HTMLElement>) => {
      if (!enabled) return;
      e.preventDefault();
      e.stopPropagation();

      const captureTarget = e.currentTarget;
      try {
        captureTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore if capture unsupported
      }

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const start = { ...rectRef.current };
      const containerMaxW = containerRef?.current?.clientWidth || 1280;
      const maxWidth = Math.max(minWidth, containerMaxW);
      const aspect = start.width / Math.max(1, start.height);

      const hasW = dir === 'w' || dir === 'nw' || dir === 'sw';
      const hasE = dir === 'e' || dir === 'ne' || dir === 'se';
      const hasN = dir === 'n' || dir === 'nw' || dir === 'ne';
      const hasS = dir === 's' || dir === 'sw' || dir === 'se';
      const isCorner = (hasW || hasE) && (hasN || hasS);

      setIsDragging(true);
      const prevUserSelect = document.body.style.userSelect;
      document.body.style.userSelect = 'none';

      let latestEvent: PointerEvent | null = null;

      const applyFrame = () => {
        rafRef.current = null;
        const ev = latestEvent;
        if (!ev) return;

        const dx = ev.clientX - startClientX;
        const dy = ev.clientY - startClientY;
        const fromCenter = ev.altKey;
        const keepAspect = ev.shiftKey && isCorner;
        const factor = fromCenter ? 2 : 1;

        let nextW = start.width;
        let nextH = start.height;

        if (hasE) nextW = start.width + dx * factor;
        else if (hasW) nextW = start.width - dx * factor;

        if (hasS) nextH = start.height + dy * factor;
        else if (hasN) nextH = start.height - dy * factor;

        if (keepAspect) {
          const scaleW = nextW / start.width;
          const scaleH = nextH / start.height;
          const chosenScale = Math.abs(scaleW - 1) >= Math.abs(scaleH - 1) ? scaleW : scaleH;
          const minScale = Math.max(minWidth / start.width, minHeight / start.height);
          const maxScale = Math.min(maxWidth / start.width, maxHeight / start.height);
          const clampedScale = clamp(chosenScale, minScale, maxScale);
          nextW = start.width * clampedScale;
          nextH = Math.max(minHeight, (start.width * clampedScale) / aspect);
        } else {
          nextW = clamp(nextW, minWidth, maxWidth);
          nextH = clamp(nextH, minHeight, maxHeight);
        }

        const finalW = Math.round(nextW);
        const finalH = Math.round(nextH);
        const dW = finalW - start.width;
        const dH = finalH - start.height;

        let nextOffsetX = start.offsetX;
        let nextOffsetY = start.offsetY;

        if (fromCenter) {
          if (hasW || hasE) nextOffsetX = start.offsetX - dW / 2;
          if (hasN || hasS) nextOffsetY = start.offsetY - dH / 2;
        } else {
          // Moving left edge shifts translateX so the right edge stays pinned.
          if (hasW) nextOffsetX = start.offsetX - dW;
          // Moving top edge shifts translateY so the bottom edge stays pinned.
          if (hasN) nextOffsetY = start.offsetY - dH;
        }

        updateRect({
          ...start,
          width: finalW,
          height: finalH,
          offsetX: Math.round(nextOffsetX),
          offsetY: Math.round(nextOffsetY),
        });
      };

      const onMove = (ev: PointerEvent) => {
        latestEvent = ev;
        if (rafRef.current === null) {
          rafRef.current = window.requestAnimationFrame(applyFrame);
        }
      };

      const finish = () => {
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        try {
          captureTarget.releasePointerCapture?.(e.pointerId);
        } catch {
          // Ignore if already released
        }
        document.body.style.userSelect = prevUserSelect;
        setIsDragging(false);
        persistAndCommit(rectRef.current);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    },
    [enabled, containerRef, minWidth, minHeight, maxHeight, updateRect, persistAndCommit]
  );

  const startRotate = useCallback(
    (targetEl: HTMLElement | null, e: React.PointerEvent<HTMLElement>) => {
      if (!enabled || !targetEl) return;
      e.preventDefault();
      e.stopPropagation();

      const captureTarget = e.currentTarget;
      try {
        captureTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore
      }

      const box = targetEl.getBoundingClientRect();
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
      const start = { ...rectRef.current };

      setIsDragging(true);
      const prevUserSelect = document.body.style.userSelect;
      document.body.style.userSelect = 'none';

      let latestEvent: PointerEvent | null = null;

      const applyRotate = () => {
        rafRef.current = null;
        const ev = latestEvent;
        if (!ev) return;
        const angle = Math.atan2(ev.clientY - cy, ev.clientX - cx) * (180 / Math.PI);
        const nextRotate = ((Math.round(start.rotate + (angle - startAngle)) % 360) + 360) % 360;
        updateRect({ ...rectRef.current, rotate: nextRotate });
      };

      const onMove = (ev: PointerEvent) => {
        latestEvent = ev;
        if (rafRef.current === null) {
          rafRef.current = window.requestAnimationFrame(applyRotate);
        }
      };

      const finish = () => {
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        try {
          captureTarget.releasePointerCapture?.(e.pointerId);
        } catch {
          // Ignore
        }
        document.body.style.userSelect = prevUserSelect;
        setIsDragging(false);
        persistAndCommit(rectRef.current);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    },
    [enabled, updateRect, persistAndCommit]
  );

  return {
    rect,
    isDragging,
    startResize,
    startRotate,
    setRect: updateRect,
  };
}
