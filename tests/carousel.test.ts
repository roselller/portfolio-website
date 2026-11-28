import assert from "node:assert/strict";
import test from "node:test";
import {
  keyMove,
  parkedOffset,
  planSlideTransitions,
  slideOffset,
  slideState,
  stepIndex,
  swipeStep,
} from "../src/lib/carousel";

test("offsets run around the loop, so the first and last slides are neighbours", () => {
  const offsets = (active: number) =>
    [0, 1, 2, 3, 4, 5].map((index) => slideOffset(index, active, 6));
  assert.deepEqual(offsets(0), [0, 1, 2, 3, -2, -1]);
  assert.deepEqual(offsets(5), [1, 2, 3, -2, -1, 0]);
  assert.deepEqual(offsets(3), [3, -2, -1, 0, 1, 2]);
});

test("the slide straight across an even loop counts as ahead, never both ways", () => {
  assert.equal(slideOffset(3, 0, 6), 3);
  assert.equal(slideOffset(0, 3, 6), 3);
  assert.equal(slideOffset(1, 0, 2), 1);
});

test("odd loops are symmetric and small loops do not break", () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((index) => slideOffset(index, 0, 5)),
    [0, 1, 2, -2, -1],
  );
  assert.equal(slideOffset(0, 0, 1), 0);
  assert.equal(slideOffset(0, 0, 0), 0);
});

test("only the active slide and its two neighbours are visible", () => {
  assert.equal(slideState(0), "active");
  assert.equal(slideState(1), "side");
  assert.equal(slideState(-1), "side");
  assert.equal(slideState(2), "hidden");
  assert.equal(slideState(-3), "hidden");
});

test("far slides are parked just past the side slides", () => {
  assert.equal(parkedOffset(3), 2);
  assert.equal(parkedOffset(-3), -2);
  assert.equal(parkedOffset(1), 1);
  assert.equal(parkedOffset(0), 0);
});

test("stepping wraps around in both directions", () => {
  assert.equal(stepIndex(5, 1, 6), 0);
  assert.equal(stepIndex(0, -1, 6), 5);
  assert.equal(stepIndex(2, 1, 6), 3);
  assert.equal(stepIndex(2, -8, 6), 0);
  assert.equal(stepIndex(0, 1, 0), 0);
});

test("keys: arrows step, Home and End jump, anything else is ignored", () => {
  assert.deepEqual(keyMove("ArrowRight"), { step: 1 });
  assert.deepEqual(keyMove("ArrowLeft"), { step: -1 });
  assert.deepEqual(keyMove("Home"), { to: "first" });
  assert.deepEqual(keyMove("End"), { to: "last" });
  assert.equal(keyMove("Enter"), null);
  assert.equal(keyMove("a"), null);
});

test("a swipe needs enough sideways travel, and mostly vertical drags are scrolling", () => {
  assert.equal(swipeStep(-60, 5), 1);
  assert.equal(swipeStep(60, -5), -1);
  assert.equal(swipeStep(-39, 0), 0);
  assert.equal(swipeStep(-60, 80), 0);
  assert.equal(swipeStep(-60, 45), 1);
  assert.equal(swipeStep(0, 0), 0);
});

function initial(count: number, active = 0) {
  return Array.from({ length: count }, (_, i) =>
    parkedOffset(slideOffset(i, active, count)),
  );
}

test("single-step transitions glide visible cards uniformly and snap hidden wraps", () => {
  const plan = planSlideTransitions(initial(6, 0), 0, 1, 6, 1);
  // Slides 0, 1, 2, 5 glide left by 1; slide 3 stays parked; slide 4 teleports -2 -> +2.
  assert.deepEqual(
    plan.map((item) => item.toOffset),
    [-1, 0, 1, 2, 2, -2],
  );
  assert.equal(plan[4].instant, true);
  assert.equal(plan[0].instant, false);
  assert.equal(plan[1].instant, false);
  assert.equal(plan[2].fromOffset, null);
  assert.equal(plan[5].instant, false);
});

test("multi-step jumps move all exiting and entering cards in one direction without cross-overs", () => {
  // 0 -> 3 on 6 slides (delta = +3): cards 5, 0, 1 exit left; cards 2, 3, 4 enter from right.
  const jump3 = planSlideTransitions(initial(6, 0), 0, 3, 6);
  assert.deepEqual(
    jump3.map((item) => item.toOffset),
    [-3, -2, -1, 0, 1, -4],
  );
  // Entering cards stagger from +2, +3, +4 so none overlap or cross from the left.
  assert.equal(jump3[2].fromOffset, null); // already at +2
  assert.equal(jump3[3].fromOffset, 3);
  assert.equal(jump3[3].fromHidden, true);
  assert.equal(jump3[4].fromOffset, 4);
  assert.equal(jump3[4].fromHidden, true);

  // 0 -> 2 on 6 slides (delta = +2): slide 5 exits left to -3 instead of flying to +2.
  const jump2 = planSlideTransitions(initial(6, 0), 0, 2, 6);
  assert.equal(jump2[5].toOffset, -3);
  assert.equal(jump2[0].toOffset, -2);
  assert.equal(jump2[1].toOffset, -1);
  assert.equal(jump2[2].toOffset, 0);
  assert.equal(jump2[3].fromOffset, 3);
  assert.equal(jump2[3].toOffset, 1);
  // Slide 4 stays hidden and teleports silently from -2 to +2.
  assert.equal(jump2[4].toOffset, 2);
  assert.equal(jump2[4].instant, true);
});

test("small loops (2, 3, 4 slides) never send cards flying across the center", () => {
  // 4 slides: 0 -> 1 exits slide 3 to -2, then 1 -> 2 snaps slide 3 to +2 before gliding to +1.
  const step1 = planSlideTransitions(initial(4, 0), 0, 1, 4, 1);
  assert.equal(step1[3].toOffset, -2);
  assert.equal(step1[3].instant, false);
  const step2 = planSlideTransitions(
    step1.map((item) => item.toOffset),
    1,
    2,
    4,
    1,
  );
  assert.equal(step2[3].fromOffset, 2);
  assert.equal(step2[3].fromHidden, true);
  assert.equal(step2[3].toOffset, 1);

  // 3 slides: 0 -> 1 snaps slide 2 from -1 to +2 (hidden) and glides into +1.
  const three = planSlideTransitions(initial(3, 0), 0, 1, 3, 1);
  assert.equal(three[0].toOffset, -1);
  assert.equal(three[1].toOffset, 0);
  assert.equal(three[2].fromOffset, 2);
  assert.equal(three[2].fromHidden, true);
  assert.equal(three[2].toOffset, 1);

  // 2 slides stepping backwards: slide 0 glides 0 -> +1, slide 1 snaps to -2 and glides to 0.
  const twoBack = planSlideTransitions(initial(2, 0), 0, 1, 2, -1);
  assert.equal(twoBack[0].fromOffset, null);
  assert.equal(twoBack[0].toOffset, 1);
  assert.equal(twoBack[1].fromOffset, -2);
  assert.equal(twoBack[1].fromHidden, true);
  assert.equal(twoBack[1].toOffset, 0);
});
