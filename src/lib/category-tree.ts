import type { CatalogCategory } from "@/api/types";

export interface CategoryNode {
  category: CatalogCategory;
  children: CategoryNode[];
}

function sortCategories(categories: CatalogCategory[]): CatalogCategory[] {
  return [...categories].sort((a, b) => a.sort - b.sort || a.id - b.id);
}

export function buildCategoryTree(categories: CatalogCategory[]): CategoryNode[] {
  const byParent = new Map<number | null, CatalogCategory[]>();
  for (const cat of categories) {
    const key = cat.parent_id ?? null;
    const list = byParent.get(key);
    if (list) list.push(cat);
    else byParent.set(key, [cat]);
  }

  const visited = new Set<number>();
  const build = (parentId: number | null): CategoryNode[] =>
    sortCategories(byParent.get(parentId) ?? [])
      .filter((cat) => !visited.has(cat.id))
      .map((cat) => {
        visited.add(cat.id);
        return { category: cat, children: build(cat.id) };
      });

  const roots = build(null);
  for (const cat of sortCategories(categories)) {
    if (visited.has(cat.id)) continue;
    visited.add(cat.id);
    roots.push({ category: cat, children: build(cat.id) });
  }
  return roots;
}

export function filterCategoryTree(nodes: CategoryNode[], query: string): CategoryNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return nodes;

  const matches = (cat: CatalogCategory) =>
    cat.name.toLowerCase().includes(q) || cat.slug.toLowerCase().includes(q);

  const walk = (node: CategoryNode): CategoryNode | null => {
    if (matches(node.category)) return node;
    const children = node.children
      .map(walk)
      .filter((child): child is CategoryNode => child !== null);
    if (children.length === 0) return null;
    return { category: node.category, children };
  };

  return nodes.map(walk).filter((node): node is CategoryNode => node !== null);
}

export function collectCategoryTreeIds(nodes: CategoryNode[]): Set<number> {
  const ids = new Set<number>();
  const walk = (items: CategoryNode[]) => {
    for (const node of items) {
      ids.add(node.category.id);
      walk(node.children);
    }
  };
  walk(nodes);
  return ids;
}
