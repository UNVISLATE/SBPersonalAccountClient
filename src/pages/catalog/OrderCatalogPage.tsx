import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { getCategories, getServices } from "@/api/endpoints/catalog";
import type { CatalogCategory, CatalogService } from "@/api/types";
import { useBranding } from "@/hooks/use-branding";
import { useInfiniteSentinel } from "@/hooks/use-infinite-sentinel";
import { Reveal, Skeleton } from "@/components/motion";
import { CatalogHero } from "@/components/catalog/CatalogHero";
import { CategoryBar } from "@/components/catalog/CategoryBar";
import { ServiceCard } from "@/components/catalog/ServiceCard";
import {
  catalogPathUrl,
  getCategorySlugPath,
  resolveCatalogChain,
  servicePathUrl,
} from "@/lib/catalog-paths";
import {
  ArrowUpDown,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Flame,
  Loader2,
  PackageX,
  Star,
} from "lucide-react";
import clsx from "clsx";
import styles from "./OrderCatalogPage.module.scss";

type SortOption = "recommended" | "newest" | "popularity" | "price_asc" | "price_desc";

const CATALOG_BATCH_SIZE = 10;
const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export interface OrderCatalogPageProps {
  categoryPath?: string[];
}

export const OrderCatalogPage: React.FC<OrderCatalogPageProps> = ({
  categoryPath = [],
}) => {
  const navigate = useNavigate();
  const { branding } = useBranding();
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("recommended");

  const serverSort = useMemo(() => {
    if (sortBy === "popularity") return "popular";
    if (sortBy === "price_asc" || sortBy === "price_desc" || sortBy === "newest") return sortBy;
    return undefined;
  }, [sortBy]);

  const { data: categories = [], isLoading: isLoadingCats } = useQuery({
    queryKey: ["catalog-categories"],
    queryFn: async () => {
      try {
        return await getCategories();
      } catch {
        return [];
      }
    },
    staleTime: 60_000,
  });

  const categoryChain = useMemo(
    () => resolveCatalogChain(categories, categoryPath),
    [categories, categoryPath]
  );
  const activeCategory = useMemo(() => {
    if (!categoryChain || categoryChain.length === 0) return null;
    return categoryChain[categoryChain.length - 1];
  }, [categoryChain]);
  const activeChainIds = useMemo(
    () => (categoryChain ?? []).map((cat) => cat.id),
    [categoryChain]
  );
  const selectedCatalogId = activeCategory?.id ?? null;

  const {
    data: servicesPages,
    isLoading: isLoadingServices,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: [
      "catalog-services",
      "infinite",
      selectedCatalogId ?? "all",
      searchQuery.trim(),
      serverSort ?? "default",
    ],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      try {
        return await getServices({
          catalog_id: selectedCatalogId ?? undefined,
          include_children:
            selectedCatalogId !== null ? true : undefined,
          q: searchQuery.trim() || undefined,
          sort: serverSort,
          limit: CATALOG_BATCH_SIZE,
          offset: pageParam,
        });
      } catch {
        return {
          items: [],
          total: 0,
          limit: CATALOG_BATCH_SIZE,
          offset: pageParam,
          has_more: false,
        };
      }
    },
    getNextPageParam: (lastPage) =>
      lastPage.has_more ? lastPage.offset + lastPage.items.length : undefined,
    staleTime: 30_000,
  });

  const sentinelRef = useInfiniteSentinel({
    enabled: Boolean(hasNextPage),
    hasNextPage,
    isFetchingNextPage,
    onLoadMore: () => {
      void fetchNextPage();
    },
  });

  const services = useMemo(() => {
    const map = new Map<number, CatalogService>();
    for (const page of servicesPages?.pages ?? []) {
      for (const item of page.items || []) {
        map.set(item.id, item);
      }
    }
    return Array.from(map.values());
  }, [servicesPages]);

  const totalAvailable = servicesPages?.pages?.[0]?.total ?? services.length;

  const categoryMap = useMemo(() => {
    const map = new Map<number, CatalogCategory>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const handleSelectCategory = (category: CatalogCategory | null) => {
    if (!category) {
      navigate("/catalog");
      return;
    }
    const slugs = getCategorySlugPath(categories, category.id);
    navigate(catalogPathUrl(slugs));
  };

  const isLoading = isLoadingCats || isLoadingServices;
  const defaultCurrency = branding.currency || "RUB";
  const heroTotalCount = totalAvailable;

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        {categoryChain && categoryChain.length > 0 && (
          <nav className={styles.breadcrumbs} aria-label="Хлебные крошки">
            <Link to="/catalog" className={styles.breadLink}>
              Каталог
            </Link>
            {categoryChain.map((cat, idx) => {
              const isLast = idx === categoryChain.length - 1;
              const url = catalogPathUrl(
                categoryChain.slice(0, idx + 1).map((c) => c.slug)
              );
              return (
                <React.Fragment key={cat.id}>
                  <ChevronRight size={13} className={styles.breadDivider} />
                  {isLast ? (
                    <span className={styles.breadCurrent}>{cat.name}</span>
                  ) : (
                    <Link to={url} className={styles.breadLink}>
                      {cat.name}
                    </Link>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        )}

        <Reveal variant="fade-up" eager>
          <CatalogHero
            activeCategory={activeCategory}
            bannerUrl={branding.catalog_banner_url}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            totalCount={heroTotalCount}
          />
        </Reveal>

        <div className={styles.contentLayout}>
          <aside className={styles.sidebar} aria-label="Категории каталога">
            <CategoryBar
              categories={categories}
              activeChainIds={activeChainIds}
              totalServicesCount={totalAvailable}
              onSelectCategory={handleSelectCategory}
            />
          </aside>

          <div className={styles.mainContent}>
            <div className={styles.toolbar}>
              <span className={styles.resultsMeta}>
                {activeCategory ? activeCategory.name : "Все товары"}
                <span className={styles.resultsCount}> · {heroTotalCount}</span>
              </span>

              <div className={styles.sortRow}>
                <button
                  type="button"
                  className={clsx(styles.sortBtn, sortBy === "recommended" && styles.sortActive)}
                  onClick={() => setSortBy("recommended")}
                >
                  <Star size={13} />
                  <span>Рекомендуемые</span>
                </button>
                <button
                  type="button"
                  className={clsx(styles.sortBtn, sortBy === "newest" && styles.sortActive)}
                  onClick={() => setSortBy("newest")}
                >
                  <Clock size={13} />
                  <span>Новинки</span>
                </button>
                <button
                  type="button"
                  className={clsx(styles.sortBtn, sortBy === "popularity" && styles.sortActive)}
                  onClick={() => setSortBy("popularity")}
                >
                  <Flame size={13} />
                  <span>Популярные</span>
                </button>
                <button
                  type="button"
                  className={clsx(
                    styles.sortBtn,
                    (sortBy === "price_asc" || sortBy === "price_desc") && styles.sortActive
                  )}
                  onClick={() => setSortBy(sortBy === "price_asc" ? "price_desc" : "price_asc")}
                >
                  <CircleDollarSign size={13} />
                  <span>{sortBy === "price_desc" ? "Дороже" : "Дешевле"}</span>
                  <ArrowUpDown size={12} />
                </button>
              </div>
            </div>

            {isLoading ? (
              <div className={styles.productsGrid}>
                {Array.from({ length: 6 }).map((_, idx) => (
                  <Skeleton key={idx} height={330} rounded="xl" />
                ))}
              </div>
            ) : services.length === 0 ? (
              <Reveal variant="fade-up" eager className={styles.emptyState}>
                <div className={styles.emptyIconWrap}>
                  <PackageX size={28} />
                </div>
                <h3 className={styles.emptyTitle}>Товары не найдены</h3>
                <p className={styles.emptySubtitle}>
                  {searchQuery
                    ? "Попробуйте изменить поисковый запрос или сбросить фильтры категорий"
                    : "В этой категории пока нет доступных предложений"}
                </p>
              </Reveal>
            ) : (
              <>
                <div className={styles.productsGrid}>
                  {services.map((svc) => (
                    <motion.div
                      key={svc.id}
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                    >
                      <ServiceCard
                        service={svc}
                        categoryName={svc.catalog_id ? categoryMap.get(svc.catalog_id)?.name : null}
                        to={servicePathUrl(svc, categories)}
                        defaultCurrency={defaultCurrency}
                      />
                    </motion.div>
                  ))}
                </div>

                {hasNextPage && (
                  <div ref={sentinelRef} className={styles.loadMoreSentinel}>
                    {isFetchingNextPage && (
                      <div className={styles.loadingBatchPill}>
                        <Loader2 size={15} className={styles.spinIcon} />
                        <span>Загрузка товаров...</span>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
