import type { CatalogCategory } from "@/api/types";

export function catalogPathUrl(slug?: string | null): string {
  if (!slug) return "/catalog";
  return `/catalog/${encodeURIComponent(slug)}`;
}

export interface ServicePathSource {
  slug?: string | null;
  catalog_id?: number | null;
}

export function servicePathUrl(
  service: ServicePathSource,
  categories: CatalogCategory[]
): string {
  const slug = service.slug?.trim();
  if (!slug) return "/catalog";
  if (service.catalog_id != null) {
    const catalog = categories.find((cat) => cat.id === service.catalog_id);
    if (catalog?.slug) {
      return `/catalog/${encodeURIComponent(catalog.slug)}/${encodeURIComponent(slug)}`;
    }
  }
  return catalogPathUrl(slug);
}

export function parseCatalogSplat(splat: string | undefined): string[] {
  if (!splat) return [];
  return splat
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });
}

export function findCategoryBySlug(
  categories: CatalogCategory[],
  slug: string
): CatalogCategory | null {
  return categories.find((cat) => cat.slug === slug) ?? null;
}

export function getCategoryAncestorIds(
  categories: CatalogCategory[],
  categoryId: number | null | undefined
): number[] {
  if (categoryId == null) return [];
  const byId = new Map<number, CatalogCategory>();
  for (const cat of categories) byId.set(cat.id, cat);
  const ids: number[] = [];
  const seen = new Set<number>();
  let current = byId.get(categoryId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    ids.push(current.id);
    current = current.parent_id != null ? byId.get(current.parent_id) : undefined;
  }
  return ids.reverse();
}

export function catalogChildren(
  categories: CatalogCategory[],
  parentId: number | null
): CatalogCategory[] {
  return categories.filter((cat) => cat.parent_id === parentId);
}
