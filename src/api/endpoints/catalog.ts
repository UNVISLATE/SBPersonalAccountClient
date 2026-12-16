import { api } from "@/api/client"
import { resolveAssetUrl } from "@/config/env"
import type { CatalogCategory, CatalogService, PageResponse } from "@/api/types"

export interface GetServicesParams {
  catalog_id?: number
  include_children?: boolean
  limit?: number
  offset?: number
  q?: string
  sort?: string
}

function normalizeServiceMedia(service: CatalogService): CatalogService {
  const pricingConfig = service.manifest
    ? { ...(service.pricing_config || {}), manifest: service.manifest }
    : service.pricing_config
  return {
    ...service,
    pricing_config: pricingConfig,
    image_url: resolveAssetUrl(service.image_url) ?? service.image_url,
    attachments: service.attachments?.map((att) => ({
      ...att,
      url: resolveAssetUrl(att.url) || att.url,
    })),
  }
}

export const getCategories = () => api.get<CatalogCategory[]>("/catalog/catalogs")

export const getServices = async (params?: GetServicesParams): Promise<PageResponse<CatalogService>> => {
  const res = await api.get<PageResponse<CatalogService>>(
    "/catalog/services",
    params ? { ...params } : undefined
  )
  return {
    ...res,
    items: (res.items || []).map(normalizeServiceMedia),
  }
}

export const getService = async (id: number): Promise<CatalogService> => {
  const res = await api.get<CatalogService>(`/catalog/services/${id}`)
  return normalizeServiceMedia(res)
}

export const getServiceBySlug = async (slug: string): Promise<CatalogService> => {
  const res = await api.get<CatalogService>(
    `/catalog/services/by-slug/${encodeURIComponent(slug)}`
  )
  return normalizeServiceMedia(res)
}
