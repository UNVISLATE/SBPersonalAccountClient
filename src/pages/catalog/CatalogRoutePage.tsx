import React from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getCategories } from "@/api/endpoints/catalog";
import { Skeleton } from "@/components/motion";
import { parseCatalogSplat, resolveCatalogChain } from "@/lib/catalog-paths";
import { OrderCatalogPage } from "./OrderCatalogPage";
import { ProductDetailPage } from "./ProductDetailPage";

const CatalogRouteSkeleton: React.FC = () => (
  <div
    style={{
      maxWidth: 1360,
      margin: "0 auto",
      padding: "36px 24px",
      display: "flex",
      flexDirection: "column",
      gap: 16,
    }}
  >
    <Skeleton height={44} width={280} rounded="md" />
    <Skeleton height={220} rounded="xl" />
    <Skeleton height={140} rounded="xl" />
  </div>
);

export const CatalogRoutePage: React.FC = () => {
  const params = useParams();
  const segments = parseCatalogSplat(params["*"]);

  const { data: categories = [], isLoading } = useQuery({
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

  if (isLoading) return <CatalogRouteSkeleton />;

  if (segments.length === 0) {
    return <OrderCatalogPage categoryPath={[]} />;
  }

  const catalogChain = resolveCatalogChain(categories, segments);
  if (catalogChain && catalogChain.length === segments.length) {
    return <OrderCatalogPage categoryPath={segments} />;
  }

  const lastSegment = segments[segments.length - 1];
  const legacyId =
    segments.length === 1 && /^\d+$/.test(lastSegment)
      ? Number(lastSegment)
      : undefined;

  if (legacyId !== undefined) {
    return <ProductDetailPage legacyId={legacyId} />;
  }

  return <ProductDetailPage serviceSlug={lastSegment} />;
};
