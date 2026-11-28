// Pure carousel maths for the project carousel (no DOM, so it can be tested).
// Slides sit on a loop: the one in focus is "active", the two beside it are
// "side" slides, and everything further away is parked out of sight.

export type SlideState = "active" | "side" | "hidden";

/** Slides further than this are parked here, out of sight, until they come back. */
export const PARK_OFFSET = 2;

/**
 * Signed distance from the active slide to slide `index` around a loop of
 * `count` slides: negative is to the left, positive to the right. When two
 * directions are equally short (the slide straight across an even loop) it
 * counts as being ahead.
 */
export function slideOffset(index: number, active: number, count: number) {
  if (count <= 0) return 0;
  let distance = (((index - active) % count) + count) % count;
  if (distance > count / 2) distance -= count;
  return distance;
}

export function slideState(offset: number): SlideState {
  const distance = Math.abs(offset);
  if (distance === 0) return "active";
  return distance === 1 ? "side" : "hidden";
}

/** Offset used for positioning: far slides wait just past the side slides. */
export function parkedOffset(offset: number) {
  return Math.max(-PARK_OFFSET, Math.min(PARK_OFFSET, offset));
}

export type SlideTransition = {
  /** Starting slot to snap to (with transition disabled) before gliding, or null to glide from current position. */
  fromOffset: number | null;
  /** Whether the snap start should also start hidden (opacity 0, parked scale). */
  fromHidden: boolean;
  /** Final visual offset for this slide. */
  toOffset: number;
  /** True when a hidden slide teleports between park edges with no animation. */
  instant: boolean;
};

/**
 * Plans how every slide moves from `prevActive` to `nextActive` so slides behave
 * as one continuous ribbon: exiting cards keep moving off the exit edge, entering
 * cards glide in from staggered incoming slots, and off-screen wraps snap silently.
 */
export function planSlideTransitions(
  prevPositions: readonly number[],
  prevActive: number,
  nextActive: number,
  count: number,
  explicitStep?: number,
): SlideTransition[] {
  if (count <= 0) return [];
  const prev = ((prevActive % count) + count) % count;
  const next = ((nextActive % count) + count) % count;
  const delta =
    explicitStep !== undefined && explicitStep !== 0
      ? explicitStep
      : slideOffset(next, prev, count);

  if (delta === 0) {
    return Array.from({ length: count }, (_, index) => ({
      fromOffset: null,
      fromHidden: false,
      toOffset:
        prevPositions[index] ?? parkedOffset(slideOffset(index, next, count)),
      instant: false,
    }));
  }

  const dir = delta > 0 ? 1 : -1;

  return Array.from({ length: count }, (_, index) => {
    const prevRaw = slideOffset(index, prev, count);
    const prevState = slideState(prevRaw);
    const prevPos = prevPositions[index] ?? parkedOffset(prevRaw);
    const nextRaw = slideOffset(index, next, count);
    const nextState = slideState(nextRaw);
    const nextParked = parkedOffset(nextRaw);

    if (prevState === "hidden" && nextState === "hidden") {
      return {
        fromOffset: null,
        fromHidden: false,
        toOffset: nextParked,
        instant: prevPos !== nextParked,
      };
    }

    if (prevState !== "hidden" && nextState === "hidden") {
      return {
        fromOffset: null,
        fromHidden: false,
        toOffset: prevPos - delta,
        instant: false,
      };
    }

    if (prevState === "hidden") {
      const ribbonStart = nextRaw + delta;
      const start =
        dir * ribbonStart < PARK_OFFSET ? dir * PARK_OFFSET : ribbonStart;
      const needsSnap = prevPos !== start;
      return {
        fromOffset: needsSnap ? start : null,
        fromHidden: needsSnap,
        toOffset: nextRaw,
        instant: false,
      };
    }

    // Both previous and next states are visible ("active" or "side").
    if (prevPos - nextRaw === delta) {
      return {
        fromOffset: null,
        fromHidden: false,
        toOffset: nextRaw,
        instant: false,
      };
    }

    // Small loops (2–3 slides): a visible card wrapping to the opposite side
    // enters cleanly from the incoming edge instead of crossing the center.
    const ribbonStart = nextRaw + delta;
    const start =
      dir * ribbonStart < PARK_OFFSET ? dir * PARK_OFFSET : ribbonStart;
    return {
      fromOffset: start,
      fromHidden: true,
      toOffset: nextRaw,
      instant: false,
    };
  });
}

/** The slide `step` places away from `active`, wrapping around the loop. */
export function stepIndex(active: number, step: number, count: number) {
  if (count <= 0) return 0;
  return (((active + step) % count) + count) % count;
}

export type KeyMove = { step: number } | { to: "first" | "last" } | null;

/** What a key press does to the carousel (arrow keys step, Home/End jump). */
export function keyMove(key: string): KeyMove {
  switch (key) {
    case "ArrowRight":
      return { step: 1 };
    case "ArrowLeft":
      return { step: -1 };
    case "Home":
      return { to: "first" };
    case "End":
      return { to: "last" };
    default:
      return null;
  }
}

/** Distance a finger or pointer must travel sideways to count as a swipe. */
export const SWIPE_DISTANCE = 40;

/**
 * Turns a drag into a step: dragging left moves to the next slide. Mostly
 * vertical drags are scrolling, not swiping, so they do nothing.
 */
export function swipeStep(deltaX: number, deltaY: number): number {
  if (Math.abs(deltaX) < SWIPE_DISTANCE) return 0;
  if (Math.abs(deltaX) < Math.abs(deltaY) * 1.2) return 0;
  return deltaX < 0 ? 1 : -1;
}
