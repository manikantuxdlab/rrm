import * as React from "react"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { GlobalDataTable, DataTablePagination } from "@/components/ui/data-table-global"
import { GlobalLoader } from "@/components/ui/global-loader"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { useAuth } from "@/context"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import { coiService, type SubcontractorCoiRow } from "@/services/coiService"
import { fetchCompanies } from "@/services/companiesService"
import { jobsitesService } from "@/services/jobsitesService"
import { sendBrokerSubCoiEnteredNotification } from "@/services/brandedEmailService"
import { TOOLBOX_TRADES_LIST } from "@/data/safetyMockData"
import {
  getOnSiteJobNames,
  getSubCoiExpiryStatus,
  type SubCoiExpiryResult,
} from "@/lib/subcontractorCoiUtils"
import type { ClientCompany, JobSite } from "@/types"
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  Loader2,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  UploadCloud,
  X,
} from "lucide-react"

interface NormalizedSubCoiRecord {
  id: string
  companyName: string
  jobSiteId: string
  jobSiteName: string
  subcontractorName: string
  trade: string
  contactPerson: string
  email: string
  phone: string
  projectName: string
  workflowType: string
  complianceStatus: "pending_broker" | "verified" | "deficient"
  carrierName: string
  policyNumber: string
  policyExpDate: string
  deficiencies: string[]
  documentUrl: string | null
  onSiteJobs: string[]
  requiredCoverages: {
    generalLiability: boolean
    autoLiability: boolean
    workersComp: boolean
    umbrella: boolean
    pollution: boolean
  }
  originLabel: string
  expiry: SubCoiExpiryResult
  createdAt: string
}

interface EntryFormState {
  existingId?: string
  companyName: string
  jobSiteId: string
  subcontractorName: string
  trade: string
  contactPerson: string
  email: string
  phone: string
  carrierName: string
  policyNumber: string
  policyExpDate: string
  complianceStatus: "verified" | "deficient" | "pending_broker"
  deficienciesText: string
  documentUrl: string | null
  requiredCoverages: {
    generalLiability: boolean
    autoLiability: boolean
    workersComp: boolean
    umbrella: boolean
    pollution: boolean
  }
  notifyCustomer: boolean
}

const DEFAULT_COVERAGES = {
  generalLiability: true,
  autoLiability: true,
  workersComp: true,
  umbrella: false,
  pollution: false,
}

const createEmptyForm = (defaultCompany = ""): EntryFormState => ({
  existingId: undefined,
  companyName: defaultCompany,
  jobSiteId: "company_wide",
  subcontractorName: "",
  trade: TOOLBOX_TRADES_LIST[0] || "General Contractor",
  contactPerson: "",
  email: "",
  phone: "",
  carrierName: "",
  policyNumber: "",
  policyExpDate: "",
  complianceStatus: "verified",
  deficienciesText: "",
  documentUrl: null,
  requiredCoverages: { ...DEFAULT_COVERAGES },
  notifyCustomer: true,
})

function resolveOriginLabel(data: Record<string, unknown>, onSiteJobs: string[]): string {
  const wf = String(data.workflowType || "").toLowerCase()
  if (wf === "broker_entry" || data.enteredOnCustomerBehalf === true) return "Broker Entered"
  if (wf === "office_upload" || wf === "boss_upload" || data.enteredByRole === "boss") {
    return "Office Upload"
  }
  if (wf === "site_checkin" || wf === "on_site_checkin" || onSiteJobs.length > 0) {
    return "Site Check-In"
  }
  return "Field Request"
}

function parseCoverageFlag(val: unknown, fallback = false): boolean {
  if (typeof val === "boolean") return val
  if (typeof val === "string") {
    const v = val.trim().toLowerCase()
    return v === "yes" || v === "true" || v === "required"
  }
  return fallback
}

