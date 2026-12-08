import { toast } from "sonner"
import * as React from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { GlobalLoader } from "@/components/ui/global-loader"
import type {
  SubmissionRecord,
  ChecklistItem,
  JobSite,
  ChecklistPhase,
  ChecklistTriggerType,
} from "@/types"
import { jobsitesService } from "@/services/jobsitesService"
import { submissionsService } from "@/services/submissionsService"
import {
  V4_CHECKLIST_TRADES,
  CHECKLIST_TRIGGER_LABELS,
  normalizeTradeToV4,
} from "@/data/checklistV4Data"
import { ChecklistImportModal } from "./ChecklistImportModal"
import { ChecklistItemEditModal } from "./ChecklistItemEditModal"
import { ChecklistSetupTrackerTab } from "./ChecklistSetupTrackerTab"
import { DeleteSubmissionDialog } from "./DeleteSubmissionDialog"
import { GsapPageTransition } from "@/components/layout/GsapPageTransition"
import { useAppDispatch, useAppSelector } from "@/store"
import {
  setSelectedSiteId,
  loadChecklist,
  publishChecklist,
  addItem,
  updateItem,
  deleteItem,
  moveItem,
  importItems,
  resetToStandard,
} from "@/store/checklistSlice"
import {
  ClipboardCheck,
  CheckCircle2,
  Building2,
  Eye,
  Camera,
  Filter,
  UploadCloud,
  Plus,
  Save,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  Trash2,
  Edit2,
  Download,
  Layers,
  Radio,
  Archive,
  ArchiveRestore,
  Search,
  User,
  Clock,
  AlertTriangle,
  XCircle,
  ListChecks,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"

// Helper to compute actual evidence photo count from all possible photo storage paths
function getSubmissionPhotoCount(sub: SubmissionRecord): number {
  const photoSet = new Set<string>()

  // 1. Items in sub.data.items
  if (Array.isArray(sub.data?.items)) {
    sub.data.items.forEach((item: any) => {
      if (item.photoUri && typeof item.photoUri === "string" && item.photoUri.trim()) {
        photoSet.add(item.photoUri)
      }
      if (Array.isArray(item.photos)) {
        item.photos.forEach((p: any) => {
          if (p && typeof p === "string" && p.trim()) photoSet.add(p)
        })
      }
    })
  }

  // 2. Photos array in sub.data.photos
  if (Array.isArray(sub.data?.photos)) {
    sub.data.photos.forEach((p: any) => {
      if (p && typeof p === "string" && p.trim()) photoSet.add(p)
    })
  }

  // 3. photoUrls array in sub.data.photoUrls
  if (Array.isArray(sub.data?.photoUrls)) {
    sub.data.photoUrls.forEach((p: any) => {
      if (p && typeof p === "string" && p.trim()) photoSet.add(p)
    })
  }

  // 4. Photos on top-level sub.photos
  if (Array.isArray((sub as any).photos)) {
    (sub as any).photos.forEach((p: any) => {
      if (p && typeof p === "string" && p.trim()) photoSet.add(p)
    })
  }

  if (photoSet.size > 0) return photoSet.size
  return typeof sub.data?.photoCount === "number" ? sub.data.photoCount : 0
}

export function DailyChecklistsView({
  onSelectSubmission,
}: {
  onSelectSubmission: (submission: SubmissionRecord) => void
}) {
  const dispatch = useAppDispatch()
  const {
    selectedSiteId,
    items: checklistItems,
    saving: isSaving,
    hasUnsavedChanges,
    realtimeConnected,
      } = useAppSelector((state) => state.checklist)

  const [activeTab, setActiveTab] = React.useState<"checklist_manager" | "setup_tracker" | "audits">("checklist_manager")
  const [jobsites, setJobsites] = React.useState<JobSite[]>([])
  const [selectedCategory, setSelectedCategory] = React.useState<string>("all")
  const [selectedTrade, setSelectedTrade] = React.useState<string>("all")
  const [selectedPhase, setSelectedPhase] = React.useState<"all" | ChecklistPhase>("all")
  const [selectedTrigger, setSelectedTrigger] = React.useState<"all" | ChecklistTriggerType>("all")
  const [checklistSearch, setChecklistSearch] = React.useState<string>("")
  const [currentPage, setCurrentPage] = React.useState<number>(1)
  const pageSize = 25
  // saveSuccessMessage replaced by sonner toast

  // Modals
  const [importModalOpen, setImportModalOpen] = React.useState(false)
  const [editModalOpen, setEditModalOpen] = React.useState(false)
  const [editingItem, setEditingItem] = React.useState<ChecklistItem | null>(null)

  // Fetch jobsites list on mount
  React.useEffect(() => {
    async function loadSites() {
      try {
        const sites = await jobsitesService.fetchAll()
        setJobsites(sites)
      } catch (err) {
        console.error("Failed to load jobsites:", err)
      }
    }
    loadSites()
  }, [])

  // Load checklist items from Redux whenever selected site changes
  React.useEffect(() => {
    dispatch(loadChecklist(selectedSiteId))
  }, [dispatch, selectedSiteId])

  const selectedSite = React.useMemo(() => {
    if (selectedSiteId === "global") return null
    return jobsites.find((s) => s.id === selectedSiteId) || null
  }, [selectedSiteId, jobsites])

  const [submissions, setSubmissions] = React.useState<SubmissionRecord[]>([])
  const [isLoadingSubmissions, setIsLoadingSubmissions] = React.useState(false)

  // Fetch real submissions for the active site scope
  const loadSubmissions = React.useCallback(async () => {
    setIsLoadingSubmissions(true)
    try {
      const records = await submissionsService.fetchAll({
        moduleType: "daily_checklist",
        jobSiteId: selectedSiteId === "global" ? undefined : selectedSiteId,
      })
      setSubmissions(records)
    } catch (err) {
      console.error("Failed to load submissions:", err)
    } finally {
      setIsLoadingSubmissions(false)
    }
  }, [selectedSiteId])


  const [auditFilter, setAuditFilter] = React.useState<"active" | "pending_approval" | "approved" | "revision_requested" | "archived" | "all">("active")
  const [auditTypeFilter, setAuditTypeFilter] = React.useState<"all" | "one_time_setup" | "daily_check" | "operation_event">("all")
  const [auditSearch, setAuditSearch] = React.useState("")
  const [archivingId, setArchivingId] = React.useState<string | null>(null)

  const handleToggleArchive = async (e: React.MouseEvent, sub: SubmissionRecord) => {
    e.stopPropagation()
    setArchivingId(sub.id)
    try {
      const ok = await submissionsService.toggleArchive(sub.id, Boolean(sub.isArchived))
      if (ok) {
        
        setSubmissions((prev) =>
          prev.map((s) =>
            s.id === sub.id
              ? {
                  ...s,
                  isArchived: !sub.isArchived,
                  syncStatus: !sub.isArchived ? "archived" : "synced",
                }
              : s
          )
        )
      
        toast.success(sub.isArchived ? "Submission restored from archive." : "Submission moved to archive.")
      } else {
        toast.error("Failed to update archive status.")
      }
    } catch (err) {
      console.error("Error toggling archive:", err)
    } finally {
      setArchivingId(null)
    }
  }

  const [deletingSubmission, setDeletingSubmission] = React.useState<SubmissionRecord | null>(null)
  const [isDeletingSubmission, setIsDeletingSubmission] = React.useState(false)

  const handleDeleteSubmission = (e: React.MouseEvent, sub: SubmissionRecord) => {
    e.stopPropagation()
    setDeletingSubmission(sub)
  }

  const handleConfirmDeleteSubmission = async () => {
    if (!deletingSubmission) return
    setIsDeletingSubmission(true)
    try {
      const success = await submissionsService.deleteSubmission(deletingSubmission.id)
      if (success) {
        setSubmissions((prev) => prev.filter((s) => s.id !== deletingSubmission.id))
        toast.success(`Submission "${deletingSubmission.jobSiteName || deletingSubmission.id}" deleted.`)
        setDeletingSubmission(null)
      } else {
        toast.error("Failed to delete submission.")
      }
    } catch (err) {
      console.error("Delete error:", err)
    } finally {
      setIsDeletingSubmission(false)
    }
  }

  const activeAuditsCount = React.useMemo(
    () => submissions.filter((s) => !s.isArchived).length,
    [submissions]
  )
  const archivedAuditsCount = React.useMemo(
    () => submissions.filter((s) => s.isArchived).length,
    [submissions]
  )
  const pendingApprovalCount = React.useMemo(
    () => submissions.filter((s) => !s.isArchived && (!s.approvalStatus || s.approvalStatus === "pending_approval")).length,
    [submissions]
  )
  const approvedAuditsCount = React.useMemo(
    () => submissions.filter((s) => !s.isArchived && s.approvalStatus === "approved").length,
    [submissions]
  )
  const revisionAuditsCount = React.useMemo(
    () => submissions.filter((s) => !s.isArchived && s.approvalStatus === "revision_requested").length,
    [submissions]
  )

  const filteredAudits = React.useMemo(() => {
    return submissions.filter((sub) => {
      if (auditFilter === "active" && sub.isArchived) return false
      if (auditFilter === "archived" && !sub.isArchived) return false
      if (auditFilter === "pending_approval" && (sub.isArchived || (sub.approvalStatus && sub.approvalStatus !== "pending_approval"))) return false
      if (auditFilter === "approved" && (sub.isArchived || sub.approvalStatus !== "approved")) return false
      if (auditFilter === "revision_requested" && (sub.isArchived || sub.approvalStatus !== "revision_requested")) return false

      if (auditTypeFilter !== "all") {
        const subPhase = String(sub.data?.checklistPhase || sub.data?.auditType || "daily_check")
        if (auditTypeFilter === "one_time_setup" && subPhase !== "one_time_setup") return false
        if (auditTypeFilter === "daily_check" && subPhase !== "daily_check") return false
        if (auditTypeFilter === "operation_event" && subPhase !== "operation_event" && !sub.data?.triggerType) {
          return false
        }
      }

      if (auditSearch.trim()) {
        const q = auditSearch.toLowerCase()
        const matches =
          sub.id.toLowerCase().includes(q) ||
          sub.title.toLowerCase().includes(q) ||
          sub.jobSiteName.toLowerCase().includes(q) ||
          sub.foremanName.toLowerCase().includes(q)
        if (!matches) return false
      }
      return true
    })
  }, [submissions, auditFilter, auditTypeFilter, auditSearch])

  // Load submissions whenever selectedSiteId changes
  React.useEffect(() => {
    loadSubmissions()
  }, [loadSubmissions])

  // Subscribe to real-time submission additions/updates
  React.useEffect(() => {
    const unsubscribe = submissionsService.subscribeToChanges(() => {
      loadSubmissions()
    })
    return () => {
      unsubscribe()
    }
  }, [loadSubmissions])

  const filteredChecklistItems = React.useMemo(() => {
    const q = checklistSearch.trim().toLowerCase()
    return checklistItems.filter((item) => {
      if (selectedCategory !== "all" && item.category !== selectedCategory) return false
      if (selectedTrade !== "all") {
        const itemTrade = normalizeTradeToV4(item.tradeSpecific || "") || item.tradeSpecific || "General"
        if (itemTrade !== selectedTrade) return false
      }
      if (selectedPhase !== "all") {
        const itemPhase = item.checklistPhase || "daily_check"
        if (itemPhase !== selectedPhase) return false
      }
      if (selectedTrigger !== "all") {
        const itemTrigger = item.triggerType || "daily_active"
        if (itemTrigger !== selectedTrigger) return false
      }
      if (q) {
        const matches =
          item.labelEn.toLowerCase().includes(q) ||
          item.labelEs.toLowerCase().includes(q) ||
          (item.tradeSpecific || "").toLowerCase().includes(q) ||
          (item.sectionTitle || "").toLowerCase().includes(q) ||
          (item.oshaRef || "").toLowerCase().includes(q)
        if (!matches) return false
      }
      return true
    })
  }, [
    checklistItems,
    selectedCategory,
    selectedTrade,
    selectedPhase,
    selectedTrigger,
    checklistSearch,
  ])

  const totalPages = Math.max(1, Math.ceil(filteredChecklistItems.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedChecklistItems = React.useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredChecklistItems.slice(start, start + pageSize)
  }, [filteredChecklistItems, safePage])

  // Category summary counts
  const categoryCounts = React.useMemo(() => {
    const counts: Record<string, number> = {}
    checklistItems.forEach((i) => {
      counts[i.category] = (counts[i.category] || 0) + 1
    })
    return counts
  }, [checklistItems])

  // Save checklist via Redux action
  const handleSaveChecklist = async () => {
    const resultAction = await dispatch(
      publishChecklist({ siteId: selectedSiteId, items: checklistItems })
    )
    if (publishChecklist.fulfilled.match(resultAction)) {
      const siteLabel = selectedSite ? selectedSite.name : "Global Default Template"
      toast.success(`Published ${checklistItems.length} items for ${siteLabel}!`, {
        description: "Safety checks are live in the mobile app."
      })
    } else {
      toast.error("Failed to save checklist: " + (resultAction.payload || "Unknown error"))
    }
  }

  // Handle Import
  const handleImport = (newItems: ChecklistItem[], mode: "replace" | "append") => {
    dispatch(importItems({ items: newItems, mode }))
  }

  // Handle Reset to standard template
  const handleResetToStandard = () => {
    if (confirm("Reset current checklist to the standard OSHA 20-item template?")) {
      dispatch(resetToStandard())
    }
  }

  // Handle Add Item
  const handleAddItem = () => {
    setEditingItem(null)
    setEditModalOpen(true)
  }

  // Handle Edit Item
  const handleEditItem = (item: ChecklistItem) => {
    setEditingItem(item)
    setEditModalOpen(true)
  }

  // Save Add/Edit Item
  const handleSaveItem = (item: ChecklistItem) => {
    const exists = checklistItems.some((i) => i.id === item.id)
    if (exists) {
      dispatch(updateItem(item))
    } else {
      dispatch(addItem(item))
    }
  }

  // Delete Item
  const handleDeleteItem = (id: string) => {
    dispatch(deleteItem(id))
  }

  // Move Item Up
  const handleMoveUp = (index: number) => {
    if (index === 0) return
    dispatch(moveItem({ fromIndex: index, toIndex: index - 1 }))
  }

  // Move Item Down
  const handleMoveDown = (index: number) => {
    if (index === checklistItems.length - 1) return
    dispatch(moveItem({ fromIndex: index, toIndex: index + 1 }))
  }

  // Export checklist as JSON
  const handleExportJson = () => {
    const dataStr =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(JSON.stringify(checklistItems, null, 2))
    const downloadAnchor = document.createElement("a")
    downloadAnchor.setAttribute("href", dataStr)
    const siteSlug = selectedSite
      ? selectedSite.name.toLowerCase().replace(/[^a-z0-9]/g, "_")
      : "global"
    downloadAnchor.setAttribute("download", `checklist_${siteSlug}.json`)
    document.body.appendChild(downloadAnchor)
    downloadAnchor.click()
    downloadAnchor.remove()
  }

  return (
    <div className="space-y-4">
      {/* Modals */}
      <ChecklistImportModal
        open={importModalOpen}
        onOpenChange={setImportModalOpen}
        onImport={handleImport}
        currentSiteName={selectedSite ? selectedSite.name : "Global Default Template"}
      />
      <ChecklistItemEditModal
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        item={editingItem}
        defaultTrade={selectedTrade !== "all" ? selectedTrade : undefined}
        onSave={handleSaveItem}
      />

      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/60 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <ClipboardCheck className="size-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground">Checklist Management</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Redux-powered site-wise checklist builder with Supabase real-time cloud snapshots
              </p>
            </div>
          </div>
        </div>

        {/* View Switcher Tabs & Realtime Indicator */}
        <div className="flex items-center gap-2">
          {realtimeConnected && (
            <Badge
              variant="outline"
              className="text-[10px] gap-1 text-emerald-600 bg-emerald-500/10 border-emerald-500/20"
              title="Supabase Realtime WebSocket Active: Live snapshots enabled"
            >
              <Radio className="size-3 text-emerald-600 animate-pulse" />
              Live Snapshot
            </Badge>
          )}

          <div className="inline-flex rounded-lg border border-border bg-muted p-1 text-xs">
            <button
              onClick={() => setActiveTab("checklist_manager")}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors flex items-center gap-1.5 ${
                activeTab === "checklist_manager"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Layers className="size-3.5 text-primary" />
              Checklist Manager ({checklistItems.length})
            </button>
            <button
              onClick={() => setActiveTab("setup_tracker")}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors flex items-center gap-1.5 ${
                activeTab === "setup_tracker"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ListChecks className="size-3.5 text-sky-600" />
              Setup &amp; Active Trades
            </button>
            <button
              onClick={() => setActiveTab("audits")}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors flex items-center gap-1.5 ${
                activeTab === "audits"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <CheckCircle2 className="size-3.5 text-emerald-600" />
              Field Audits ({activeAuditsCount})
            </button>
          </div>
        </div>
      </div>

      {/* Unified Compact Control Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 py-1">
        {/* Left: Compact Site Selector */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground shrink-0">
            <Building2 className="size-3.5 text-primary" />
            <span>Site:</span>
          </div>
          <select
            id="site-select"
            value={selectedSiteId}
            onChange={(e) => {
              setCurrentPage(1)
              dispatch(setSelectedSiteId(e.target.value))
            }}
            className="text-xs rounded-lg border border-border bg-background px-2.5 py-1 text-foreground font-medium shadow-2xs focus:ring-1 focus:ring-primary focus:outline-hidden min-w-[220px] max-w-[320px] truncate"
          >
            <option value="global">All Sites (Global Template)</option>
            {jobsites.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name} ({site.jobNumber})
              </option>
            ))}
          </select>
          {selectedSiteId === "global" ? (
            <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary border-primary/20 shrink-0">
              Global
            </Badge>
          ) : (
            <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-600 border-emerald-500/20 shrink-0">
              Site-Specific
            </Badge>
          )}
        </div>

        {/* Right: Actions */}
        <div className="flex flex-wrap items-center gap-1.5 justify-end">
          <Button
            size="sm"
            onClick={handleAddItem}
            className="h-7 text-xs px-2.5 gap-1 bg-primary text-primary-foreground font-semibold shadow-2xs cursor-pointer"
          >
            <Plus className="size-3" />
            Add Item
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setImportModalOpen(true)}
            title="Import Excel, CSV, JSON, or TXT"
            className="h-7 text-xs px-2.5 gap-1 border-border text-foreground hover:bg-muted font-medium cursor-pointer"
          >
            <UploadCloud className="size-3" />
            Import
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={handleExportJson}
            className="h-7 text-xs px-2 gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
            title="Export JSON"
          >
            <Download className="size-3" />
            Export
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={handleResetToStandard}
            className="h-7 text-xs px-2 gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
            title="Reset to standard 20 items"
          >
            <RotateCcw className="size-3" />
            Reset
          </Button>

          {hasUnsavedChanges && (
            <span className="text-[10px] text-amber-600 font-medium px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 animate-pulse">
              ● Unsaved
            </span>
          )}

          <Button
            size="sm"
            onClick={handleSaveChecklist}
            disabled={isSaving || !hasUnsavedChanges}
            className={`h-7 text-xs px-3 gap-1 font-bold shadow-2xs cursor-pointer ${
              hasUnsavedChanges
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "bg-muted text-muted-foreground opacity-60"
            }`}
          >
            <Save className="size-3" />
            {isSaving ? "Saving..." : "Save to Cloud"}
          </Button>
        </div>
      </div>

      

      {activeTab === "checklist_manager" ? (
        <GsapPageTransition transitionKey="checklist_manager" className="space-y-3">
          {/* Unified Clean Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative w-full sm:w-64 md:w-72 shrink-0">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <input
                type="text"
                value={checklistSearch}
                onChange={(e) => {
                  setChecklistSearch(e.target.value)
                  setCurrentPage(1)
                }}
                placeholder="Search inspection items, sections, or OSHA..."
                className="w-full h-8 pl-8 pr-3 text-xs rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Filter className="size-3.5 text-muted-foreground ml-1 hidden sm:block shrink-0" />

              <select
                aria-label="Filter by trade"
                value={selectedTrade}
                onChange={(e) => {
                  setSelectedTrade(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8 text-xs rounded-lg border border-border bg-background px-2.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary max-w-[175px]"
              >
                <option value="all">All Trades</option>
                {V4_CHECKLIST_TRADES.map((trade) => (
                  <option key={trade} value={trade}>
                    {trade}
                  </option>
                ))}
                <option value="General">General</option>
              </select>

              <select
                aria-label="Filter by phase"
                value={selectedPhase}
                onChange={(e) => {
                  setSelectedPhase(e.target.value as "all" | ChecklistPhase)
                  setCurrentPage(1)
                }}
                className="h-8 text-xs rounded-lg border border-border bg-background px-2.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="all">All Phases</option>
                <option value="one_time_setup">One-Time Setup</option>
                <option value="daily_check">Daily Check</option>
              </select>

              <select
                aria-label="Filter by trigger rule"
                value={selectedTrigger}
                onChange={(e) => {
                  setSelectedTrigger(e.target.value as "all" | ChecklistTriggerType)
                  setCurrentPage(1)
                }}
                className="h-8 text-xs rounded-lg border border-border bg-background px-2.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary max-w-[165px]"
              >
                <option value="all">All Triggers</option>
                {(Object.keys(CHECKLIST_TRIGGER_LABELS) as ChecklistTriggerType[]).map((key) => (
                  <option key={key} value={key}>
                    {CHECKLIST_TRIGGER_LABELS[key].shortLabel}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by category"
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8 text-xs rounded-lg border border-border bg-background px-2.5 text-foreground capitalize focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="all">All Categories</option>
                {Object.keys(categoryCounts).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat.replace("_", " ")}
                  </option>
                ))}
              </select>

              {(selectedTrade !== "all" ||
                selectedPhase !== "all" ||
                selectedTrigger !== "all" ||
                selectedCategory !== "all" ||
                checklistSearch.trim() !== "") && (
                <button
                  onClick={() => {
                    setSelectedTrade("all")
                    setSelectedPhase("all")
                    setSelectedTrigger("all")
                    setSelectedCategory("all")
                    setChecklistSearch("")
                    setCurrentPage(1)
                  }}
                  className="h-8 px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition-colors cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Interactive Checklist Items Table */}
          <Card className="border-border/70 shadow-none">
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/40 text-muted-foreground uppercase text-[10px] tracking-wider border-b border-border">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold w-12">#</th>
                    <th className="px-4 py-2.5 font-semibold w-44">Trade &amp; Phase</th>
                    <th className="px-4 py-2.5 font-semibold">Inspection Standard</th>
                    <th className="px-4 py-2.5 font-semibold w-32">Category</th>
                    <th className="px-4 py-2.5 font-semibold w-28">OSHA</th>
                    <th className="px-4 py-2.5 font-semibold w-28 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {paginatedChecklistItems.map((item, idx) => {
                    const originalIndex = checklistItems.findIndex((i) => i.id === item.id)
                    const rowNumber = (safePage - 1) * pageSize + idx + 1
                    const isSetup = item.checklistPhase === "one_time_setup"
                    const triggerMeta =
                      CHECKLIST_TRIGGER_LABELS[item.triggerType || "daily_active"]
                    return (
                      <tr key={item.id} className="hover:bg-muted/25 transition-colors group">
                        <td className="px-4 py-2.5 font-mono text-[11px] text-muted-foreground align-top">
                          {rowNumber}
                        </td>
                        <td className="px-4 py-2.5 align-top space-y-1">
                          <div className="font-medium text-foreground text-xs">
                            {item.tradeSpecific || "General"}
                          </div>
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${
                              isSetup
                                ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                                : "bg-sky-500/10 text-sky-700 dark:text-sky-400"
                            }`}
                          >
                            {isSetup ? "One-Time Setup" : "Daily Check"}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 space-y-1 align-top">
                          <div className="font-medium text-foreground text-xs leading-snug">
                            {item.labelEn}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                            <span>{triggerMeta.shortLabel}</span>
                            {item.triggerKey && (
                              <span className="font-mono text-[10px] text-foreground/70">
                                · {item.triggerKey}
                              </span>
                            )}
                            {item.renewalIntervalDays && (
                              <span className="text-violet-700 dark:text-violet-400 font-medium">
                                · Every {item.renewalIntervalDays}d
                              </span>
                            )}
                            {item.sectionTitle && (
                              <span className="truncate max-w-[300px] opacity-80">
                                · {item.sectionTitle}
                              </span>
                            )}
                          </div>
                          {item.renewalRuleNote && (
                            <p className="text-[10px] text-amber-700/90 dark:text-amber-400">
                              Renewal: {item.renewalRuleNote}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-2.5 align-top">
                          <span className="text-[11px] capitalize text-muted-foreground">
                            {item.category.replace("_", " ")}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 align-top">
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {item.oshaRef || "OSHA 1926"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right align-top">
                          <div className="flex items-center justify-end gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={() => handleMoveUp(originalIndex)}
                              disabled={originalIndex === 0}
                              title="Move Up"
                              className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent"
                            >
                              <ArrowUp className="size-3.5" />
                            </button>
                            <button
                              onClick={() => handleMoveDown(originalIndex)}
                              disabled={originalIndex === checklistItems.length - 1}
                              title="Move Down"
                              className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent"
                            >
                              <ArrowDown className="size-3.5" />
                            </button>
                            <button
                              onClick={() => handleEditItem(item)}
                              title="Edit Item"
                              className="p-1 rounded-md hover:bg-muted text-primary hover:text-primary/80"
                            >
                              <Edit2 className="size-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteItem(item.id)}
                              title="Delete Item"
                              className="p-1 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}

                  {filteredChecklistItems.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs text-muted-foreground">
                        No checklist items match your current filters. Click &quot;Add Item&quot; or &quot;Import&quot; to add items.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {filteredChecklistItems.length > 0 && (
                <div className="flex items-center justify-between px-4 py-2.5 border-t border-border bg-muted/20 text-xs">
                  <span className="text-muted-foreground">
                    Showing{" "}
                    <span className="font-semibold text-foreground">
                      {(safePage - 1) * pageSize + 1}
                    </span>
                    –
                    <span className="font-semibold text-foreground">
                      {Math.min(safePage * pageSize, filteredChecklistItems.length)}
                    </span>{" "}
                    of{" "}
                    <span className="font-semibold text-foreground">
                      {filteredChecklistItems.length}
                    </span>{" "}
                    items
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="h-7 px-2 text-xs"
                    >
                      <ChevronLeft className="size-3.5 mr-0.5" />
                      Prev
                    </Button>
                    <span className="px-2 font-mono text-[11px] text-muted-foreground">
                      Page {safePage} / {totalPages}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="h-7 px-2 text-xs"
                    >
                      Next
                      <ChevronRight className="size-3.5 ml-0.5" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </GsapPageTransition>
      ) : activeTab === "setup_tracker" ? (
        <GsapPageTransition transitionKey="setup_tracker">
          <ChecklistSetupTrackerTab
            selectedSiteId={selectedSiteId}
            jobsites={jobsites}
            checklistItems={checklistItems}
          />
        </GsapPageTransition>
      ) : (
        /* Submitted Audits Tabular View */
        <GsapPageTransition transitionKey="audits" className="space-y-3">
          {/* Sub-bar: Filter buttons (Active, Archived, All) and Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="inline-flex flex-wrap items-center rounded-xl border border-border bg-muted p-1 text-xs gap-1">
              <button
                onClick={() => setAuditFilter("all")}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  auditFilter === "all"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                All ({submissions.length})
              </button>
              <button
                onClick={() => setAuditFilter("pending_approval")}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  auditFilter === "pending_approval"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Clock className="size-3 text-sky-600" />
                Pending ({pendingApprovalCount})
              </button>
              <button
                onClick={() => setAuditFilter("approved")}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  auditFilter === "approved"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <CheckCircle2 className="size-3 text-emerald-600" />
                Approved ({approvedAuditsCount})
              </button>
              <button
                onClick={() => setAuditFilter("revision_requested")}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  auditFilter === "revision_requested"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <AlertTriangle className="size-3 text-amber-600" />
                Revisions ({revisionAuditsCount})
              </button>
              <button
                onClick={() => setAuditFilter("archived")}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  auditFilter === "archived"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Archive className="size-3 text-muted-foreground" />
                Archived ({archivedAuditsCount})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <select
                value={auditTypeFilter}
                onChange={(e) =>
                  setAuditTypeFilter(
                    e.target.value as "all" | "one_time_setup" | "daily_check" | "operation_event"
                  )
                }
                className="h-8 text-xs rounded-lg border border-border bg-card px-2.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="all">All Audit Types</option>
                <option value="one_time_setup">One-Time Setup Audits</option>
                <option value="daily_check">Daily Jobsite Audits</option>
                <option value="operation_event">Operation / Event Triggered</option>
              </select>

              <div className="relative w-full sm:w-72">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search audit ID, title, jobsite, foreman..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="w-full h-8 pl-8 pr-3 text-xs rounded-lg border border-border bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>
          </div>

          {/* Clean Tabular View Card */}
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/60 text-muted-foreground uppercase text-[10px] tracking-wider border-b border-border">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Date & Time</th>
                    <th className="px-4 py-3 font-semibold">Jobsite Location</th>
                    <th className="px-4 py-3 font-semibold">Foreman</th>
                    <th className="px-4 py-3 font-semibold">Audit Results</th>
                    <th className="px-4 py-3 font-semibold text-center">Approval Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {isLoadingSubmissions ? (
                    <tr>
                      <td colSpan={6} className="p-0">
                        <GlobalLoader
                          variant="inline"
                          size="sm"
                          label="Loading field audits from Supabase cloud..."
                        />
                      </td>
                    </tr>
                  ) : filteredAudits.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs text-muted-foreground">
                        <div className="size-10 rounded-full bg-muted mx-auto flex items-center justify-center text-muted-foreground mb-2">
                          <ClipboardCheck className="size-5 opacity-60" />
                        </div>
                        <p className="font-medium text-foreground">
                          {auditFilter === "archived"
                            ? "No archived field audits."
                            : "No field audits found."}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {auditSearch
                            ? "Try adjusting your search query."
                            : "Completed daily checklists from the mobile app will automatically appear here."}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredAudits.map((sub) => (
                      <tr
                        key={sub.id}
                        onClick={() => onSelectSubmission(sub)}
                        className="hover:bg-muted/40 transition-colors cursor-pointer group"
                      >
                        <td className="px-5 py-4 align-middle whitespace-nowrap">
                          <div className="font-semibold text-xs text-foreground">
                            {sub.timestamp ? sub.timestamp.split(",")[0] : new Date((sub as any).created_at || Date.now()).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}
                          </div>
                          <div className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1.5 font-mono">
                            <span>#{sub.id.replace("sub-", "").slice(0, 10)}</span>
                            {sub.timestamp && sub.timestamp.includes(",") && (
                              <span className="text-[10px] text-muted-foreground/80 font-sans">• {sub.timestamp.split(",")[1]?.trim()}</span>
                            )}
                          </div>
                        </td>

                        <td className="px-5 py-4 align-middle">
                          <div className="flex items-center gap-1.5 font-semibold text-xs text-foreground group-hover:text-primary transition-colors">
                            <Building2 className="size-3.5 text-primary shrink-0" />
                            <span className="truncate max-w-[260px]" title={sub.jobSiteName}>
                              {sub.jobSiteName}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            {sub.data?.inspectingArea && (
                              <span className="text-[11px] text-muted-foreground truncate max-w-[220px]" title={sub.data.inspectingArea}>
                                Area: {sub.data.inspectingArea}
                              </span>
                            )}
                            <Badge variant="outline" className="text-[9px] h-4 px-1.5 text-emerald-600 bg-emerald-500/10 border-emerald-500/20 font-medium">
                              <CheckCircle2 className="size-2.5 mr-0.5" /> Cal/OSHA
                            </Badge>
                          </div>
                        </td>

                        <td className="px-5 py-5 align-middle whitespace-nowrap">
                          <div className="flex items-center gap-1.5 font-semibold text-xs text-foreground">
                            <User className="size-3.5 text-muted-foreground shrink-0" />
                            <span>{sub.foremanName}</span>
                          </div>
                          {sub.companyName && (
                            <div className="text-[11px] text-muted-foreground ml-5 mt-0.5">
                              {sub.companyName}
                            </div>
                          )}
                        </td>

                        <td className="px-5 py-5 align-middle whitespace-nowrap">
                          <div className="space-y-1">
                            <div className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                              <span>{sub.data?.passedCount ?? 0} Passed</span>
                              {Boolean(sub.data?.failedCount) && (
                                <span className="text-amber-600 font-semibold ml-1">
                                  • {sub.data.failedCount} Corrected
                                </span>
                              )}
                            </div>
                            {(() => {
                              const photoCount = getSubmissionPhotoCount(sub)
                              return (
                                <div className={`text-[11px] flex items-center gap-1.5 ${photoCount > 0 ? "text-primary font-medium" : "text-muted-foreground"}`}>
                                  <Camera className={`size-3 ${photoCount > 0 ? "text-primary" : "text-muted-foreground/70"}`} />
                                  <span>{photoCount} Evidence {photoCount === 1 ? "Photo" : "Photos"}</span>
                                </div>
                              )
                            })()}
                          </div>
                        </td>

                        <td className="px-5 py-5 align-middle text-center whitespace-nowrap">
                          {sub.approvalStatus === "approved" && (
                            <Badge className="text-xs h-6 px-2.5 bg-emerald-500/15 text-emerald-700 border-emerald-500/30 font-bold gap-1 shadow-2xs">
                              <CheckCircle2 className="size-3 text-emerald-600" />
                              Approved
                            </Badge>
                          )}
                          {sub.approvalStatus === "revision_requested" && (
                            <Badge className="text-xs h-6 px-2.5 bg-amber-500/15 text-amber-700 border-amber-500/30 font-bold gap-1 shadow-2xs">
                              <AlertTriangle className="size-3 text-amber-600" />
                              Revision Needed
                            </Badge>
                          )}
                          {sub.approvalStatus === "rejected" && (
                            <Badge className="text-xs h-6 px-2.5 bg-rose-500/15 text-rose-700 border-rose-500/30 font-bold gap-1 shadow-2xs">
                              <XCircle className="size-3 text-rose-600" />
                              Rejected
                            </Badge>
                          )}
                          {(!sub.approvalStatus || sub.approvalStatus === "pending_approval") && (
                            <Badge variant="outline" className="text-xs h-6 px-2.5 bg-sky-500/10 text-sky-700 border-sky-500/25 font-semibold gap-1">
                              <Clock className="size-3 text-sky-600" />
                              Pending Review
                            </Badge>
                          )}
                          {sub.isArchived && (
                            <span className="block text-[10px] text-muted-foreground mt-0.5">
                              (Archived)
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-5 align-middle text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2.5 text-xs gap-1.5 text-primary hover:text-primary hover:bg-primary/10 font-medium"
                              onClick={(e) => {
                                e.stopPropagation()
                                onSelectSubmission(sub)
                              }}
                              title="View Signed Compliance PDF"
                            >
                              <Eye className="size-3.5" />
                              View
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={archivingId === sub.id}
                              className={`h-8 px-2.5 text-xs gap-1.5 font-medium ${
                                sub.isArchived
                                  ? "text-primary hover:text-primary hover:bg-primary/10"
                                  : "text-muted-foreground hover:text-amber-600 hover:bg-amber-500/10"
                              }`}
                              onClick={(e) => handleToggleArchive(e, sub)}
                              title={sub.isArchived ? "Restore submission" : "Archive submission"}
                            >
                              {sub.isArchived ? (
                                <>
                                  <ArchiveRestore className="size-3.5" />
                                  Restore
                                </>
                              ) : (
                                <>
                                  <Archive className="size-3.5" />
                                  Archive
                                </>
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2 text-xs text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                              onClick={(e) => handleDeleteSubmission(e, sub)}
                              title="Delete submission permanently"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </GsapPageTransition>
      )}

      {/* Delete Submission Custom Modal Dialog */}
      <DeleteSubmissionDialog
        submission={deletingSubmission}
        open={Boolean(deletingSubmission)}
        isDeleting={isDeletingSubmission}
        onClose={() => setDeletingSubmission(null)}
        onConfirm={handleConfirmDeleteSubmission}
      />
    </div>
  )
}
