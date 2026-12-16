import React, { useEffect, useState } from "react";
import type { ServiceAttachment } from "@/api/types";
import { Play } from "lucide-react";
import clsx from "clsx";
import styles from "./ProductGallery.module.scss";

export interface ProductGalleryProps {
  items: ServiceAttachment[];
  activeIndex: number;
  onIndexChange: (index: number) => void;
  onOpen: (index: number) => void;
}

const AUTOPLAY_MS = 5000;
const MAX_VISIBLE_THUMBS = 4;

export const ProductGallery: React.FC<ProductGalleryProps> = ({
  items,
  activeIndex,
  onIndexChange,
  onOpen,
}) => {
  const [paused, setPaused] = useState(false);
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

  const pageStart =
    count > MAX_VISIBLE_THUMBS
      ? Math.floor(active / MAX_VISIBLE_THUMBS) * MAX_VISIBLE_THUMBS
      : 0;
  const visibleThumbs = items.slice(pageStart, pageStart + MAX_VISIBLE_THUMBS);

  return (
    <section
      className={styles.gallery}
      aria-label="Галерея товара"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className={styles.thumbnailsSlider}>
        {visibleThumbs.map((item, localIdx) => {
          const actualIdx = pageStart + localIdx;
          const isActive = actualIdx === active;
          const isVideo = item.kind === "video";
          return (
            <button
              key={item.id}
              type="button"
              className={clsx(styles.thumbBtn, isActive && styles.thumbBtnActive)}
              aria-label={
                isVideo
                  ? `Открыть видео ${actualIdx + 1}`
                  : `Открыть изображение ${actualIdx + 1}`
              }
              onClick={() => {
                onIndexChange(actualIdx);
                onOpen(actualIdx);
              }}
            >
              {isVideo ? (
                <div className={styles.videoThumbWrap}>
                  <video
                    src={item.url}
                    className={styles.thumbVideo}
                    preload="metadata"
                    muted
                  />
                  <div className={styles.videoThumbBadge}>
                    <Play size={17} fill="currentColor" />
                  </div>
                </div>
              ) : (
                <img
                  src={item.url}
                  alt={item.name || `Скриншот ${actualIdx + 1}`}
                  className={styles.thumbImg}
                  loading="lazy"
                />
              )}
            </button>
          );
        })}
      </div>

      <div
        className={styles.progressRow}
        role="tablist"
        aria-label="Слайды галереи"
      >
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
    </section>
  );
};
