import type { CatalogCategory } from "@/api/types";

export function getCategoryChain(
  categories: CatalogCategory[],
  categoryId: number | null | undefined
): CatalogCategory[] {
  if (!categoryId) return [];
  const byId = new Map<number, CatalogCategory>();
  for (const cat of categories) byId.set(cat.id, cat);
  const chain: CatalogCategory[] = [];
  const seen = new Set<number>();
  let current = byId.get(categoryId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.push(current);
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }
  return chain.reverse();
}

export function getCategorySlugPath(
  categories: CatalogCategory[],
  categoryId: number | null | undefined
): string[] {
  return getCategoryChain(categories, categoryId).map((cat) => cat.slug);
}

export function resolveCatalogChain(
  categories: CatalogCategory[],
  slugs: string[]
): CatalogCategory[] | null {
  let parentId: number | null = null;
  const chain: CatalogCategory[] = [];
  for (const slug of slugs) {
    const found = categories.find(
      (cat) => cat.parent_id === parentId && cat.slug === slug
    );
    if (!found) return null;
    chain.push(found);
    parentId = found.id;
  }
  return chain;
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

export function catalogPathUrl(slugs: string[]): string {
  if (slugs.length === 0) return "/catalog";
  return `/catalog/${slugs.map((slug) => encodeURIComponent(slug)).join("/")}`;
}

export interface ServicePathSource {
  id: number;
  slug?: string | null;
  catalog_id?: number | null;
}

export function servicePathUrl(
  service: ServicePathSource,
  categories: CatalogCategory[]
): string {
  const prefix = service.catalog_id
    ? getCategorySlugPath(categories, service.catalog_id)
    : [];
  const slug = service.slug?.trim() || String(service.id);
  return catalogPathUrl([...prefix, slug]);
}

export function catalogChildren(
  categories: CatalogCategory[],
  parentId: number | null
): CatalogCategory[] {
  return categories.filter((cat) => cat.parent_id === parentId);
}
