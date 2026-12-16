import React from "react";
import type { CatalogCategory } from "@/api/types";
import { ChevronRight, LayoutGrid } from "lucide-react";
import clsx from "clsx";
import styles from "./CategoryBar.module.scss";

export interface CategoryBarProps {
  categories: CatalogCategory[];
  activeChainIds: number[];
  totalServicesCount: number;
  onSelectCategory: (category: CatalogCategory | null) => void;
}

export const CategoryBar: React.FC<CategoryBarProps> = ({
  categories,
  activeChainIds,
  totalServicesCount,
  onSelectCategory,
}) => {
  const rootCategories = categories.filter((cat) => !cat.parent_id);
  const activeLastId = activeChainIds[activeChainIds.length - 1] ?? null;
  const childrenOf = (parentId: number) =>
    categories.filter((cat) => cat.parent_id === parentId);

  const renderDesktopBranch = (parentId: number, depth: number): React.ReactNode =>
    childrenOf(parentId).map((child) => {
      const isActive = child.id === activeLastId;
      const inBranch = activeChainIds.includes(child.id);
      const kids = childrenOf(child.id);
      return (
        <div key={child.id} className={styles.subGroup}>
          <button
            type="button"
            className={clsx(styles.subItem, isActive && styles.subActive)}
            style={{ paddingLeft: 10 + Math.min(depth, 4) * 12 }}
            onClick={() => onSelectCategory(child)}
          >
            {child.name}
          </button>
          {inBranch && kids.length > 0 && renderDesktopBranch(child.id, depth + 1)}
        </div>
      );
    });

  const renderMobileBranch = (parentId: number): React.ReactNode =>
    childrenOf(parentId).map((child) => {
      const isActive = child.id === activeLastId;
      const inBranch = activeChainIds.includes(child.id);
      return (
        <React.Fragment key={child.id}>
          <button
            type="button"
            className={clsx(styles.subPill, isActive && styles.subActive)}
            onClick={() => onSelectCategory(child)}
          >
            {child.name}
          </button>
          {inBranch && renderMobileBranch(child.id)}
        </React.Fragment>
      );
    });

  const activeRoot = rootCategories.find((cat) => activeChainIds.includes(cat.id));
  const activeRootHasChildren = activeRoot ? childrenOf(activeRoot.id).length > 0 : false;

  return (
    <nav className={styles.sidebarNav} aria-label="Категории каталога">
      <div className={styles.sidebarHeader}>
        <span className={styles.sidebarTitle}>Категории</span>
      </div>

      <div className={styles.scrollRow} role="tablist" aria-label="Категории каталога">
        <button
          type="button"
          role="tab"
          aria-selected={activeChainIds.length === 0}
          className={clsx(
            styles.catItem,
            activeChainIds.length === 0 && styles.catActive
          )}
          onClick={() => onSelectCategory(null)}
        >
          <span className={styles.catLabel}>
            <LayoutGrid size={14} className={styles.catIcon} />
            <span>Все товары</span>
          </span>
          <span className={styles.pillCount}>{totalServicesCount}</span>
        </button>

        {rootCategories.map((cat) => {
          const isActive = activeLastId === cat.id;
          const inBranch = activeChainIds.includes(cat.id);
          const hasChildren = childrenOf(cat.id).length > 0;
          return (
            <div key={cat.id} className={styles.catGroup}>
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                className={clsx(
                  styles.catItem,
                  isActive && styles.catActive,
                  inBranch && !isActive && styles.catBranch
                )}
                onClick={() => onSelectCategory(cat)}
              >
                <span className={styles.catLabel}>{cat.name}</span>
                {inBranch && hasChildren && (
                  <ChevronRight size={14} className={styles.catChevron} />
                )}
              </button>

              {inBranch && hasChildren && (
                <div className={styles.subListDesktop}>
                  <button
                    type="button"
                    className={clsx(
                      styles.subItem,
                      isActive && styles.subActive
                    )}
                    onClick={() => onSelectCategory(cat)}
                  >
                    Все в разделе
                  </button>
                  {renderDesktopBranch(cat.id, 1)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {activeRoot && activeRootHasChildren && (
        <div className={styles.subRowMobile}>
          <button
            type="button"
            className={clsx(
              styles.subPill,
              activeLastId === activeRoot.id && styles.subActive
            )}
            onClick={() => onSelectCategory(activeRoot)}
          >
            Все в разделе
          </button>
          {renderMobileBranch(activeRoot.id)}
        </div>
      )}
    </nav>
  );
};