function normalizeAndDeduplicate(rawRows: SubcontractorCoiRow[]): NormalizedSubCoiRecord[] {
  const dedupMap = new Map<string, NormalizedSubCoiRecord>()

  for (const r of rawRows) {
    const d = r.data || {}
    const subName = String(d.subcontractorName || "").trim()
    if (!subName) continue

    const companyName = (r.companyName || String(d.customerCompany || "")).trim() || "General Contractor"
    const key = `${companyName.toLowerCase()}::${subName.toLowerCase()}`
    const onSiteJobs = getOnSiteJobNames(d)

    const existing = dedupMap.get(key)
    if (existing) {
      if (onSiteJobs.length > 0) {
        existing.onSiteJobs = Array.from(new Set([...existing.onSiteJobs, ...onSiteJobs]))
      }
      continue
    }

    const rawStatus = String(d.complianceStatus || "pending_broker").toLowerCase()
    const complianceStatus: "pending_broker" | "verified" | "deficient" =
      rawStatus === "verified"
        ? "verified"
        : rawStatus === "deficient"
          ? "deficient"
          : "pending_broker"

    const policyExpDate = d.policyExpDate ? String(d.policyExpDate) : ""
    const documentUrl = d.documentUrl ? String(d.documentUrl) : null
    const cov = (d.requiredCoverages as Record<string, unknown>) || {}

    dedupMap.set(key, {
      id: r.id,
      companyName,
      jobSiteId: r.jobSiteId || "",
      jobSiteName: String(d.projectName || r.jobSiteName || ""),
      subcontractorName: subName,
      trade: String(d.trade || "General Trade"),
      contactPerson: String(d.contactPerson || ""),
      email: String(d.email || ""),
      phone: String(d.phone || ""),
      projectName: String(d.projectName || r.jobSiteName || ""),
      workflowType: String(d.workflowType || "field_request"),
      complianceStatus,
      carrierName: String(d.carrierName || ""),
      policyNumber: String(d.policyNumber || ""),
      policyExpDate,
      deficiencies: Array.isArray(d.deficiencies) ? (d.deficiencies as string[]) : [],
      documentUrl,
      onSiteJobs,
      requiredCoverages: {
        generalLiability: parseCoverageFlag(cov.generalLiability, true),
        autoLiability: parseCoverageFlag(cov.autoLiability, true),
        workersComp: parseCoverageFlag(cov.workersComp, true),
        umbrella: parseCoverageFlag(cov.umbrella, false),
        pollution: parseCoverageFlag(cov.pollution, false),
      },
      originLabel: resolveOriginLabel(d, onSiteJobs),
      expiry: getSubCoiExpiryStatus(policyExpDate, complianceStatus, documentUrl),
      createdAt: r.createdAt,
    })
  }

  return Array.from(dedupMap.values())
}

