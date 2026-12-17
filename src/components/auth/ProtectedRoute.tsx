import * as React from "react"
import { Navigate, useLocation } from "react-router-dom"
import { useAuth } from "@/context"
import { GlobalLoader } from "@/components/ui/global-loader"

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, profile, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <GlobalLoader
        variant="fullscreen"
        label="Verifying authentication session..."
        sublabel={
          undefined
        }
      />
    )
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (!profile || (profile.role !== "super_admin" && profile.role !== "admin")) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return <>{children}</>
}
