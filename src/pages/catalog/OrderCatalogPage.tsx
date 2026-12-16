import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { getServices } from "@/api/endpoints/catalog";
import type { CatalogCategory, CatalogService } from "@/api/types";
import { useBranding } from "@/hooks/use-branding";
import { useInfiniteSentinel } from "@/hooks/use-infinite-sentinel";
import { Reveal, Skeleton } from "@/components/motion";
import { Breadcrumbs, type BreadcrumbItem } from "@/components/ui/Breadcrumbs/Breadcrumbs";
import { CatalogHero } from "@/components/catalog/CatalogHero";
import { CategoryBar } from "@/components/catalog/CategoryBar";
import { ServiceCard } from "@/components/catalog/ServiceCard";
import {
  catalogPathUrl,
  getCategoryAncestorIds,
  servicePathUrl,
} from "@/lib/catalog-paths";
import {
  ArrowUpDown,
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
  categories: CatalogCategory[];
  catalog: CatalogCategory | null;
}

export const OrderCatalogPage: React.FC<OrderCatalogPageProps> = ({
  categories,
  catalog,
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

  const activeChainIds = useMemo(
    () => getCategoryAncestorIds(categories, catalog?.id),
    [categories, catalog?.id]
  );
  const selectedCatalogId = catalog?.id ?? null;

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

  const breadcrumbs = useMemo<BreadcrumbItem[]>(() => {
    const items: BreadcrumbItem[] = [{ label: "Главная", to: "/" }];
    if (catalog) {
      items.push({ label: "Каталог", to: "/catalog" });
      items.push({ label: catalog.name });
    } else {
      items.push({ label: "Каталог" });
    }
    return items;
  }, [catalog]);

  const handleSelectCategory = (category: CatalogCategory | null) => {
    navigate(category ? catalogPathUrl(category.slug) : "/catalog");
  };

  const isLoading = isLoadingServices;
  const defaultCurrency = branding.currency || "RUB";
  const heroTotalCount = totalAvailable;

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <Breadcrumbs items={breadcrumbs} />

        <Reveal variant="fade-up" eager>
          <CatalogHero
            catalog={catalog}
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
                {catalog ? catalog.name : "Все товары"}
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