export function COIComplianceLogView({ embedded = false }: { embedded?: boolean }) {
  const { user, profile } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const [rows, setRows] = React.useState<NormalizedSubCoiRecord[]>([])
  const [companies, setCompanies] = React.useState<ClientCompany[]>([])
  const [jobsites, setJobsites] = React.useState<JobSite[]>([])
  const [loading, setLoading] = React.useState(true)

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = React.useState("")
  const [companyFilter, setCompanyFilter] = React.useState("all")
  const [statusFilter, setStatusFilter] = React.useState("all")
  const [onSiteOnly, setOnSiteOnly] = React.useState(false)
  const [currentPage, setCurrentPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(10)

  // Entry / Update Sheet State
  const [isSheetOpen, setIsSheetOpen] = React.useState(() => searchParams.get("action") === "new")
  const [form, setForm] = React.useState<EntryFormState>(() => createEmptyForm())
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null)
  const [isSaving, setIsSaving] = React.useState(false)
  const fileInputRef = React.useRef<HTMLInputElement>(null)

  const refreshLog = React.useCallback(async () => {
    try {
      const [subRows, companyList, jobsiteList] = await Promise.all([
        coiService.fetchSubcontractorCoiSubmissions(),
        fetchCompanies().catch(() => [] as ClientCompany[]),
        jobsitesService.fetchAll().catch(() => [] as JobSite[]),
      ])
      setRows(normalizeAndDeduplicate(subRows))
      setCompanies(companyList)
      setJobsites(jobsiteList)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to load Subcontractor COIs")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    let mounted = true
    Promise.all([
      coiService.fetchSubcontractorCoiSubmissions(),
      fetchCompanies().catch(() => [] as ClientCompany[]),
      jobsitesService.fetchAll().catch(() => [] as JobSite[]),
    ])
      .then(([subRows, companyList, jobsiteList]) => {
        if (!mounted) return
        setRows(normalizeAndDeduplicate(subRows))
        setCompanies(companyList)
        setJobsites(jobsiteList)
      })
      .catch((err: unknown) => {
        if (mounted) {
          toast.error(err instanceof Error ? err.message : "Failed to load Subcontractor COIs")
        }
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })

    if (!isSupabaseConfigured) {
      return () => {
        mounted = false
      }
    }

    const channel = supabase
      .channel("subcontractor-coi-realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "submissions",
          filter: "module_type=eq.subcontractor_coi",
        },
        () => {
          void refreshLog()
        }
      )
      .subscribe()

    return () => {
      mounted = false
      supabase.removeChannel(channel)
    }
  }, [refreshLog])

  const companyNamesList = React.useMemo(() => {
    const names = new Set<string>()
    companies.forEach((c) => {
      if (c.name?.trim()) names.add(c.name.trim())
    })
    rows.forEach((r) => {
      if (r.companyName?.trim()) names.add(r.companyName.trim())
    })
    return Array.from(names).sort()
  }, [companies, rows])

  const filteredJobsites = React.useMemo(() => {
    if (!form.companyName) return jobsites
    const target = form.companyName.toLowerCase().trim()
    const matched = jobsites.filter(
      (j) => (j.companyName || "").toLowerCase().trim() === target
    )
    return matched.length > 0 ? matched : jobsites
  }, [jobsites, form.companyName])

  const openNewEntrySheet = () => {
    const defaultComp =
      companyFilter !== "all" ? companyFilter : companyNamesList[0] || ""
    setForm(createEmptyForm(defaultComp))
    setSelectedFile(null)
    setIsSheetOpen(true)
  }

  const openPrefilledSheet = (record: NormalizedSubCoiRecord) => {
    setForm({
      existingId: record.id,
      companyName: record.companyName,
      jobSiteId: record.jobSiteId || "company_wide",
      subcontractorName: record.subcontractorName,
      trade: record.trade || TOOLBOX_TRADES_LIST[0],
      contactPerson: record.contactPerson,
      email: record.email,
      phone: record.phone,
      carrierName: record.carrierName,
      policyNumber: record.policyNumber,
      policyExpDate: record.policyExpDate ? record.policyExpDate.slice(0, 10) : "",
      complianceStatus: record.complianceStatus,
      deficienciesText: record.deficiencies.join(", "),
      documentUrl: record.documentUrl,
      requiredCoverages: { ...record.requiredCoverages },
      notifyCustomer: true,
    })
    setSelectedFile(null)
    setIsSheetOpen(true)
  }

  const handleSheetOpenChange = (open: boolean) => {
    setIsSheetOpen(open)
    if (!open && searchParams.get("action") === "new") {
      const next = new URLSearchParams(searchParams)
      next.delete("action")
      setSearchParams(next, { replace: true })
    }
  }

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.companyName.trim()) {
      toast.warning("Please select a Customer Company.")
      return
    }
    if (!form.subcontractorName.trim()) {
      toast.warning("Please enter the Subcontractor Legal Name.")
      return
    }
    if (!form.policyExpDate.trim()) {
      toast.warning("Please enter the COI Expiration Date.")
      return
    }

    setIsSaving(true)
    try {
      let documentUrl = form.documentUrl
      if (selectedFile) {
        const uploadedUrl = await coiService.uploadSubcontractorCoiDoc(selectedFile)
        if (!uploadedUrl) {
          toast.error("Failed to upload COI document to Supabase Storage.")
          return
        }
        documentUrl = uploadedUrl
      }

      const selectedJob = jobsites.find((j) => j.id === form.jobSiteId)
      const customerRecord = companies.find(
        (c) => c.name.toLowerCase().trim() === form.companyName.toLowerCase().trim()
      )
      const customerEmail = customerRecord?.routingEmail || ""

      const deficiencies = form.deficienciesText
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean)

      const brokerName = profile?.full_name || "John Grace (Broker)"
      const brokerEmail = profile?.email || user?.email || ""

      const res = await coiService.upsertSubcontractorCoiOnBehalf({
        existingId: form.existingId,
        companyName: form.companyName,
        jobSiteId: selectedJob ? selectedJob.id : "",
        jobSiteName: selectedJob ? selectedJob.name : "Company-Wide",
        projectName: selectedJob ? selectedJob.name : "Company-Wide",
        subcontractorName: form.subcontractorName,
        trade: form.trade,
        contactPerson: form.contactPerson,
        email: form.email,
        phone: form.phone,
        carrierName: form.carrierName,
        policyNumber: form.policyNumber,
        policyExpDate: form.policyExpDate,
        complianceStatus: form.complianceStatus,
        deficiencies,
        documentUrl,
        requiredCoverages: form.requiredCoverages,
        brokerName,
        brokerEmail,
        recipients: customerEmail ? [customerEmail] : [],
      })

      if (!res.ok) {
        toast.error(res.error || "Failed to save Subcontractor COI.")
        return
      }

      if (form.notifyCustomer && customerEmail) {
        const emailed = await sendBrokerSubCoiEnteredNotification({
          toEmail: customerEmail,
          customerCompany: form.companyName,
          subcontractorName: form.subcontractorName,
          trade: form.trade,
          jobSiteName: selectedJob?.name,
          carrierName: form.carrierName,
          policyNumber: form.policyNumber,
          policyExpDate: form.policyExpDate,
          complianceStatus: form.complianceStatus,
          documentUrl,
          brokerName,
        })
        if (emailed) {
          toast.success(`COI saved & customer notified at ${customerEmail}.`)
        } else {
          toast.success("COI saved & synced to Mobile App.")
        }
      } else {
        toast.success("Subcontractor COI saved & synced to Mobile App.")
      }

      handleSheetOpenChange(false)
      await refreshLog()
    } finally {
      setIsSaving(false)
    }
  }

  const filteredRows = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return rows.filter((r) => {
      if (companyFilter !== "all" && r.companyName !== companyFilter) return false
      if (onSiteOnly && r.onSiteJobs.length === 0) return false

      if (statusFilter === "verified" && r.expiry.state !== "current") return false
      if (statusFilter === "expiring_soon" && r.expiry.state !== "expiring_soon") return false
      if (
        statusFilter === "expired_deficient" &&
        r.expiry.state !== "expired" &&
        r.expiry.state !== "deficient"
      ) {
        return false
      }
      if (statusFilter === "pending" && r.expiry.state !== "pending") return false

      if (!q) return true
      return (
        r.subcontractorName.toLowerCase().includes(q) ||
        r.companyName.toLowerCase().includes(q) ||
        r.trade.toLowerCase().includes(q) ||
        r.carrierName.toLowerCase().includes(q) ||
        r.policyNumber.toLowerCase().includes(q) ||
        r.projectName.toLowerCase().includes(q) ||
        r.onSiteJobs.some((j) => j.toLowerCase().includes(q))
      )
    })
  }, [rows, searchQuery, companyFilter, statusFilter, onSiteOnly])

  const paginatedRows = React.useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredRows.slice(start, start + pageSize)
  }, [filteredRows, currentPage, pageSize])

  const counts = React.useMemo(() => {
    return {
      verified: rows.filter((r) => r.expiry.state === "current").length,
      expiring: rows.filter((r) => r.expiry.state === "expiring_soon").length,
      expiredOrDeficient: rows.filter(
        (r) => r.expiry.state === "expired" || r.expiry.state === "deficient"
      ).length,
      pending: rows.filter((r) => r.expiry.state === "pending").length,
    }
  }, [rows])

  const kpiCards = [
    {
      label: "VERIFIED",
      subtitle: "Current COI on file",
      filterKey: "verified",
      count: counts.verified,
      icon: ShieldCheck,
      titleCls: "text-emerald-700 dark:text-emerald-400",
      iconWrapCls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      valCls: "text-foreground",
      cardCls:
        "border ring-0 border-emerald-500/45 hover:border-emerald-500/80 hover:bg-emerald-500/5",
      activeRing: "ring-2 ring-emerald-500/35 border-emerald-500",
    },
    {
      label: "EXPIRING SOON",
      subtitle: "Renewal due within 30 days",
      filterKey: "expiring_soon",
      count: counts.expiring,
      icon: AlertTriangle,
      titleCls: "text-amber-700 dark:text-amber-400",
      iconWrapCls: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
      valCls: "text-amber-600 dark:text-amber-400",
      cardCls:
        "border ring-0 border-amber-500/45 hover:border-amber-500/80 hover:bg-amber-500/5",
      activeRing: "ring-2 ring-amber-500/35 border-amber-500",
    },
    {
      label: "EXPIRED / DEFICIENT",
      subtitle: "Needs renewal or correction",
      filterKey: "expired_deficient",
      count: counts.expiredOrDeficient,
      icon: ShieldAlert,
      titleCls: "text-rose-700 dark:text-rose-400",
      iconWrapCls: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
      valCls: "text-rose-600 dark:text-rose-400",
      cardCls:
        "border ring-0 border-rose-500/45 hover:border-rose-500/80 hover:bg-rose-500/5",
      activeRing: "ring-2 ring-rose-500/35 border-rose-500",
    },
    {
      label: "PENDING BROKER",
      subtitle: "Awaiting broker verification",
      filterKey: "pending",
      count: counts.pending,
      icon: Clock,
      titleCls: "text-primary",
      iconWrapCls: "bg-primary/10 text-primary",
      valCls: "text-foreground",
      cardCls:
        "border ring-0 border-primary/45 hover:border-primary/80 hover:bg-primary/5",
      activeRing: "ring-2 ring-primary/35 border-primary",
    },
  ]

  if (loading) {
    return (
      <GlobalLoader label="Loading Subcontractor COIs..." />
    )
  }

  return (
    <div className="space-y-4">
      {/* Header Bar (Standalone mode only) */}
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-3">
          <div>
            <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
              <FileCheck2 className="size-5 text-primary" />
              Subcontractor COIs
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Track subcontractor certificates, live jobsite On-Site presence, and enter COIs on a customer&apos;s behalf.
            </p>
          </div>

          <Button
            size="sm"
            onClick={openNewEntrySheet}
            className="text-xs h-9 px-3.5 rounded-xl gap-1.5 bg-primary text-primary-foreground font-bold shadow-xs cursor-pointer"
          >
            <Plus className="size-3.5" />
            Enter COI on Customer&apos;s Behalf
          </Button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {kpiCards.map((k) => {
          const isActive = statusFilter === k.filterKey
          const Icon = k.icon
          return (
            <Card
              key={k.label}
              role="button"
              tabIndex={0}
              onClick={() => {
                setStatusFilter((prev) => (prev === k.filterKey ? "all" : k.filterKey))
                setCurrentPage(1)
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  setStatusFilter((prev) => (prev === k.filterKey ? "all" : k.filterKey))
                  setCurrentPage(1)
                }
              }}
              className={`shadow-none py-0 gap-0 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md cursor-pointer focus:outline-none ${k.cardCls} ${
                isActive ? k.activeRing : ""
              }`}
            >
              <CardHeader className="p-3 pb-1 flex flex-row items-center justify-between space-y-0">
                <span className={`text-xs font-semibold ${k.titleCls}`}>{k.label}</span>
                <div className={`size-7 rounded-lg flex items-center justify-center ${k.iconWrapCls}`}>
                  <Icon className="size-3.5" />
                </div>
              </CardHeader>
              <CardContent className="p-3 pt-0">
                <div className={`text-2xl font-bold tracking-tight ${k.valCls}`}>
                  {k.count}
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">{k.subtitle}</div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="size-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input
              placeholder="Search sub, carrier, policy #, jobsite..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="pl-8 pr-8 h-8.5 text-xs bg-background rounded-lg"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("")
                  setCurrentPage(1)
                }}
                className="absolute right-2 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <Select
            value={companyFilter}
            onValueChange={(v) => {
              setCompanyFilter(v)
              setCurrentPage(1)
            }}
          >
            <SelectTrigger className="h-8.5 min-w-[180px] max-w-[230px] text-xs bg-background rounded-lg border-border">
              <SelectValue placeholder="All Customers" />
            </SelectTrigger>
            <SelectContent className="text-xs max-h-64">
              <SelectItem value="all">All Customer Companies</SelectItem>
              {companyNamesList.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v)
              setCurrentPage(1)
            }}
          >
            <SelectTrigger className="h-8.5 min-w-[155px] text-xs bg-background rounded-lg border-border">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent className="text-xs">
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="verified">Verified</SelectItem>
              <SelectItem value="expiring_soon">Expiring Soon</SelectItem>
              <SelectItem value="expired_deficient">Expired / Deficient</SelectItem>
              <SelectItem value="pending">Pending Broker</SelectItem>
            </SelectContent>
          </Select>

          <button
            type="button"
            onClick={() => {
              setOnSiteOnly((prev) => !prev)
              setCurrentPage(1)
            }}
            className={`h-8.5 px-3 rounded-lg border text-xs font-semibold flex items-center transition-colors cursor-pointer select-none focus:outline-none ${
              onSiteOnly
                ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/40"
                : "bg-background text-muted-foreground border-border hover:text-foreground"
            }`}
          >
            <span>On Site Only</span>
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-xs text-muted-foreground whitespace-nowrap">
            Showing <strong className="text-foreground">{filteredRows.length}</strong> records
          </div>
          {embedded && (
            <Button
              type="button"
              size="sm"
              onClick={openNewEntrySheet}
              className="text-xs h-8.5 px-3.5 rounded-xl gap-1.5 bg-primary text-primary-foreground font-bold shadow-xs cursor-pointer shrink-0"
            >
              <Plus className="size-3.5" />
              Enter COI on Customer&apos;s Behalf
            </Button>
          )}
        </div>
      </div>

      {/* Table */}
      <GlobalDataTable<NormalizedSubCoiRecord>
        data={paginatedRows}
        keyExtractor={(r) => r.id}
        showRowNumbers
        startIndex={(currentPage - 1) * pageSize + 1}
        emptyMessage="No Subcontractor COI records match your filters."
        columns={[
          {
            key: "sub",
            header: "Subcontractor & Trade",
            className: "min-w-[175px]",
            cell: (r) => (
              <div>
                <div className="font-semibold text-foreground">{r.subcontractorName}</div>
                <div className="text-[11px] text-muted-foreground">{r.trade}</div>
              </div>
            ),
          },
          {
            key: "customer",
            header: "Customer & Project",
            className: "min-w-[165px]",
            cell: (r) => (
              <div>
                <div className="font-medium text-foreground flex items-center gap-1">
                  <Building2 className="size-3 text-primary shrink-0" />
                  <span className="truncate max-w-[170px]" title={r.companyName}>
                    {r.companyName}
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground truncate max-w-[180px]">
                  {r.projectName || "Company-Wide"}
                </div>
              </div>
            ),
          },
          {
            key: "onsite",
            header: "On Site Status",
            className: "min-w-[140px]",
            cell: (r) =>
              r.onSiteJobs.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {r.onSiteJobs.slice(0, 2).map((job) => (
                    <Badge
                      key={job}
                      variant="outline"
                      className="text-[10px] bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30 max-w-[170px] truncate"
                      title={`On Site: ${job}`}
                    >
                      On Site: {job}
                    </Badge>
                  ))}
                  {r.onSiteJobs.length > 2 && (
                    <Badge variant="secondary" className="text-[10px]">
                      +{r.onSiteJobs.length - 2}
                    </Badge>
                  )}
                </div>
              ) : (
                <span className="text-muted-foreground text-xs">—</span>
              ),
          },
          {
            key: "status",
            header: "Compliance Status",
            className: "min-w-[140px]",
            cell: (r) => (
              <div className="space-y-1">
                <Badge variant="outline" className={`text-[10px] font-semibold ${r.expiry.badgeClass}`}>
                  {r.expiry.label}
                </Badge>
                <div className="text-[10px] text-muted-foreground">{r.originLabel}</div>
              </div>
            ),
          },
          {
            key: "policy",
            header: "Carrier / Policy & Exp.",
            className: "min-w-[150px]",
            cell: (r) => (
              <div className="font-mono text-[11px]">
                <div className="text-foreground truncate max-w-[160px]">{r.carrierName || "—"}</div>
                <div className="text-muted-foreground">{r.policyNumber || "—"}</div>
                <div className="text-[10.5px] text-foreground font-semibold mt-0.5">
                  Exp: {r.policyExpDate || "—"}
                </div>
              </div>
            ),
          },
          {
            key: "doc",
            header: "Document",
            cell: (r) =>
              r.documentUrl ? (
                <a
                  href={r.documentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-primary text-xs font-semibold hover:underline"
                >
                  <span>View</span>
                  <ExternalLink className="size-3" />
                </a>
              ) : (
                <span className="text-muted-foreground">—</span>
              ),
          },
          {
            key: "actions",
            header: "Actions",
            align: "right",
            cell: (r) => {
              const needsVerify =
                r.expiry.state === "pending" ||
                r.expiry.state === "expired" ||
                r.expiry.state === "expiring_soon" ||
                r.expiry.state === "deficient"
              return (
                <Button
                  type="button"
                  size="xs"
                  variant={needsVerify ? "default" : "outline"}
                  onClick={() => openPrefilledSheet(r)}
                  className="text-[11px] h-7 px-2.5 rounded-lg font-semibold cursor-pointer"
                >
                  {needsVerify ? "Verify / Renew" : "Enter / Update COI"}
                </Button>
              )
            },
          },
        ]}
      />

      <DataTablePagination
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={filteredRows.length}
        onPageChange={setCurrentPage}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setCurrentPage(1)
        }}
        pageSizeOptions={[10, 25, 50]}
        itemLabel="COIs"
      />

      {/* Slide-Over Sheet: Enter COI on Customer's Behalf */}
      <Sheet open={isSheetOpen} onOpenChange={handleSheetOpenChange}>
        <SheetContent side="right" className="w-full sm:max-w-xl md:max-w-2xl p-0 flex flex-col h-full">
          <SheetHeader className="px-6 py-4 border-b border-border/60 bg-muted/20 shrink-0 text-left">
            <SheetTitle className="text-base font-bold flex items-center gap-2">
              <FileCheck2 className="size-4 text-primary" />
              {form.existingId ? "Update / Verify Subcontractor COI" : "Enter COI on Customer's Behalf"}
            </SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              Record or renew a subcontractor&apos;s COI and sync it live to the customer&apos;s Mobile App COI Vault and Foreman On-Site roster.
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleSaveEntry} className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-xs">
              {/* Customer & Jobsite */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">
                    Customer Company <span className="text-destructive">*</span>
                  </Label>
                  {companyNamesList.length > 0 ? (
                    <Select
                      value={form.companyName}
                      onValueChange={(val) =>
                        setForm((p) => ({ ...p, companyName: val, jobSiteId: "company_wide" }))
                      }
                    >
                      <SelectTrigger className="h-9.5 w-full text-xs rounded-lg border-border bg-background">
                        <SelectValue placeholder="Select customer company" />
                      </SelectTrigger>
                      <SelectContent className="text-xs max-h-64">
                        {companyNamesList.map((name) => (
                          <SelectItem key={name} value={name}>
                            {name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      required
                      value={form.companyName}
                      onChange={(e) => setForm((p) => ({ ...p, companyName: e.target.value }))}
                      placeholder="Customer company name"
                      className="h-9.5 text-xs rounded-lg"
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Jobsite (Optional)</Label>
                  <Select
                    value={form.jobSiteId}
                    onValueChange={(val) => setForm((p) => ({ ...p, jobSiteId: val }))}
                  >
                    <SelectTrigger className="h-9.5 w-full text-xs rounded-lg border-border bg-background">
                      <SelectValue placeholder="Company-Wide (All Jobsites)" />
                    </SelectTrigger>
                    <SelectContent className="text-xs max-h-64">
                      <SelectItem value="company_wide">Company-Wide (All Jobsites)</SelectItem>
                      {filteredJobsites.map((j) => (
                        <SelectItem key={j.id} value={j.id}>
                          {j.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Subcontractor Details */}
              <div className="p-4 rounded-xl border border-border/70 bg-muted/20 space-y-3">
                <div className="font-bold text-foreground text-xs">Subcontractor Details</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Subcontractor Legal Name <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      required
                      value={form.subcontractorName}
                      onChange={(e) => setForm((p) => ({ ...p, subcontractorName: e.target.value }))}
                      placeholder="e.g. Pacific Rebar Ironworks LLC"
                      className="h-9 text-xs bg-background rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Trade</Label>
                    <Input
                      value={form.trade}
                      onChange={(e) => setForm((p) => ({ ...p, trade: e.target.value }))}
                      placeholder="e.g. Concrete, Rebar, Electrical"
                      className="h-9 text-xs bg-background rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Contact Person</Label>
                    <Input
                      value={form.contactPerson}
                      onChange={(e) => setForm((p) => ({ ...p, contactPerson: e.target.value }))}
                      placeholder="Gary Simmons"
                      className="h-9 text-xs bg-background rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Subcontractor Email</Label>
                    <Input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="coi@subcontractor.com"
                      className="h-9 text-xs bg-background rounded-lg"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-[11px] text-muted-foreground">Phone</Label>
                    <Input
                      value={form.phone}
                      onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="(555) 123-4567"
                      className="h-9 text-xs bg-background rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Policy & Document */}
              <div className="p-4 rounded-xl border border-border/70 bg-muted/20 space-y-3">
                <div className="font-bold text-foreground text-xs">COI Policy &amp; Document</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Carrier Name</Label>
                    <Input
                      value={form.carrierName}
                      onChange={(e) => setForm((p) => ({ ...p, carrierName: e.target.value }))}
                      placeholder="e.g. Travelers Indemnity"
                      className="h-9 text-xs bg-background rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Policy Number</Label>
                    <Input
                      value={form.policyNumber}
                      onChange={(e) => setForm((p) => ({ ...p, policyNumber: e.target.value }))}
                      placeholder="e.g. POL-994821"
                      className="h-9 text-xs bg-background rounded-lg font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Expiration Date <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      type="date"
                      required
                      value={form.policyExpDate}
                      onChange={(e) => setForm((p) => ({ ...p, policyExpDate: e.target.value }))}
                      className="h-9 text-xs bg-background rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Compliance Status</Label>
                    <Select
                      value={form.complianceStatus}
                      onValueChange={(val) =>
                        setForm((p) => ({
                          ...p,
                          complianceStatus: val as "verified" | "deficient" | "pending_broker",
                        }))
                      }
                    >
                      <SelectTrigger className="h-9 w-full text-xs rounded-lg border-border bg-background">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="text-xs">
                        <SelectItem value="verified">Verified (Current COI)</SelectItem>
                        <SelectItem value="deficient">Deficient</SelectItem>
                        <SelectItem value="pending_broker">Pending Broker</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {form.complianceStatus === "deficient" && (
                  <div className="space-y-1">
                    <Label className="text-[11px] text-rose-600 font-semibold flex items-center gap-1">
                      <ShieldAlert className="size-3.5" /> Deficiencies (comma-separated)
                    </Label>
                    <Input
                      value={form.deficienciesText}
                      onChange={(e) => setForm((p) => ({ ...p, deficienciesText: e.target.value }))}
                      placeholder="Missing Additional Insured endorsement, Expired Workers Comp"
                      className="h-9 text-xs bg-background rounded-lg"
                    />
                  </div>
                )}

                {/* Document Upload */}
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-muted-foreground">
                    COI Document (PDF or Image)
                  </Label>
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-border/80 hover:border-primary/60 rounded-xl p-4 text-center cursor-pointer bg-background transition-colors"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,image/*"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                    <UploadCloud className="size-5 mx-auto text-primary mb-1" />
                    <div className="text-xs font-semibold text-foreground">
                      {selectedFile
                        ? `Selected: ${selectedFile.name}`
                        : form.documentUrl
                          ? "Document attached — click to replace PDF/Image"
                          : "Click to upload COI PDF or Image"}
                    </div>
                  </div>
                  {form.documentUrl && !selectedFile && (
                    <a
                      href={form.documentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-primary font-semibold hover:underline"
                    >
                      <CheckCircle2 className="size-3" /> View existing uploaded COI
                    </a>
                  )}
                </div>
              </div>

              {/* Coverages & Customer Email Notification */}
              <div className="p-4 rounded-xl border border-border/70 bg-muted/20 space-y-3">
                <div className="font-bold text-foreground text-xs">Coverages on File</div>
                <div className="flex flex-wrap gap-3">
                  {(
                    [
                      ["generalLiability", "GL"],
                      ["autoLiability", "Auto"],
                      ["workersComp", "Workers Comp"],
                      ["umbrella", "Umbrella"],
                      ["pollution", "CPL / Pollution"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer text-xs">
                      <Checkbox
                        checked={form.requiredCoverages[key]}
                        onCheckedChange={(checked) =>
                          setForm((p) => ({
                            ...p,
                            requiredCoverages: {
                              ...p.requiredCoverages,
                              [key]: Boolean(checked),
                            },
                          }))
                        }
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                <div className="pt-2 border-t border-border/60">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-foreground">
                    <Checkbox
                      checked={form.notifyCustomer}
                      onCheckedChange={(checked) =>
                        setForm((p) => ({ ...p, notifyCustomer: Boolean(checked) }))
                      }
                    />
                    <span>Notify customer office staff by email</span>
                  </label>
                </div>
              </div>
            </div>

            <SheetFooter className="px-6 py-4 border-t border-border/60 bg-muted/20 shrink-0 flex flex-row items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSheetOpenChange(false)}
                disabled={isSaving}
                className="text-xs rounded-xl h-9 px-4"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSaving}
                className="text-xs bg-primary text-primary-foreground font-bold gap-1.5 rounded-xl h-9 px-5 cursor-pointer"
              >
                {isSaving ? <Loader2 className="size-3.5 animate-spin" /> : <FileCheck2 className="size-3.5" />}
                {isSaving ? "Saving COI..." : form.existingId ? "Save & Update COI" : "Save & Sync COI"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  )
}
