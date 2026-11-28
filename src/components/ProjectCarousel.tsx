"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import Link from "next/link";
import { ArrowUpRight, Star } from "lucide-react";
import type { Project } from "@/data/projects";
import {
  keyMove,
  parkedOffset,
  planSlideTransitions,
  slideOffset,
  slideState,
  stepIndex,
  swipeStep,
  type SlideTransition,
} from "@/lib/carousel";
import { formatCount } from "@/lib/format-count";
import { ProjectCoverTitle } from "./ProjectCoverTitle";
import { ButtonAscii } from "./ui/ButtonAscii";
import { useProjectView } from "./ProjectViewProvider";

// How long each project stays in focus while the carousel moves on its own.
const AUTO_ADVANCE_MS = 5000;
// A click that lands right after a swipe is the swipe's own, not a tap.
const SWIPE_CLICK_GUARD_MS = 350;
// Mouse effects only for devices that really hover, like ButtonAscii.
const FINE_POINTER = "(hover: hover) and (pointer: fine)";

function subscribeToVisibility(callback: () => void) {
  document.addEventListener("visibilitychange", callback);
  return () => document.removeEventListener("visibilitychange", callback);
}

function CardContent({
  project,
  index,
  sample,
}: {
  project: Project;
  index: number;
  sample: boolean;
}) {
  return (
    <>
      <span className="carousel-card-number">
        {String(index + 1).padStart(2, "0")} /{" "}
        {(project.isSample ?? sample) ? "CONCEPT" : "PROJECT"}
      </span>
      <ArrowUpRight
        className="carousel-card-arrow"
        size={22}
        aria-hidden="true"
      />
      <div className="carousel-card-main">
        <ProjectCoverTitle title={project.title} as="h3" />
        <p className="carousel-card-about">{project.shortDescription}</p>
      </div>
      <div className="carousel-card-meta">
        <div className="tag-list">
          {project.techStack.slice(0, 2).map((tech) => (
            <span key={tech}>{tech}</span>
          ))}
        </div>
        {project.stars != null && (
          <span className="carousel-card-stars">
            <Star size={14} aria-hidden="true" />
            {formatCount(project.stars)}
            <span className="sr-only"> stars</span>
          </span>
        )}
      </div>
    </>
  );
}

function initialPositions(count: number) {
  return Array.from({ length: count }, (_, index) =>
    parkedOffset(slideOffset(index, 0, count)),
  );
}

type CarouselState = {
  active: number;
  count: number;
  positions: number[];
  transitions: SlideTransition[];
  tick: number;
};

function applyCarouselMove(
  prev: CarouselState,
  computeNext: (prevActive: number) => number,
  count: number,
  explicitStep?: number,
): CarouselState {
  if (count <= 1) return prev;
  const prevPositions =
    prev.count === count ? prev.positions : initialPositions(count);
  const prevActive =
    prev.count === count ? ((prev.active % count) + count) % count : 0;
  const nextActive = computeNext(prevActive);
  if (nextActive === prevActive && !explicitStep) return prev;
  const transitions = planSlideTransitions(
    prevPositions,
    prevActive,
    nextActive,
    count,
    explicitStep,
  );
  return {
    active: nextActive,
    count,
    positions: transitions.map((item) => item.toOffset),
    transitions,
    tick: prev.tick + 1,
  };
}

/**
 * The list view of the Work page: the project in focus in the middle, its
 * neighbours faded out on either side, and dots underneath. It moves on its
 * own until the visitor takes over (any click, swipe or key press stops it for
 * good), pauses while the pointer or keyboard focus is on it, the tab is
 * hidden or it is off screen, and never moves when motion is reduced.
 */
