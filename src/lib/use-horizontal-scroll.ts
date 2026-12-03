"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";

export interface UseHorizontalScrollOptions {
  stepRatio?: number;
  minStepPx?: number;
  depsKey?: string | number;
}

export function useHorizontalScroll<T extends HTMLElement = HTMLElement>(
  options: UseHorizontalScrollOptions = {}
) {
  const { stepRatio = 0.72, minStepPx = 200, depsKey } = options;

  const scrollRef = useRef<T | null>(null);
  const [scrollState, setScrollState] = useState({
    canScrollLeft: false,
    canScrollRight: false,
    hasOverflow: false,
  });
  const [isDragging, setIsDragging] = useState(false);

  const lastManualScrollAtRef = useRef<number>(0);
  const targetScrollRef = useRef<{ value: number; time: number } | null>(null);
  const animRafRef = useRef<number | null>(null);
  const didDragRef = useRef(false);

  const cancelAnimation = useCallback(() => {
    if (animRafRef.current !== null) {
      window.cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
  }, []);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;

    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const hasOverflow = maxScroll > 4;
    const canScrollLeft = hasOverflow && el.scrollLeft > 2;
    const canScrollRight = hasOverflow && el.scrollLeft < maxScroll - 2;

    setScrollState((prev) => {
      if (
        prev.canScrollLeft === canScrollLeft &&
        prev.canScrollRight === canScrollRight &&
        prev.hasOverflow === hasOverflow
      ) {
        return prev;
      }
      return { canScrollLeft, canScrollRight, hasOverflow };
    });
  }, []);

  const animateScrollTo = useCallback(
    (targetLeft: number, instant = false) => {
      const el = scrollRef.current;
      if (!el) return;

      cancelAnimation();

      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const clampedTarget = Math.max(0, Math.min(maxScroll, Math.round(targetLeft)));

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (instant || prefersReducedMotion || Math.abs(clampedTarget - el.scrollLeft) < 2) {
        el.scrollLeft = clampedTarget;
        updateScrollState();
        return;
      }

      const startLeft = el.scrollLeft;
      const distance = clampedTarget - startLeft;
      const durationMs = 240;
      const startTime = performance.now();

      const tick = (now: number) => {
        const currentEl = scrollRef.current;
        if (!currentEl) {
          animRafRef.current = null;
          return;
        }
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        currentEl.scrollLeft = startLeft + distance * eased;
        updateScrollState();

        if (t < 1) {
          animRafRef.current = window.requestAnimationFrame(tick);
        } else {
          currentEl.scrollLeft = clampedTarget;
          animRafRef.current = null;
          updateScrollState();
        }
      };

      animRafRef.current = window.requestAnimationFrame(tick);
    },
    [cancelAnimation, updateScrollState]
  );

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    updateScrollState();
    const rafId = window.requestAnimationFrame(updateScrollState);
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        updateScrollState();
      });
    }

    const onScroll = () => {
      updateScrollState();
    };

    const onResize = () => {
      updateScrollState();
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        updateScrollState();
      });
      resizeObserver.observe(el);
      if (el.firstElementChild) {
        resizeObserver.observe(el.firstElementChild);
      }
    }

    return () => {
      cancelAnimation();
      window.cancelAnimationFrame(rafId);
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      resizeObserver?.disconnect();
    };
  }, [updateScrollState, cancelAnimation, depsKey]);

  const scrollByDirection = useCallback(
    (direction: "left" | "right") => {
      const el = scrollRef.current;
      if (!el) return;

      const now = Date.now();
      lastManualScrollAtRef.current = now;

      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const step = Math.max(minStepPx, Math.round(el.clientWidth * stepRatio));
      const delta = direction === "right" ? step : -step;

      const baseLeft =
        targetScrollRef.current && now - targetScrollRef.current.time < 420
          ? targetScrollRef.current.value
          : el.scrollLeft;

      const nextTarget = Math.max(0, Math.min(maxScroll, baseLeft + delta));
      targetScrollRef.current = { value: nextTarget, time: now };

      animateScrollTo(nextTarget, false);
    },
    [minStepPx, stepRatio, animateScrollTo]
  );

  const centerElement = useCallback(
    (itemEl: HTMLElement | null, instant = false) => {
      const el = scrollRef.current;
      if (!el || !itemEl) return;

      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      if (maxScroll <= 2) return;

      const containerRect = el.getBoundingClientRect();
      const itemRect = itemEl.getBoundingClientRect();

      // If already comfortably visible inside the viewport, keep rail steady
      if (
        !instant &&
        itemRect.left >= containerRect.left + 12 &&
        itemRect.right <= containerRect.right - 12
      ) {
        return;
      }

      const offsetWithinScroll =
        itemRect.left - containerRect.left + el.scrollLeft + itemRect.width / 2 - containerRect.width / 2;

      const nextLeft = Math.max(0, Math.min(maxScroll, offsetWithinScroll));
      targetScrollRef.current = { value: nextLeft, time: Date.now() };

      animateScrollTo(nextLeft, instant);
    },
    [animateScrollTo]
  );

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<T>) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const el = scrollRef.current;
      if (!el) return;

      cancelAnimation();
      const startX = e.clientX;
      const startScrollLeft = el.scrollLeft;
      let draggingNow = false;
      didDragRef.current = false;

      const onPointerMove = (moveEvent: PointerEvent) => {
        const dx = moveEvent.clientX - startX;
        if (!draggingNow && Math.abs(dx) > 6) {
          draggingNow = true;
          didDragRef.current = true;
          setIsDragging(true);
        }
        if (draggingNow) {
          lastManualScrollAtRef.current = Date.now();
          el.scrollLeft = startScrollLeft - dx;
        }
      };

      const onPointerUp = () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerUp);
        if (draggingNow) {
          setIsDragging(false);
          window.setTimeout(() => {
            didDragRef.current = false;
          }, 0);
        }
      };

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerUp);
    },
    [cancelAnimation]
  );

  const onClickCapture = useCallback((e: ReactMouseEvent<T>) => {
    if (didDragRef.current) {
      e.preventDefault();
      e.stopPropagation();
      didDragRef.current = false;
    }
  }, []);

  return {
    scrollRef,
    canScrollLeft: scrollState.canScrollLeft,
    canScrollRight: scrollState.canScrollRight,
    hasOverflow: scrollState.hasOverflow,
    isDragging,
    lastManualScrollAtRef,
    scrollByDirection,
    centerElement,
    pointerHandlers: {
      onPointerDown,
      onClickCapture,
    },
  };
}
