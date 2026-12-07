export type SubCoiExpiryState =
  | "expired"
  | "expiring_soon"
  | "current"
  | "pending"
  | "deficient"

export interface SubCoiExpiryResult {
  state: SubCoiExpiryState
  label: string
  daysRemaining: number | null
  badgeClass: string
}

/**
 * Parses YYYY-MM-DD (or ISO string) into a local-calendar midnight Date
 * to prevent UTC midnight timezone shifts on expiration comparisons.
 */
function parseLocalCalendarDate(dateStr?: string | null): Date | null {
  if (!dateStr) return null
  const datePart = String(dateStr).trim().slice(0, 10)
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart)
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    return new Date(year, month - 1, day)
  }
  const fallback = new Date(dateStr)
  if (Number.isNaN(fallback.getTime())) return null
  return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate())
}

export function getLocalDaysRemaining(policyExpDate?: string | null): number | null {
  const expDate = parseLocalCalendarDate(policyExpDate)
  if (!expDate) return null
  const now = new Date()
  const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((expDate.getTime() - todayLocal.getTime()) / 86_400_000)
}

export function getSubCoiExpiryStatus(
  policyExpDate?: string | null,
  complianceStatus?: string | null,
  documentUrl?: string | null
): SubCoiExpiryResult {
  const status = (complianceStatus || "").toLowerCase()
  const daysRemaining = getLocalDaysRemaining(policyExpDate)

  if (status === "deficient") {
    return {
      state: "deficient",
      label: "Deficient",
      daysRemaining,
      badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30",
    }
  }

  if (daysRemaining !== null && daysRemaining < 0) {
    return {
      state: "expired",
      label: "Expired",
      daysRemaining,
      badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30",
    }
  }

  if (daysRemaining !== null && daysRemaining <= 30 && status !== "pending_broker") {
    return {
      state: "expiring_soon",
      label: `Expiring (${daysRemaining}d)`,
      daysRemaining,
      badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
    }
  }

  if (status === "verified" || (daysRemaining !== null && daysRemaining > 30 && documentUrl)) {
    return {
      state: "current",
      label: "Verified",
      daysRemaining,
      badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
    }
  }

  if (daysRemaining !== null && daysRemaining <= 30) {
    return {
      state: "expiring_soon",
      label: `Expiring (${daysRemaining}d)`,
      daysRemaining,
      badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
    }
  }

  return {
    state: "pending",
    label: "Pending Broker",
    daysRemaining,
    badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
  }
}

export function getOnSiteJobNames(data?: Record<string, unknown> | null): string[] {
  if (!data) return []
  const raw = data.onSiteJobs
  const names: string[] = []

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (typeof entry === "string" && entry.trim()) {
        names.push(entry.trim())
      } else if (entry && typeof entry === "object") {
        const rec = entry as Record<string, unknown>
        if (rec.onSite === false || rec.active === false) continue
        const label = rec.jobSiteName || rec.job_site_name || rec.name || rec.projectName
        if (typeof label === "string" && label.trim()) {
          names.push(label.trim())
        }
      }
    }
  } else if (raw && typeof raw === "object") {
    for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
      if (val === true && key.trim()) {
        names.push(key.trim())
      } else if (val && typeof val === "object") {
        const rec = val as Record<string, unknown>
        if (rec.onSite === false || rec.active === false) continue
        const label = rec.jobSiteName || rec.job_site_name || rec.name || key
        if (typeof label === "string" && label.trim()) {
          names.push(label.trim())
        }
      }
    }
  }

  return Array.from(new Set(names))
}

export function hasCurrentCoiOnFile(info: {
  policyExpDate?: string | null
  complianceStatus?: string | null
  documentUrl?: string | null
}): boolean {
  const res = getSubCoiExpiryStatus(info.policyExpDate, info.complianceStatus, info.documentUrl)
  return res.state === "current" || res.state === "expiring_soon"
}
