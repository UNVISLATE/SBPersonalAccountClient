import React from "react"
import { Navigate, useLocation } from "react-router-dom"

import { useAuth } from "@/hooks/use-auth"
import { useBranding } from "@/hooks/use-branding"

/**
 * Redirects unauthenticated visitors to login when the catalog is configured
 * as authenticated-only. The backend still enforces the same rule.
 */
export const CatalogRouteGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth()
  const { branding, isLoading: brandingLoading } = useBranding()
  const location = useLocation()

  if (isLoading || brandingLoading) {
    return null
  }

  if (branding.catalog_access_mode === "authenticated" && !isAuthenticated) {
    const from = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?from=${from}`} replace />
  }

  return <>{children}</>
}
