import React, { useState } from "react";
import type { ServiceAttachment } from "@/api/types";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import styles from "./ProductGallery.module.scss";

export interface ProductGalleryProps {
  items: ServiceAttachment[];
  onOpen: (index: number) => void;
}

const MAX_VISIBLE_THUMBS = 4;

export const ProductGallery: React.FC<ProductGalleryProps> = ({
  items,
  onOpen,
}) => {
  const [sliderOffset, setSliderOffset] = useState(0);

  if (items.length === 0) return null;

  const canSlideLeft = sliderOffset > 0;
  const canSlideRight = sliderOffset + MAX_VISIBLE_THUMBS < items.length;
  const visibleThumbs = items.slice(
    sliderOffset,
    sliderOffset + MAX_VISIBLE_THUMBS
  );

  return (
    <section className={styles.gallery} aria-label="Галерея товара">
      <div className={styles.sliderControlsWrap}>
        {items.length > MAX_VISIBLE_THUMBS && (
          <button
            type="button"
            disabled={!canSlideLeft}
            className={styles.sliderNavBtn}
            onClick={() => setSliderOffset((p) => Math.max(0, p - 1))}
            aria-label="Назад"
          >
            <ChevronLeft size={18} />
          </button>
        )}

        <div className={styles.thumbnailsSlider}>
          {visibleThumbs.map((item, localIdx) => {
            const actualIdx = sliderOffset + localIdx;
            const isVideo = item.kind === "video";
            return (
              <button
                key={item.id}
                type="button"
                className={styles.thumbBtn}
                aria-label={
                  isVideo
                    ? `Открыть видео ${actualIdx + 1}`
                    : `Открыть изображение ${actualIdx + 1}`
                }
                onClick={() => onOpen(actualIdx)}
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

        {items.length > MAX_VISIBLE_THUMBS && (
          <button
            type="button"
            disabled={!canSlideRight}
            className={styles.sliderNavBtn}
            onClick={() =>
              setSliderOffset((p) =>
                Math.min(items.length - MAX_VISIBLE_THUMBS, p + 1)
              )
            }
            aria-label="Вперед"
          >
            <ChevronRight size={18} />
          </button>
        )}
      </div>
    </section>
  );
};
