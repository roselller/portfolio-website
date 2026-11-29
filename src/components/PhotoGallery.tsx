"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { keyMove, stepIndex, swipeStep } from "@/lib/carousel";
import type { PostImage } from "@/lib/photo-posts";

/**
 * Masonry gallery for a photography post with a click-to-enlarge lightbox.
 * Uses the native `<dialog>` top layer for focus trapping, Escape handling,
 * and backdrop isolation above the fixed header.
 */
export function PhotoGallery({
  images,
  title,
}: {
  images: PostImage[];
  title: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const triggerRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastViewedRef = useRef<number | null>(null);
  const swipeStartRef = useRef<{ id: number; x: number; y: number } | null>(
    null,
  );
  const justSwipedRef = useRef(false);

  const count = images.length;
  const current =
    activeIndex !== null && activeIndex < count ? images[activeIndex] : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activeIndex !== null) {
      lastViewedRef.current = activeIndex;
      if (!dialog.open) {
        dialog.showModal();
        closeButtonRef.current?.focus({ preventScroll: true });
      }
    } else if (dialog.open) {
      dialog.close();
      const returnIndex = lastViewedRef.current;
      if (returnIndex !== null) {
        triggerRefs.current[returnIndex]?.focus({ preventScroll: true });
      }
    }
  }, [activeIndex]);

  // Preload immediate neighbours so stepping through enlarged photos is instant.
  useEffect(() => {
    if (activeIndex === null || count <= 1) return;
    const neighbours = [
      images[stepIndex(activeIndex, 1, count)],
      images[stepIndex(activeIndex, -1, count)],
    ];
    for (const image of neighbours) {
      if (!image) continue;
      const preloader = new window.Image();
      preloader.src = image.src;
    }
  }, [activeIndex, count, images]);

  function open(index: number) {
    setActiveIndex(index);
  }

  function close() {
    setActiveIndex(null);
  }

  function step(delta: number) {
    setActiveIndex((prev) =>
      prev === null ? null : stepIndex(prev, delta, count),
    );
  }

  function onDialogKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (activeIndex === null) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (
      count <= 1 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }
    const move = keyMove(event.key);
    if (!move) return;
    event.preventDefault();
    if ("step" in move) {
      step(move.step);
    } else {
      setActiveIndex(move.to === "first" ? 0 : count - 1);
    }
  }

  function onBackdropClick(event: MouseEvent<HTMLElement>) {
    if (justSwipedRef.current) {
      justSwipedRef.current = false;
      return;
    }
    if (event.target === event.currentTarget) {
      close();
    }
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (count <= 1 || event.button > 0) return;
    justSwipedRef.current = false;
    swipeStartRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || start.id !== event.pointerId || count <= 1) return;
    const delta = swipeStep(event.clientX - start.x, event.clientY - start.y);
    if (delta !== 0) {
      justSwipedRef.current = true;
      step(delta);
    }
  }

  return (
    <>
      <ol className="photo-post-gallery">
        {images.map((image, index) => (
          <li key={image.src}>
            <button
              ref={(element) => {
                triggerRefs.current[index] = element;
              }}
              type="button"
              className="photo-post-trigger"
              aria-label={`Enlarge photo ${index + 1} of ${count}: ${image.alt}`}
              onClick={() => open(index)}
            >
              {/* Plain images: the files are already sized and compressed by
                  scripts/add-photos.mjs. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.src}
                // Half-size files fill the columns on ordinary screens.
                srcSet={`${image.small} ${image.width / 2}w, ${image.src} ${image.width}w`}
                sizes="(max-width: 699px) 50vw, (max-width: 1099px) 33vw, 25vw"
                alt={image.alt}
                width={image.width}
                height={image.height}
                loading={index === 0 ? "eager" : "lazy"}
                decoding="async"
              />
            </button>
          </li>
        ))}
      </ol>

      <dialog
        ref={dialogRef}
        className="photo-lightbox"
        aria-label={`${title} photo viewer`}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onKeyDown={onDialogKeyDown}
        onClick={onBackdropClick}
      >
        {current && activeIndex !== null && (
          <div className="photo-lightbox-shell" onClick={onBackdropClick}>
            <div className="photo-lightbox-bar">
              <span className="photo-lightbox-pill" aria-live="polite">
                {String(activeIndex + 1).padStart(2, "0")} /{" "}
                {String(count).padStart(2, "0")}
              </span>
              <button
                ref={closeButtonRef}
                type="button"
                className="photo-lightbox-btn"
                aria-label="Close enlarged photo"
                onClick={close}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <div
              className="photo-lightbox-stage"
              onClick={onBackdropClick}
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
              onPointerCancel={() => {
                swipeStartRef.current = null;
              }}
            >
              {count > 1 && (
                <button
                  type="button"
                  className="photo-lightbox-btn photo-lightbox-prev"
                  aria-label="Previous photo"
                  onClick={() => step(-1)}
                >
                  <ChevronLeft size={22} aria-hidden="true" />
                </button>
              )}

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={current.src}
                className="photo-lightbox-image"
                src={current.src}
                alt={current.alt}
                width={current.width}
                height={current.height}
                decoding="async"
                draggable={false}
              />

              {count > 1 && (
                <button
                  type="button"
                  className="photo-lightbox-btn photo-lightbox-next"
                  aria-label="Next photo"
                  onClick={() => step(1)}
                >
                  <ChevronRight size={22} aria-hidden="true" />
                </button>
              )}
            </div>

            {count > 1 && (
              <div className="photo-lightbox-mobile-nav">
                <button
                  type="button"
                  className="photo-lightbox-btn"
                  aria-label="Previous photo"
                  onClick={() => step(-1)}
                >
                  <ChevronLeft size={22} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="photo-lightbox-btn"
                  aria-label="Next photo"
                  onClick={() => step(1)}
                >
                  <ChevronRight size={22} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