export function ProjectCarousel({
  projects,
  sample,
}: {
  projects: Project[];
  sample: boolean;
}) {
  const { reduced } = useProjectView();
  const count = projects.length;
  const [carousel, setCarousel] = useState<CarouselState>(() => ({
    active: 0,
    count,
    positions: initialPositions(count),
    transitions: [],
    tick: 0,
  }));
  const [stopped, setStopped] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  // A page opened in a background tab starts out paused, not playing.
  const tabVisible = useSyncExternalStore(
    subscribeToVisibility,
    () => !document.hidden,
    () => true,
  );
  const region = useRef<HTMLElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const justSwiped = useRef(false);
  const tiltFrame = useRef(0);
  // Set by a key press made on a card, so focus follows the card that takes over.
  const refocusCard = useRef(false);

  const synced = carousel.count === count;
  const current = count
    ? (((synced ? carousel.active : 0) % count) + count) % count
    : 0;
  const positions = synced ? carousel.positions : initialPositions(count);
  const autoplay = !reduced && !stopped && count > 1;
  const paused = hovering || focusWithin || !onScreen || !tabVisible;

  function move(
    computeNext: (prevActive: number) => number,
    explicitStep?: number,
  ) {
    setCarousel((prev) =>
      applyCarouselMove(prev, computeNext, count, explicitStep),
    );
  }

  useEffect(() => {
    if (!autoplay || paused) return;
    const timer = window.setTimeout(
      () =>
        setCarousel((prev) =>
          applyCarouselMove(
            prev,
            (index) => stepIndex(index, 1, count),
            count,
            1,
          ),
        ),
      AUTO_ADVANCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [autoplay, paused, current, count]);

  useEffect(() => {
    const element = region.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => setOnScreen(entry.isIntersecting),
      { threshold: 0.2 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(tiltFrame.current);
    };
  }, []);

  // Synchronise wrapping/entering slide starts before paint so cards glide as
  // one ribbon without crossing the center; drop stale tilt angles on inactive
  // cards; move keyboard focus to the newly active card after arrow/Home/End.
  useLayoutEffect(() => {
    const root = region.current;
    if (!root) return;
    cancelAnimationFrame(tiltFrame.current);
    const slides = root.querySelectorAll<HTMLElement>(".carousel-slide");
    for (const slide of slides) {
      if (slide.dataset.state !== "active") {
        delete slide.dataset.tilting;
        slide.style.removeProperty("--tilt-x");
        slide.style.removeProperty("--tilt-y");
      }
    }
    if (
      !reduced &&
      synced &&
      carousel.tick > 0 &&
      carousel.transitions.length === slides.length
    ) {
      const snapped: Array<{
        slide: HTMLElement;
        transition: SlideTransition;
      }> = [];
      for (let i = 0; i < slides.length; i++) {
        const transition = carousel.transitions[i];
        if (!transition.instant && transition.fromOffset === null) continue;
        const slide = slides[i];
        slide.style.transition = "none";
        if (transition.fromOffset !== null) {
          slide.style.setProperty("--offset", String(transition.fromOffset));
          if (transition.fromHidden) {
            slide.style.opacity = "0";
            slide.style.setProperty("--state-scale", "0.8");
          }
        }
        snapped.push({ slide, transition });
      }
      if (snapped.length > 0) {
        void root.offsetWidth;
        for (const { slide, transition } of snapped) {
          slide.style.removeProperty("transition");
          if (transition.fromOffset !== null) {
            slide.style.setProperty("--offset", String(transition.toOffset));
            if (transition.fromHidden) {
              slide.style.removeProperty("opacity");
              slide.style.removeProperty("--state-scale");
            }
          }
        }
        // Flush once more so entering slides begin transitioning in the same
        // frame as slides that did not need a snap.
        void root.offsetWidth;
      }
    }
    if (!refocusCard.current) return;
    refocusCard.current = false;
    root
      .querySelector<HTMLElement>(
        '.carousel-slide[data-state="active"] .carousel-card',
      )
      ?.focus({ preventScroll: true });
  }, [carousel.tick, carousel.transitions, reduced, synced]);

  // Anything the visitor does hands the carousel over to them for good.
  function goTo(index: number, explicitStep?: number) {
    move(() => index, explicitStep);
    setStopped(true);
  }
  function stepBy(step: number) {
    move((index) => stepIndex(index, step, count), step);
    setStopped(true);
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    // Browser and system shortcuts (Alt+Left for back, Cmd+Arrow, ...) are not ours.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    const moveKey = keyMove(event.key);
    if (!moveKey) return;
    event.preventDefault();
    const target =
      "step" in moveKey
        ? stepIndex(current, moveKey.step, count)
        : moveKey.to === "first"
          ? 0
          : count - 1;
    // Only when the focused card changes will the layout effect above run.
    refocusCard.current =
      target !== current &&
      event.target instanceof Element &&
      event.target.closest(".carousel-card") !== null;
    goTo(target, "step" in moveKey ? moveKey.step : undefined);
  }

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    // Mouse users click side cards and dots; dragging is for fingers and pens.
    if (event.pointerType === "mouse") return;
    swipeStart.current = { x: event.clientX, y: event.clientY };
  }
  function onPointerUp(event: PointerEvent<HTMLElement>) {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start) return;
    const step = swipeStep(event.clientX - start.x, event.clientY - start.y);
    if (!step) return;
    stepBy(step);
    justSwiped.current = true;
    window.setTimeout(() => {
      justSwiped.current = false;
    }, SWIPE_CLICK_GUARD_MS);
  }

  // The focused card leans towards the pointer. The pointer's place on its slide
  // is handed to CSS as two numbers from -1 to 1 (set on the slide, which never
  // tilts, so the pointer is measured against a box that stays put; the card
  // inherits them. Never register them with @property: that stops the
  // inheriting). The angle limit lives in CSS (--carousel-tilt).
  function onTiltMove(event: PointerEvent<HTMLElement>) {
    if (
      reduced ||
      event.pointerType !== "mouse" ||
      !window.matchMedia(FINE_POINTER).matches
    ) {
      return;
    }
    // React clears these after the handler returns, so take them now.
    const slide = event.currentTarget;
    const { clientX, clientY } = event;
    cancelAnimationFrame(tiltFrame.current);
    tiltFrame.current = requestAnimationFrame(() => {
      if (slide.dataset.state !== "active") return;
      const box = slide.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const x = ((clientX - box.left) / box.width) * 2 - 1;
      const y = ((clientY - box.top) / box.height) * 2 - 1;
      slide.dataset.tilting = "on";
      slide.style.setProperty("--tilt-x", String(Math.max(-1, Math.min(1, x))));
      slide.style.setProperty("--tilt-y", String(Math.max(-1, Math.min(1, y))));
    });
  }
  function onTiltEnd(event: PointerEvent<HTMLElement>) {
    cancelAnimationFrame(tiltFrame.current);
    delete event.currentTarget.dataset.tilting;
    event.currentTarget.style.removeProperty("--tilt-x");
    event.currentTarget.style.removeProperty("--tilt-y");
  }
  // A click on a side card brings it into focus; with a modifier held it is
  // an ordinary link again (new tab and so on).
  function onSideCardClick(
    event: MouseEvent<HTMLElement>,
    index: number,
    side: "left" | "right",
  ) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    goTo(index, side === "left" ? -1 : 1);
  }

  return (
    <section
      ref={region}
      className="carousel"
      aria-roledescription="carousel"
      aria-label="Projects"
      onKeyDown={onKeyDown}
      onFocus={() => setFocusWithin(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocusWithin(false);
        }
      }}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHovering(true);
      }}
      onPointerLeave={() => setHovering(false)}
    >
      <div
        className="carousel-track"
        aria-live={autoplay && !paused ? "off" : "polite"}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipeStart.current = null;
        }}
        onClickCapture={(event) => {
          if (!justSwiped.current) return;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {projects.map((project, index) => {
          const offset = slideOffset(index, current, count);
          const state = slideState(offset);
          const side = offset < 0 ? "left" : "right";
          return (
            <div
              key={project.slug}
              className="carousel-slide"
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${count}`}
              aria-hidden={state === "active" ? undefined : true}
              data-state={state}
              data-side={state === "active" ? undefined : side}
              // The focused card tilts instead of bursting; its neighbours are
              // clipped by the track, so the burst never widens the page.
              data-ascii={state === "active" ? "off" : undefined}
              data-ascii-contained=""
              inert={state === "hidden"}
              style={{ "--offset": positions[index] } as CSSProperties}
              onPointerMove={state === "active" ? onTiltMove : undefined}
              onPointerLeave={onTiltEnd}
            >
              <ButtonAscii />
              {/* One element for every state, so keyboard focus stays on the
                  card when it changes places and its blur and tilt can ease.
                  Side cards are for the pointer only (no tab stop, not
                  announced); keyboard and screen reader users move with the
                  dots, the arrow keys and the focused card's link. */}
              <Link
                className="carousel-card"
                href={`/projects/${project.slug}`}
                prefetch={state === "active" ? undefined : false}
                tabIndex={state === "active" ? undefined : -1}
                onClick={
                  state === "active"
                    ? undefined
                    : (event) => onSideCardClick(event, index, side)
                }
              >
                <CardContent project={project} index={index} sample={sample} />
              </Link>
            </div>
          );
        })}
      </div>
      {count > 1 && (
        <div
          className="carousel-dots"
          role="group"
          aria-label="Choose a project"
        >
          {projects.map((project, index) => (
            <button
              key={project.slug}
              type="button"
              className="carousel-dot"
              aria-label={`Show ${project.title}`}
              aria-current={index === current ? "true" : undefined}
              onClick={() => goTo(index)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
