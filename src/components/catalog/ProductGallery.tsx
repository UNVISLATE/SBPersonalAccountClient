import React, { useEffect, useRef, useState } from "react";
import type { ServiceAttachment } from "@/api/types";
import { Play } from "lucide-react";
import clsx from "clsx";
import styles from "./ProductGallery.module.scss";

export interface ProductGalleryProps {
  items: ServiceAttachment[];
  activeIndex: number;
  onIndexChange: (index: number) => void;
  onOpenLightbox: (index: number) => void;
  overlay?: React.ReactNode;
}

const AUTOPLAY_MS = 5000;

export const ProductGallery: React.FC<ProductGalleryProps> = ({
  items,
  activeIndex,
  onIndexChange,
  onOpenLightbox,
  overlay,
}) => {
  const [paused, setPaused] = useState(false);
  const pointerStartX = useRef<number | null>(null);
  const ignoreClickRef = useRef(false);
  const count = items.length;
  const active = count > 0 ? ((activeIndex % count) + count) % count : 0;

  useEffect(() => {
    if (count <= 1 || paused) return;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) return;
    const timer = window.setInterval(() => {
      onIndexChange((active + 1) % count);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [active, count, paused, onIndexChange]);

  if (count === 0) return null;

  const goPrev = () => onIndexChange((active - 1 + count) % count);
  const goNext = () => onIndexChange((active + 1) % count);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    pointerStartX.current = event.clientX;
    ignoreClickRef.current = false;
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartX.current;
    pointerStartX.current = null;
    if (start === null || count <= 1) return;
    const delta = event.clientX - start;
    if (Math.abs(delta) < 40) return;
    ignoreClickRef.current = true;
    if (delta < 0) goNext();
    else goPrev();
    window.setTimeout(() => {
      ignoreClickRef.current = false;
    }, 0);
  };

  const handlePointerCancel = () => {
    pointerStartX.current = null;
  };

  return (
    <section
      className={styles.gallery}
      aria-roledescription="carousel"
      aria-label="Галерея товара"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        className={styles.viewport}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerCancel}
      >
        <div
          className={styles.track}
          style={{ transform: `translate3d(-${active * 100}%, 0, 0)` }}
        >
          {items.map((item, idx) => {
            const isVideo = item.kind === "video";
            const poster =
              item.thumb?.url ||
              (isVideo ? `/api/media/${item.token}.thumb` : undefined);
            return (
              <button
                key={item.id}
                type="button"
                className={styles.slide}
                aria-label={
                  isVideo
                    ? `Открыть видео ${idx + 1}`
                    : `Открыть изображение ${idx + 1}`
                }
                aria-hidden={idx !== active}
                tabIndex={idx === active ? 0 : -1}
                onClick={() => {
                  if (ignoreClickRef.current) return;
                  onOpenLightbox(idx);
                }}
              >
                {isVideo ? (
                  <>
                    <video
                      src={item.url}
                      poster={poster}
                      className={styles.media}
                      preload="metadata"
                      muted
                      playsInline
                      draggable={false}
                    />
                    <span className={styles.videoOverlay} aria-hidden="true">
                      <span className={styles.playCircle}>
                        <Play size={22} fill="currentColor" />
                      </span>
                    </span>
                  </>
                ) : (
                  <img
                    src={item.url}
                    alt={item.name || `Изображение товара ${idx + 1}`}
                    className={styles.media}
                    loading={idx === 0 ? "eager" : "lazy"}
                    draggable={false}
                  />
                )}
              </button>
            );
          })}
        </div>

        {count > 1 && (
          <span className={styles.counter}>
            {active + 1} / {count}
          </span>
        )}

        {overlay && <div className={styles.overlaySlot}>{overlay}</div>}
      </div>

      {count > 1 && (
        <div className={styles.progressRow} role="tablist" aria-label="Слайды галереи">
          {items.map((item, idx) => {
            const isActive = idx === active;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Слайд ${idx + 1}`}
                className={clsx(
                  styles.progressSegment,
                  isActive && styles.progressSegmentActive
                )}
                onClick={() => onIndexChange(idx)}
              >
                <span
                  key={isActive ? `fill-${active}` : `idle-${idx}`}
                  className={clsx(
                    styles.progressFill,
                    isActive && styles.progressFillActive
                  )}
                  style={
                    isActive
                      ? {
                          animationDuration: `${AUTOPLAY_MS}ms`,
                          animationPlayState: paused ? "paused" : "running",
                        }
                      : undefined
                  }
                />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
