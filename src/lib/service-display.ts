import type { CatalogService, UserService } from "@/api/types";

export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";

export function getServiceStockStatus(service: CatalogService): StockStatus {
  const raw = service.stock_status;
  if (raw === "out_of_stock" || raw === "low_stock" || raw === "in_stock") {
    return raw;
  }
  return service.out_of_stock ? "out_of_stock" : "in_stock";
}

export function getTierStockStatus(service: CatalogService, tierCode: string): StockStatus {
  const byTier = service.stock_status_by_tier;
  if (byTier && typeof byTier === "object" && byTier[tierCode]) {
    return byTier[tierCode];
  }
  if (service.price_type === "tiered") {
    return getServiceStockStatus(service);
  }
  return "in_stock";
}

export function stockStatusLabel(status: StockStatus): string {
  if (status === "out_of_stock") return "Нет в наличии";
  if (status === "low_stock") return "Мало";
  return "В наличии";
}

export function extractSecretValue(
  svc: UserService,
  hasManifestView: boolean
): string | null {
  if (svc.secret_key) return svc.secret_key;
  if (svc.public_data) {
    if (svc.product_key && typeof svc.public_data[svc.product_key] === "string") {
      return svc.public_data[svc.product_key] as string;
    }
    if (typeof svc.public_data.key === "string") return svc.public_data.key;
    if (!hasManifestView && typeof svc.public_data.subscription_url === "string") {
      return svc.public_data.subscription_url;
    }
    if (typeof svc.public_data.access_code === "string") return svc.public_data.access_code;
    if (typeof svc.public_data.secret_key === "string") return svc.public_data.secret_key;
    if (typeof svc.public_data.token === "string") return svc.public_data.token;
  }
  if (svc.credentials?.config_url) return svc.credentials.config_url;
  if (svc.credentials?.details) return svc.credentials.details;
  return null;
}

export function extractInstruction(svc: UserService): string | null {
  if (svc.instruction_md) return svc.instruction_md;
  if (svc.public_data && typeof svc.public_data.instruction_md === "string") {
    return svc.public_data.instruction_md;
  }
  return null;
}

export function extractOrderChips(svc: UserService): string[] {
  const cfg = svc.order_config;
  if (!cfg || typeof cfg !== "object") return [];
  const chips: string[] = [];

  const tier = cfg.tier as Record<string, unknown> | undefined;
  if (tier && (tier.title || tier.code)) {
    chips.push(String(tier.title || tier.code));
  }

  const comps = cfg.components as Record<string, Record<string, unknown>> | undefined;
  if (comps && typeof comps === "object") {
    for (const [key, comp] of Object.entries(comps)) {
      if (comp && comp.value !== undefined) {
        const unit = comp.unit ? ` ${comp.unit}` : "";
        chips.push(`${key}: ${comp.label || comp.value}${unit}`);
      }
    }
  }

  const form = cfg.form as Record<string, unknown> | undefined;
  if (form && typeof form === "object") {
    for (const [k, v] of Object.entries(form)) {
      if (v !== undefined && v !== null && String(v).trim()) {
        chips.push(`${k}: ${String(v)}`);
      }
    }
  }

  return chips;
}
