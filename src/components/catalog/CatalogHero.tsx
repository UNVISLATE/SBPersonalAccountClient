import React from "react";
import { MaskText } from "@/components/motion";
import { Input } from "@/components/ui/Input/Input";
import type { CatalogCategory } from "@/api/types";
import { Search, X } from "lucide-react";
import styles from "./CatalogHero.module.scss";

export interface CatalogHeroProps {
  catalog: CatalogCategory | null;
  bannerUrl?: string | null;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  totalCount: number;
}

export const CatalogHero: React.FC<CatalogHeroProps> = ({
  catalog,
  bannerUrl,
  searchQuery,
  onSearchChange,
  totalCount,
}) => {
  const title = catalog ? catalog.name : "Каталог";
  const description = catalog?.description?.trim();

  return (
    <section
      className={styles.hero}
      style={
        bannerUrl
          ? {
              backgroundImage: `linear-gradient(100deg, rgba(10, 10, 11, 0.94) 18%, rgba(10, 10, 11, 0.72) 65%, rgba(10, 10, 11, 0.48) 100%), url(${bannerUrl})`,
            }
          : undefined
      }
    >
      {!bannerUrl && <div className={styles.gridOverlay} aria-hidden="true" />}
      <div className={styles.ambientGlow} aria-hidden="true" />

      <div className={styles.content}>
        <span className={styles.counter}>
          {totalCount} {totalCount === 1 ? "позиция" : totalCount < 5 ? "позиции" : "позиций"}
        </span>

        <h1 className={styles.title}>
          <MaskText direction="up" duration={600}>
            {title}
          </MaskText>
        </h1>

        {description && <p className={styles.subtitle}>{description}</p>}
      </div>

      <div className={styles.searchBox}>
        <Input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Найти товар или услугу..."
          leftIcon={<Search size={17} />}
          rightSlot={
            searchQuery ? (
              <button
                type="button"
                className={styles.clearBtn}
                onClick={() => onSearchChange("")}
                aria-label="Очистить поиск"
              >
                <X size={15} />
              </button>
            ) : undefined
          }
        />
      </div>
    </section>
  );
};
