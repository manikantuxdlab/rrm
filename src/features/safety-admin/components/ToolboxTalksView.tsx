import * as React from "react"
import { toast } from "sonner"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { GlobalLoader } from "@/components/ui/global-loader"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { DataTablePagination } from "@/components/ui/data-table-global"
import { toolboxAdminService } from "@/services"
import { fetchCompanies } from "@/services/companiesService"
import { MOCK_COMPANIES, TOOLBOX_TRADES_LIST } from "@/data/safetyMockData"
import type { ClientCompany, SubmissionRecord, ToolboxTopic } from "@/types"
import {
  countLiteralWords,
  countSectionsWords,
  deriveLegacyFieldsFromSections,
  formatSectionsToText,
  getEffectiveSections,
  parseSectionsFromText,
} from "@/lib/toolboxTalkParser"
import { ToolboxImportModal } from "./ToolboxImportModal"
import { CompanyMultiSelectDropdown } from "./CompanyMultiSelectDropdown"
import { translateText } from "@/lib/translateText"
import {
  MessageSquareCheck,
  CheckCircle2,
  XCircle,
  FileCheck,
  Eye,
  Users,
  Search,
  Loader2,
  Building2,
  Download,
  LayoutGrid,
  List,
  Plus,
  Edit2,
  Trash2,
  Save,
  MoreVertical,
  UploadCloud,
} from "lucide-react"

interface TopicFormState {
  number: number
  status: "active" | "inactive"
  language: "en" | "es"
  titleEn: string
  titleEs: string
  oshaStandard: string
  trade: string
  durationMinutes: number
  assignedCompanies: string[]
  contentEn: string
  contentEs: string
}

const DEFAULT_FORM_STATE: TopicFormState = {
  number: 1,
  status: "active",
  language: "en",
  titleEn: "",
  titleEs: "",
  oshaStandard: "29 CFR 1926",
  trade: TOOLBOX_TRADES_LIST[0] || "General Contractor",
  durationMinutes: 15,
  assignedCompanies: [],
  contentEn: "",
  contentEs: "",
}

export function ToolboxTalksView({
  onSelectSubmission,
}: {
  onSelectSubmission: (submission: SubmissionRecord) => void
}) {
  const [topics, setTopics] = React.useState<ToolboxTopic[]>([])
  const [submissions, setSubmissions] = React.useState<SubmissionRecord[]>([])
  const [companies, setCompanies] = React.useState<ClientCompany[]>(MOCK_COMPANIES)
  const [isLoading, setIsLoading] = React.useState<boolean>(true)

  const [activeTab, setActiveTab] = React.useState<"library" | "rosters">("library")
  const [searchQuery, setSearchQuery] = React.useState("")
  const [tradeFilter, setTradeFilter] = React.useState<string>("all")
  const [companyFilter, setCompanyFilter] = React.useState<string>("all")

  // Pagination for 525+ library rows
  const [currentPage, setCurrentPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(25)

  // View Mode: Table (default) vs Grid Cards
  const [libraryViewMode, setLibraryViewMode] = React.useState<"table" | "grid">("table")
  const [rostersViewMode, setRostersViewMode] = React.useState<"table" | "grid">("table")

  // Selections
  const [selectedTopicIds, setSelectedTopicIds] = React.useState<string[]>([])
  const [selectedRosterIds, setSelectedRosterIds] = React.useState<string[]>([])
  const [bulkCompanyTarget, setBulkCompanyTarget] = React.useState<string>("")

  // Drawers & Modals
  const [viewingTopic, setViewingTopic] = React.useState<ToolboxTopic | null>(null)
  const [isViewSheetOpen, setIsViewSheetOpen] = React.useState(false)
  const [drawerLang, setDrawerLang] = React.useState<"en" | "es">("en")

  const [formMode, setFormMode] = React.useState<"add" | "edit" | null>(null)
  const [editingTopic, setEditingTopic] = React.useState<ToolboxTopic | null>(null)
  const [formState, setFormState] = React.useState<TopicFormState>(DEFAULT_FORM_STATE)
  const [isSaving, setIsSaving] = React.useState(false)
  const [isTranslating, setIsTranslating] = React.useState(false)
  const autoTranslatedFieldsRef = React.useRef<{ title?: "en" | "es"; content?: "en" | "es" }>({})
  const [isImportOpen, setIsImportOpen] = React.useState(false)

  const fetchAndSetData = React.useCallback(async () => {
    try {
      const [fetchedTopics, fetchedSubmissions, fetchedCompanies] = await Promise.all([
        toolboxAdminService.fetchTopics(),
        toolboxAdminService.fetchToolboxSubmissions(),
        fetchCompanies().catch(() => []),
      ])
      setTopics(fetchedTopics)
      setSubmissions(fetchedSubmissions)
      if (fetchedCompanies && fetchedCompanies.length > 0) {
        setCompanies(fetchedCompanies)
      }
    } catch (err) {
      console.error("[ToolboxTalksView] Load data error:", err)
    } finally {
      setIsLoading(false)
    }
  }, [])

  const loadData = React.useCallback(async () => {
    setIsLoading(true)
    await fetchAndSetData()
  }, [fetchAndSetData])

  React.useEffect(() => {
    let mounted = true
    Promise.all([
      toolboxAdminService.fetchTopics(),
      toolboxAdminService.fetchToolboxSubmissions(),
      fetchCompanies().catch(() => []),
    ])
      .then(([fetchedTopics, fetchedSubmissions, fetchedCompanies]) => {
        if (!mounted) return
        setTopics(fetchedTopics)
        setSubmissions(fetchedSubmissions)
        if (fetchedCompanies && fetchedCompanies.length > 0) {
          setCompanies(fetchedCompanies)
        }
      })
      .catch((err) => {
        console.error("[ToolboxTalksView] Load data error:", err)
      })
      .finally(() => {
        if (mounted) setIsLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [])

  const availableTrades = React.useMemo(() => {
    const merged = new Set<string>(TOOLBOX_TRADES_LIST)
    topics.forEach((t) => {
      if (t.trade?.trim()) merged.add(t.trade.trim())
    })
    return Array.from(merged)
  }, [topics])

  const handleToggleStatus = async (topicId: string, currentStatus?: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    const nextStatus: "active" | "inactive" = currentStatus === "inactive" ? "active" : "inactive"
    setTopics((prev) => prev.map((t) => (t.id === topicId ? { ...t, status: nextStatus } : t)))
    if (viewingTopic?.id === topicId) {
      setViewingTopic((prev) => (prev ? { ...prev, status: nextStatus } : null))
    }

    const ok = await toolboxAdminService.setTopicStatus(topicId, nextStatus)
    if (!ok) {
      toast.error("Failed to update topic status.")
      await loadData()
    }
  }

  const handleOpenView = (topic: ToolboxTopic) => {
    setViewingTopic(topic)
    setDrawerLang(topic.language === "es" ? "es" : "en")
    setIsViewSheetOpen(true)
  }

  const handleOpenEdit = (topic: ToolboxTopic, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    const effectiveSections = getEffectiveSections(topic)
    const formattedContent = formatSectionsToText(effectiveSections)
    const lang: "en" | "es" = topic.language === "es" ? "es" : "en"
    const enVal = topic.titleEn || ""
    const esVal = topic.titleEs && topic.titleEs !== topic.titleEn ? topic.titleEs : (lang === "es" ? topic.titleEs || topic.titleEn || "" : "")
    autoTranslatedFieldsRef.current = {}
    setEditingTopic(topic)
    setFormState({
      number: topic.number,
      status: topic.status === "inactive" ? "inactive" : "active",
      language: lang,
      titleEn: enVal,
      titleEs: esVal,
      oshaStandard: topic.oshaStandard || "29 CFR 1926",
      trade: topic.trade || TOOLBOX_TRADES_LIST[0],
      durationMinutes: topic.durationMinutes || 15,
      assignedCompanies: topic.assignedCompanies || [],
      contentEn: lang === "en" ? formattedContent : "",
      contentEs: lang === "es" ? formattedContent : "",
    })
    setIsViewSheetOpen(false)
    setFormMode("edit")
  }

  const handleOpenAdd = () => {
    const nextNumber = topics.length > 0 ? Math.max(...topics.map((t) => t.number)) + 1 : 1
    autoTranslatedFieldsRef.current = {}
    setEditingTopic(null)
    setFormState({
      ...DEFAULT_FORM_STATE,
      number: nextNumber,
      trade: tradeFilter !== "all" ? tradeFilter : TOOLBOX_TRADES_LIST[0],
      assignedCompanies:
        companyFilter !== "all" && companyFilter !== "global" ? [companyFilter] : [],
    })
    setFormMode("add")
  }

  const handleSwitchFormLanguage = async (nextLang: "en" | "es") => {
    if (nextLang === formState.language || isTranslating) return

    const srcLang = formState.language
    const srcTitle = (srcLang === "es" ? formState.titleEs : formState.titleEn).trim()
    const srcContent = (srcLang === "es" ? formState.contentEs : formState.contentEn).trim()
    const targetTitle = (nextLang === "es" ? formState.titleEs : formState.titleEn).trim()
    const targetContent = (nextLang === "es" ? formState.contentEs : formState.contentEn).trim()

    const shouldTranslateTitle =
      Boolean(srcTitle) && (!targetTitle || targetTitle.toLowerCase() === srcTitle.toLowerCase())
    const shouldTranslateContent =
      Boolean(srcContent) && (!targetContent || targetContent.trim() === srcContent.trim())

    setFormState((prev) => ({ ...prev, language: nextLang }))

    if (!shouldTranslateTitle && !shouldTranslateContent) return

    setIsTranslating(true)
    try {
      const titlePromise = shouldTranslateTitle
        ? translateText(srcTitle, srcLang, nextLang).then((translatedTitle) => {
            autoTranslatedFieldsRef.current.title = nextLang
            setFormState((prev) => ({
              ...prev,
              titleEn: nextLang === "en" ? translatedTitle : prev.titleEn,
              titleEs: nextLang === "es" ? translatedTitle : prev.titleEs,
            }))
          })
        : Promise.resolve()

      const contentPromise = shouldTranslateContent
        ? translateText(srcContent, srcLang, nextLang).then((translatedContent) => {
            autoTranslatedFieldsRef.current.content = nextLang
            setFormState((prev) => ({
              ...prev,
              contentEn: nextLang === "en" ? translatedContent : prev.contentEn,
              contentEs: nextLang === "es" ? translatedContent : prev.contentEs,
            }))
          })
        : Promise.resolve()

      await Promise.all([titlePromise, contentPromise])
    } finally {
      setIsTranslating(false)
    }
  }

  const handleSaveForm = async () => {
    const activeTitle = (formState.language === "es" ? formState.titleEs : formState.titleEn).trim()
    const fallbackTitle = (formState.language === "es" ? formState.titleEn : formState.titleEs).trim()
    const cleanTitle = activeTitle || fallbackTitle
    if (!cleanTitle) {
      toast.warning("Please provide a Topic Title.")
      return
    }
    setIsSaving(true)
    try {
      const activeContent =
        (formState.language === "es"
          ? formState.contentEs || formState.contentEn
          : formState.contentEn || formState.contentEs) || ""
      const sections = parseSectionsFromText(activeContent)
      const derived = deriveLegacyFieldsFromSections(sections)

      const payload: Omit<ToolboxTopic, "id"> = {
        number: Number(formState.number) || 1,
        status: formState.status,
        language: formState.language,
        titleEn: formState.titleEn.trim() || cleanTitle,
        titleEs: formState.titleEs.trim() || cleanTitle,
        oshaStandard: formState.oshaStandard.trim(),
        trade: formState.trade.trim() || TOOLBOX_TRADES_LIST[0],
        durationMinutes: Number(formState.durationMinutes) || 15,
        assignedCompanies: formState.assignedCompanies,
        sections,
        keyHazards: derived.keyHazards,
        discussionPoints: derived.discussionPoints,
        recommendedActionItems: derived.recommendedActionItems,
      }

      if (formMode === "edit" && editingTopic) {
        const success = await toolboxAdminService.updateTopic(editingTopic.id, payload)
        if (success) {
          toast.success(`Updated "${payload.titleEn}".`)
          setFormMode(null)
          await loadData()
        } else {
          toast.error("Failed to update topic in Supabase. Check schema migration.")
        }
      } else {
        const created = await toolboxAdminService.createTopic(payload)
        if (created) {
          toast.success(`Created "${created.titleEn}".`)
          setFormMode(null)
          await loadData()
          handleOpenView(created)
        } else {
          toast.error("Failed to create topic in Supabase. Check schema migration.")
        }
      }
    } finally {
      setIsSaving(false)
    }
  }

  const handleDeleteTopic = async (topicId: string, topicName: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    if (!confirm(`Are you sure you want to delete "${topicName}" from Supabase?`)) return
    setIsLoading(true)
    const success = await toolboxAdminService.deleteTopic(topicId)
    if (success) {
      toast.success("Topic deleted.")
      setIsViewSheetOpen(false)
      setSelectedTopicIds((prev) => prev.filter((id) => id !== topicId))
      await loadData()
    } else {
      toast.error("Failed to delete topic from Supabase.")
      setIsLoading(false)
    }
  }

  const handleBulkImport = async (imported: Omit<ToolboxTopic, "id">[], mode: "append" | "replace") => {
    const res = await toolboxAdminService.bulkImportTopics(imported, mode)
    if (res.ok) {
      toast.success(`Imported ${res.count} toolbox topics to Supabase!`)
      setSelectedTopicIds([])
      await loadData()
    } else {
      toast.error(res.error || "Bulk import failed. Ensure toolbox_topics schema is updated.")
    }
  }

  const handleBulkAssignCompany = async (companiesToAssign: string[]) => {
    if (!selectedTopicIds.length) return
    const ok = await toolboxAdminService.assignTopicsToCompanies(selectedTopicIds, companiesToAssign)
    if (ok) {
      toast.success(
        companiesToAssign.length > 0
          ? `Assigned ${selectedTopicIds.length} topics to ${companiesToAssign.join(", ")}.`
          : `Assigned ${selectedTopicIds.length} topics to All Companies.`
      )
      setSelectedTopicIds([])
      await loadData()
    } else {
      toast.error("Failed to update company assignments.")
    }
  }

  const handleBulkStatus = async (status: "active" | "inactive") => {
    if (!selectedTopicIds.length) return
    const ok = await toolboxAdminService.bulkSetTopicsStatus(selectedTopicIds, status)
    if (ok) {
      toast.success(`Updated ${selectedTopicIds.length} topics to ${status}.`)
      setSelectedTopicIds([])
      await loadData()
    } else {
      toast.error("Bulk status update failed.")
    }
  }

  const handleBulkDelete = async () => {
    if (!selectedTopicIds.length) return
    if (!confirm(`Delete ${selectedTopicIds.length} selected toolbox topics?`)) return
    const ok = await toolboxAdminService.bulkDeleteTopics(selectedTopicIds)
    if (ok) {
      toast.success(`Deleted ${selectedTopicIds.length} topics.`)
      setSelectedTopicIds([])
      await loadData()
    } else {
      toast.error("Bulk delete failed.")
    }
  }

  const filteredTopics = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return topics.filter((t) => {
      const matchesTrade = tradeFilter === "all" || t.trade === tradeFilter
      const assigned = t.assignedCompanies || []
      const matchesCompany =
        companyFilter === "all"
          ? true
          : companyFilter === "global"
            ? assigned.length === 0
            : assigned.includes(companyFilter)

      const matchesSearch =
        !q ||
        t.titleEn?.toLowerCase().includes(q) ||
        t.titleEs?.toLowerCase().includes(q) ||
        t.trade?.toLowerCase().includes(q) ||
        t.oshaStandard?.toLowerCase().includes(q) ||
        assigned.some((c) => c.toLowerCase().includes(q)) ||
        t.number.toString().includes(q)

      return matchesTrade && matchesCompany && matchesSearch
    })
  }, [topics, searchQuery, tradeFilter, companyFilter])

  const paginatedTopics = React.useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredTopics.slice(start, start + pageSize)
  }, [filteredTopics, currentPage, pageSize])

  const filteredSubmissions = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return submissions.filter(
      (s) =>
        !q ||
        s.title.toLowerCase().includes(q) ||
        s.jobSiteName?.toLowerCase().includes(q) ||
        s.foremanName?.toLowerCase().includes(q) ||
        s.companyName?.toLowerCase().includes(q)
    )
  }, [submissions, searchQuery])

  const activeFormContent =
    formState.language === "es" ? formState.contentEs : formState.contentEn

  const formWordCount = React.useMemo(
    () => countLiteralWords(activeFormContent),
    [activeFormContent]
  )

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/60 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <MessageSquareCheck className="size-5" />
            </div>
            <h2 className="text-xl font-bold text-foreground">
              Toolbox Safety Talks &amp; Field Rosters
            </h2>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Multi-Trade OSHA Curriculum ({topics.length} Topics) • Company Assignments • Signed Field Rosters
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-xl border border-border bg-muted/60 p-1 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("library")}
              className={`px-3.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                activeTab === "library"
                  ? "bg-card text-foreground shadow-xs border border-border/70"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Curriculum Library
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("rosters")}
              className={`px-3.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                activeTab === "rosters"
                  ? "bg-card text-foreground shadow-xs border border-border/70"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Signed Field Rosters
            </button>
          </div>

          {activeTab === "library" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setIsImportOpen(true)}
              className="text-xs h-8.5 rounded-xl gap-1.5 font-semibold cursor-pointer"
            >
              <UploadCloud className="size-3.5 text-primary" />
              Import Library
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <GlobalLoader
          label="Syncing data with Supabase..."
          sublabel="Loading topics and signed field records"
        />
      ) : activeTab === "library" ? (
        <div className="space-y-4">
          {/* Controls Bar: Search + Trade Filter + Company Filter + View Toggle */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[210px] max-w-sm">
                <Search className="size-3.5 absolute left-3 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Search topics by title, trade, company, OSHA..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setCurrentPage(1)
                  }}
                  className="pl-9 h-9 text-xs rounded-xl"
                />
              </div>

              <select
                value={tradeFilter}
                onChange={(e) => {
                  setTradeFilter(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-9 px-3 rounded-xl border border-input bg-background text-xs font-medium max-w-[230px]"
              >
                <option value="all">All Trades ({availableTrades.length})</option>
                {availableTrades.map((trade) => (
                  <option key={trade} value={trade}>
                    {trade}
                  </option>
                ))}
              </select>

              <select
                value={companyFilter}
                onChange={(e) => {
                  setCompanyFilter(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-9 px-3 rounded-xl border border-input bg-background text-xs font-medium max-w-[230px]"
              >
                <option value="all">All Companies (Filter)</option>
                <option value="global">Unassigned (All Companies)</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
              <div className="text-xs text-muted-foreground whitespace-nowrap">
                Showing <strong className="text-foreground">{filteredTopics.length}</strong> topics
              </div>

              <div className="inline-flex rounded-xl border border-border bg-muted/60 p-0.5 text-xs shrink-0">
                <button
                  type="button"
                  title="Table View"
                  aria-label="Table View"
                  onClick={() => setLibraryViewMode("table")}
                  className={`flex items-center justify-center p-1.5 rounded-lg transition-all cursor-pointer ${
                    libraryViewMode === "table"
                      ? "bg-card text-foreground shadow-xs border border-border/80"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <List className="size-3.5" />
                </button>
                <button
                  type="button"
                  title="Card View"
                  aria-label="Card View"
                  onClick={() => setLibraryViewMode("grid")}
                  className={`flex items-center justify-center p-1.5 rounded-lg transition-all cursor-pointer ${
                    libraryViewMode === "grid"
                      ? "bg-card text-foreground shadow-xs border border-border/80"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <LayoutGrid className="size-3.5" />
                </button>
              </div>

              <Button
                size="sm"
                onClick={handleOpenAdd}
                className="text-xs h-8.5 rounded-xl gap-1.5 bg-primary text-white font-bold cursor-pointer shadow-xs shrink-0"
              >
                <Plus className="size-3.5" />
                Add Topic
              </Button>
            </div>
          </div>

          {/* Bulk Action Bar */}
          {selectedTopicIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl border border-primary/30 bg-primary/5 text-xs">
              <div className="font-bold text-foreground">
                {selectedTopicIds.length} topic{selectedTopicIds.length === 1 ? "" : "s"} selected
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={bulkCompanyTarget}
                  onChange={(e) => setBulkCompanyTarget(e.target.value)}
                  className="h-8 px-2.5 rounded-lg border border-input bg-background text-xs max-w-[200px]"
                >
                  <option value="">Choose company to assign...</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={!bulkCompanyTarget}
                  onClick={() => handleBulkAssignCompany([bulkCompanyTarget])}
                  className="h-8 px-2.5 text-xs cursor-pointer"
                >
                  Assign Company
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => handleBulkAssignCompany([])}
                  className="h-8 px-2.5 text-xs cursor-pointer"
                >
                  Assign All Companies
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => handleBulkStatus("active")}
                  className="h-8 px-2.5 text-xs cursor-pointer"
                >
                  Set Active
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => handleBulkStatus("inactive")}
                  className="h-8 px-2.5 text-xs cursor-pointer"
                >
                  Set Inactive
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={handleBulkDelete}
                  className="h-8 px-2.5 text-xs text-destructive border-destructive/30 hover:bg-destructive/10 cursor-pointer"
                >
                  Delete
                </Button>
              </div>
            </div>
          )}

          {filteredTopics.length === 0 ? (
            <div className="p-12 rounded-3xl border border-dashed border-border text-center space-y-3 bg-muted/20">
              <p className="text-sm font-bold text-foreground">No Topics Found</p>
              <p className="text-xs text-muted-foreground">
                Try clearing your filters or import topics via the Import Library button.
              </p>
            </div>
          ) : libraryViewMode === "table" ? (
            <div className="space-y-3">
              <div className="rounded-2xl border border-border/80 bg-card overflow-hidden shadow-2xs">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead className="w-9 px-2 py-2 text-center">
                        <Checkbox
                          checked={
                            paginatedTopics.length > 0 &&
                            paginatedTopics.every((t) => selectedTopicIds.includes(t.id))
                          }
                          onCheckedChange={(checked) => {
                            const pageIds = paginatedTopics.map((t) => t.id)
                            if (checked) {
                              setSelectedTopicIds(Array.from(new Set([...selectedTopicIds, ...pageIds])))
                            } else {
                              const pageSet = new Set(pageIds)
                              setSelectedTopicIds(selectedTopicIds.filter((id) => !pageSet.has(id)))
                            }
                          }}
                          aria-label="Select visible topics"
                          className="size-3.5 mx-auto"
                        />
                      </TableHead>
                      <TableHead className="w-[80px] font-bold">Topic #</TableHead>
                      <TableHead className="font-bold">Topic Title</TableHead>
                      <TableHead className="font-bold">Trade Division</TableHead>
                      <TableHead className="font-bold">Company Assignment</TableHead>
                      <TableHead className="font-bold">OSHA / Words</TableHead>
                      <TableHead className="font-bold">Status</TableHead>
                      <TableHead className="text-right font-bold w-[90px]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedTopics.map((topic) => {
                      const assigned = topic.assignedCompanies || []
                      const words = countSectionsWords(getEffectiveSections(topic))

                      return (
                        <TableRow
                          key={topic.id}
                          onClick={() => handleOpenView(topic)}
                          className={`hover:bg-muted/30 transition-colors cursor-pointer group ${
                            selectedTopicIds.includes(topic.id) ? "bg-primary/5" : ""
                          }`}
                        >
                          <TableCell
                            className="w-9 px-2 py-2 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Checkbox
                              checked={selectedTopicIds.includes(topic.id)}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedTopicIds([...selectedTopicIds, topic.id])
                                } else {
                                  setSelectedTopicIds(selectedTopicIds.filter((id) => id !== topic.id))
                                }
                              }}
                              aria-label={`Select topic ${topic.titleEn}`}
                              className="size-3.5 mx-auto"
                            />
                          </TableCell>

                          <TableCell>
                            <span className="inline-flex size-7 rounded-lg bg-primary/10 text-primary font-mono font-bold text-xs items-center justify-center">
                              {topic.number < 10 ? `0${topic.number}` : topic.number}
                            </span>
                          </TableCell>

                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-xs text-foreground group-hover:text-primary transition-colors leading-snug">
                                {topic.language === "es" ? (topic.titleEs || topic.titleEn) : topic.titleEn}
                              </span>
                              {topic.language === "es" && (
                                <Badge variant="outline" className="text-[9px] font-mono px-1.5 py-0 border-amber-500/35 text-amber-700 dark:text-amber-300 bg-amber-500/10 shrink-0">
                                  ES
                                </Badge>
                              )}
                            </div>
                            {topic.language !== "es" && topic.titleEs && topic.titleEs !== topic.titleEn && (
                              <div className="text-[11px] text-muted-foreground italic truncate max-w-md mt-0.5">
                                {topic.titleEs}
                              </div>
                            )}
                          </TableCell>

                          <TableCell>
                            <span className="text-xs text-foreground font-medium">
                              {topic.trade || "General Contractor"}
                            </span>
                          </TableCell>

                          <TableCell>
                            {assigned.length === 0 ? (
                              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                All Companies
                              </Badge>
                            ) : (
                              <div className="flex flex-wrap gap-1 max-w-[200px]">
                                {assigned.slice(0, 2).map((comp) => (
                                  <Badge
                                    key={comp}
                                    variant="outline"
                                    className="text-[10px] bg-primary/5 text-primary border-primary/25 truncate max-w-[175px]"
                                    title={comp}
                                  >
                                    {comp}
                                  </Badge>
                                ))}
                                {assigned.length > 2 && (
                                  <Badge variant="secondary" className="text-[10px]">
                                    +{assigned.length - 2}
                                  </Badge>
                                )}
                              </div>
                            )}
                          </TableCell>

                          <TableCell>
                            <div className="flex flex-col gap-0.5">
                              <span className="font-mono text-[10.5px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-md w-fit">
                                {topic.oshaStandard?.split("(")[0]?.trim() || "OSHA 1926"}
                              </span>
                              <span className="text-[10px] text-muted-foreground font-mono">
                                {words} words • {topic.durationMinutes || 15}m
                              </span>
                            </div>
                          </TableCell>

                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={(e) => handleToggleStatus(topic.id, topic.status, e)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold transition-all cursor-pointer border ${
                                topic.status !== "inactive"
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25"
                                  : "bg-muted/70 text-muted-foreground border-border/80 hover:bg-muted"
                              }`}
                            >
                              <span
                                className={`size-1.5 rounded-full ${
                                  topic.status !== "inactive" ? "bg-emerald-500" : "bg-muted-foreground/60"
                                }`}
                              />
                              <span>{topic.status !== "inactive" ? "Active" : "Inactive"}</span>
                            </button>
                          </TableCell>

                          <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    className="size-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
                                  >
                                    <MoreVertical className="size-4" />
                                    <span className="sr-only">Open Actions Menu</span>
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-44 text-xs rounded-xl p-1 shadow-lg border-border">
                                  <DropdownMenuItem
                                    onClick={() => handleOpenView(topic)}
                                    className="flex items-center gap-2 cursor-pointer font-medium py-1.5"
                                  >
                                    <Eye className="size-3.5 text-muted-foreground" />
                                    <span>View Details</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={(e) => handleOpenEdit(topic, e)}
                                    className="flex items-center gap-2 cursor-pointer font-medium text-primary py-1.5"
                                  >
                                    <Edit2 className="size-3.5" />
                                    <span>Edit / Assign</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={(e) => handleToggleStatus(topic.id, topic.status, e)}
                                    className="flex items-center gap-2 cursor-pointer font-medium text-foreground py-1.5"
                                  >
                                    {topic.status !== "inactive" ? (
                                      <>
                                        <XCircle className="size-3.5 text-muted-foreground" />
                                        <span>Set Inactive</span>
                                      </>
                                    ) : (
                                      <>
                                        <CheckCircle2 className="size-3.5 text-emerald-600" />
                                        <span>Set Active</span>
                                      </>
                                    )}
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator className="my-1" />
                                  <DropdownMenuItem
                                    onClick={(e) => handleDeleteTopic(topic.id, topic.titleEn, e)}
                                    className="flex items-center gap-2 cursor-pointer font-medium text-destructive focus:text-destructive py-1.5"
                                  >
                                    <Trash2 className="size-3.5" />
                                    <span>Delete</span>
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>

              <DataTablePagination
                currentPage={currentPage}
                pageSize={pageSize}
                totalItems={filteredTopics.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={(size) => {
                  setPageSize(size)
                  setCurrentPage(1)
                }}
                pageSizeOptions={[25, 50, 100]}
                itemLabel="topics"
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {paginatedTopics.map((topic) => {
                  const assigned = topic.assignedCompanies || []
                  return (
                    <Card
                      key={topic.id}
                      onClick={() => handleOpenView(topic)}
                      className="group border-border/80 bg-card hover:border-primary/40 hover:shadow-xs transition-all flex flex-col justify-between cursor-pointer"
                    >
                      <CardHeader className="pb-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <Badge variant="outline" className="text-[10px] font-bold bg-primary/10 text-primary border-primary/20">
                            Topic #{topic.number}
                          </Badge>
                          <button
                            type="button"
                            onClick={(e) => handleToggleStatus(topic.id, topic.status, e)}
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold transition-all cursor-pointer border ${
                              topic.status !== "inactive"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 hover:bg-emerald-500/25"
                                : "bg-muted/70 text-muted-foreground border-border/80 hover:bg-muted"
                            }`}
                          >
                            <span
                              className={`size-1.5 rounded-full ${
                                topic.status !== "inactive" ? "bg-emerald-500" : "bg-muted-foreground/60"
                              }`}
                            />
                            <span>{topic.status !== "inactive" ? "Active" : "Inactive"}</span>
                          </button>
                        </div>

                        <CardTitle className="text-sm font-bold text-foreground group-hover:text-primary transition-colors leading-snug flex items-center justify-between gap-2">
                          <span>{topic.language === "es" ? (topic.titleEs || topic.titleEn) : topic.titleEn}</span>
                          {topic.language === "es" && (
                            <Badge variant="outline" className="text-[9px] font-mono px-1.5 py-0 border-amber-500/35 text-amber-700 dark:text-amber-300 bg-amber-500/10 shrink-0">
                              ES
                            </Badge>
                          )}
                        </CardTitle>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/50 text-[10.5px] text-muted-foreground">
                          <span className="font-mono text-primary bg-primary/10 px-1.5 py-0.5 rounded font-semibold">
                            {topic.oshaStandard?.split("(")[0]?.trim() || "OSHA"}
                          </span>
                          <span>•</span>
                          <span>{topic.trade}</span>
                          <span>•</span>
                          <span>{assigned.length === 0 ? "All Companies" : `${assigned.length} Co.`}</span>
                        </div>
                      </CardHeader>

                      <CardFooter className="pt-2 border-t border-border/60 flex items-center justify-between" onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => handleOpenView(topic)}
                          className="text-xs text-muted-foreground hover:text-foreground gap-1 h-7"
                        >
                          <Eye className="size-3" /> View
                        </Button>

                        <div className="flex items-center gap-1">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={(e) => handleOpenEdit(topic, e)}
                            className="text-xs border-primary/30 text-primary hover:bg-primary/10 h-7 px-2 gap-1"
                          >
                            <Edit2 className="size-3" /> Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={(e) => handleDeleteTopic(topic.id, topic.titleEn, e)}
                            className="text-xs border-destructive/30 text-destructive hover:bg-destructive/10 h-7 px-2"
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        </div>
                      </CardFooter>
                    </Card>
                  )
                })}
              </div>

              <DataTablePagination
                currentPage={currentPage}
                pageSize={pageSize}
                totalItems={filteredTopics.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={(size) => {
                  setPageSize(size)
                  setCurrentPage(1)
                }}
                pageSizeOptions={[12, 24, 48]}
                itemLabel="topics"
              />
            </div>
          )}
        </div>
      ) : (
        /* TAB 2: SIGNED FIELD ROSTERS */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="size-3.5 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                placeholder="Search by topic, jobsite, foreman..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9 text-xs rounded-xl"
              />
            </div>

            <div className="flex items-center gap-3">
              <div className="text-xs text-muted-foreground">
                Showing <strong className="text-foreground">{filteredSubmissions.length}</strong> signed records
              </div>

              <div className="inline-flex rounded-xl border border-border bg-muted/60 p-0.5 text-xs">
                <button
                  type="button"
                  title="Table View"
                  aria-label="Table View"
                  onClick={() => setRostersViewMode("table")}
                  className={`flex items-center justify-center p-1.5 rounded-lg transition-all cursor-pointer ${
                    rostersViewMode === "table"
                      ? "bg-card text-foreground shadow-xs border border-border/80"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <List className="size-3.5" />
                </button>
                <button
                  type="button"
                  title="Card View"
                  aria-label="Card View"
                  onClick={() => setRostersViewMode("grid")}
                  className={`flex items-center justify-center p-1.5 rounded-lg transition-all cursor-pointer ${
                    rostersViewMode === "grid"
                      ? "bg-card text-foreground shadow-xs border border-border/80"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <LayoutGrid className="size-3.5" />
                </button>
              </div>
            </div>
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="p-12 rounded-3xl border border-dashed border-border text-center space-y-3 bg-muted/20">
              <div className="size-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                <FileCheck className="size-6" />
              </div>
              <h4 className="text-sm font-bold text-foreground">No Field Talk Rosters Yet</h4>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                When a foreman conducts a Weekly Safety Talk on the mobile app and collects worker signatures, it will appear here in real-time.
              </p>
            </div>
          ) : rostersViewMode === "table" ? (
            <div className="rounded-2xl border border-border/80 bg-card overflow-hidden shadow-2xs">
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    <TableHead className="w-9 px-2 py-2 text-center">
                      <Checkbox
                        checked={
                          filteredSubmissions.length > 0 &&
                          filteredSubmissions.every((s) => selectedRosterIds.includes(s.id))
                        }
                        onCheckedChange={(checked) => {
                          if (checked) {
                            const currentIds = filteredSubmissions.map((s) => s.id)
                            setSelectedRosterIds(Array.from(new Set([...selectedRosterIds, ...currentIds])))
                          } else {
                            const currentIds = new Set(filteredSubmissions.map((s) => s.id))
                            setSelectedRosterIds(selectedRosterIds.filter((id) => !currentIds.has(id)))
                          }
                        }}
                        aria-label="Select all rosters"
                        className="size-3.5 mx-auto"
                      />
                    </TableHead>
                    <TableHead className="w-[85px] font-bold">Topic #</TableHead>
                    <TableHead className="font-bold">Topic &amp; Module Title</TableHead>
                    <TableHead className="font-bold">Jobsite &amp; Project</TableHead>
                    <TableHead className="font-bold">Foreman / Lead</TableHead>
                    <TableHead className="font-bold">Attending Crew</TableHead>
                    <TableHead className="font-bold">Timestamp</TableHead>
                    <TableHead className="font-bold text-center w-[100px]">Audit Status</TableHead>
                    <TableHead className="text-right font-bold w-[70px]">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSubmissions.map((sub) => {
                    const attendees: string[] = sub.data?.attendees || []
                    const attendeesCount = sub.data?.attendeesCount || attendees.length
                    const loggedTimestamp = sub.data?.formattedTimestamp || sub.timestamp
                    const documentUrl = sub.data?.documentUrl

                    return (
                      <TableRow
                        key={sub.id}
                        className={`hover:bg-muted/30 transition-colors ${
                          selectedRosterIds.includes(sub.id) ? "bg-primary/5" : ""
                        }`}
                      >
                        <TableCell className="w-9 px-2 py-2 text-center" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={selectedRosterIds.includes(sub.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedRosterIds([...selectedRosterIds, sub.id])
                              } else {
                                setSelectedRosterIds(selectedRosterIds.filter((id) => id !== sub.id))
                              }
                            }}
                            aria-label={`Select roster ${sub.title}`}
                            className="size-3.5 mx-auto"
                          />
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className="font-mono text-[10px] font-bold bg-primary/10 text-primary border-primary/25"
                          >
                            {sub.data?.topicNumber ? `Topic #${sub.data.topicNumber}` : "#17"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="font-bold text-xs text-foreground leading-snug">{sub.title}</div>
                          {sub.data?.notes && (
                            <div className="text-[10.5px] text-muted-foreground italic truncate max-w-xs mt-0.5">
                              "{sub.data.notes}"
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                            <Building2 className="size-3.5 text-primary shrink-0" />
                            <span className="truncate max-w-[180px]">{sub.jobSiteName || "Jobsite"}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs font-semibold text-foreground">
                            {sub.foremanName || "Site Foreman"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="secondary" className="text-[10px] font-bold px-1.5 py-0 h-4.5 shrink-0">
                              <Users className="size-3 mr-1 text-primary" />
                              {attendeesCount} Present
                            </Badge>
                            {attendees.length > 0 && (
                              <span className="text-[10px] text-muted-foreground truncate max-w-[160px]" title={attendees.join(", ")}>
                                {attendees.join(", ")}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-[11px] font-mono text-muted-foreground whitespace-nowrap">
                            {loggedTimestamp}
                          </span>
                        </TableCell>
                        <TableCell className="text-center">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full whitespace-nowrap">
                            <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>Verified</span>
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-foreground cursor-pointer">
                                  <MoreVertical className="size-4" />
                                  <span className="sr-only">Actions</span>
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-44">
                                <DropdownMenuItem onClick={() => onSelectSubmission(sub)} className="cursor-pointer gap-2 text-xs">
                                  <Eye className="size-3.5 text-muted-foreground" />
                                  <span>View Audit Details</span>
                                </DropdownMenuItem>
                                {documentUrl ? (
                                  <DropdownMenuItem asChild>
                                    <a
                                      href={documentUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="cursor-pointer gap-2 text-xs font-semibold text-primary flex items-center"
                                    >
                                      <Download className="size-3.5" />
                                      <span>Download Signed PDF</span>
                                    </a>
                                  </DropdownMenuItem>
                                ) : (
                                  <DropdownMenuItem
                                    onClick={() => onSelectSubmission(sub)}
                                    className="cursor-pointer gap-2 text-xs font-semibold text-primary"
                                  >
                                    <Download className="size-3.5" />
                                    <span>Download Signed PDF</span>
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSubmissions.map((sub) => {
                const attendees: string[] = sub.data?.attendees || []
                const attendeesCount = sub.data?.attendeesCount || attendees.length
                const loggedTimestamp = sub.data?.formattedTimestamp || sub.timestamp
                const documentUrl = sub.data?.documentUrl

                return (
                  <Card key={sub.id} className="group border-border/80 bg-card hover:border-primary/40 hover:shadow-xs transition-all flex flex-col justify-between">
                    <CardHeader className="pb-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <Badge variant="outline" className="text-[10px] font-bold bg-primary/10 text-primary border-primary/20">
                          {sub.data?.topicNumber ? `Topic #${sub.data.topicNumber}` : "Safety Talk"}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] font-mono text-emerald-700 bg-emerald-500/10 border-emerald-500/25 gap-1">
                          <CheckCircle2 className="size-3" /> Signed &amp; Verified
                        </Badge>
                      </div>
                      <CardTitle className="text-sm font-bold text-foreground leading-snug">{sub.title}</CardTitle>
                      <div className="space-y-1 text-xs text-muted-foreground">
                        <div className="flex items-center gap-1.5 font-medium text-foreground">
                          <Building2 className="size-3.5 text-primary shrink-0" />
                          <span className="truncate">{sub.jobSiteName || "Jobsite"}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-border/60">
                          <span>Foreman: <strong className="text-foreground">{sub.foremanName || "Foreman"}</strong></span>
                          <span className="font-mono text-muted-foreground">{loggedTimestamp}</span>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-0">
                      <div className="rounded-xl bg-muted/40 p-2.5 border border-border/60 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-foreground flex items-center gap-1">
                            <Users className="size-3 text-primary" /> Present Crew:
                          </span>
                          <Badge variant="secondary" className="text-[9.5px] px-1.5 py-0 h-4">
                            {attendeesCount} Workers
                          </Badge>
                        </div>
                        {attendees.length > 0 ? (
                          <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto pt-0.5">
                            {attendees.map((name, i) => (
                              <span key={i} className="text-[10px] bg-background border border-border/70 px-1.5 py-0.5 rounded-md font-medium text-foreground">
                                {name}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[10px] text-muted-foreground italic">No individual worker names recorded.</p>
                        )}
                      </div>
                    </CardContent>
                    <CardFooter className="pt-2 border-t border-border/60 flex items-center justify-between gap-2">
                      <Button variant="ghost" size="xs" onClick={() => onSelectSubmission(sub)} className="text-xs text-muted-foreground hover:text-foreground gap-1">
                        <Eye className="size-3.5" /> Details
                      </Button>
                      {documentUrl ? (
                        <a
                          href={documentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-bold bg-primary text-white hover:bg-primary/90 px-3 py-1.5 rounded-lg transition-colors shadow-2xs"
                        >
                          <Download className="size-3" />
                          View Signed Report
                        </a>
                      ) : (
                        <Button variant="outline" size="xs" onClick={() => onSelectSubmission(sub)} className="text-xs gap-1 border-primary/30 text-primary">
                          <Download className="size-3" /> Report
                        </Button>
                      )}
                    </CardFooter>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* 1. VIEW TOPIC DETAILS SHEET */}
      <Sheet open={isViewSheetOpen} onOpenChange={setIsViewSheetOpen}>
        <SheetContent side="right" className="sm:max-w-xl w-full flex flex-col p-0">
          {viewingTopic && (
            <>
              <SheetHeader className="p-6 pb-4 border-b border-border/60">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <Badge variant="default" className="text-[10px]">
                        Topic #{viewingTopic.number} ({topics.length} total)
                      </Badge>
                      <button
                        type="button"
                        onClick={(e) => handleToggleStatus(viewingTopic.id, viewingTopic.status, e)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold transition-all cursor-pointer border ${
                          viewingTopic.status !== "inactive"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                            : "bg-muted/70 text-muted-foreground border-border/80"
                        }`}
                      >
                        <span className={`size-1.5 rounded-full ${viewingTopic.status !== "inactive" ? "bg-emerald-500" : "bg-muted-foreground/60"}`} />
                        <span>{viewingTopic.status !== "inactive" ? "Active" : "Inactive"}</span>
                      </button>
                      <span className="text-xs font-mono text-muted-foreground">
                        {viewingTopic.oshaStandard}
                      </span>
                    </div>
                    <SheetTitle className="text-base font-bold text-foreground leading-snug">
                      {drawerLang === "es" ? viewingTopic.titleEs : viewingTopic.titleEn}
                    </SheetTitle>
                    <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                      {viewingTopic.durationMinutes || 15}-Min Safety Briefing • {viewingTopic.trade} •{" "}
                      {countSectionsWords(getEffectiveSections(viewingTopic))} words
                    </SheetDescription>
                  </div>

                  <div className="inline-flex rounded-lg border border-border bg-muted p-0.5 text-xs shrink-0">
                    <button
                      type="button"
                      onClick={() => setDrawerLang("en")}
                      className={`px-2 py-0.5 rounded font-bold transition-all ${
                        drawerLang === "en" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground"
                      }`}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerLang("es")}
                      className={`px-2 py-0.5 rounded font-bold transition-all ${
                        drawerLang === "es" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground"
                      }`}
                    >
                      ES
                    </button>
                  </div>
                </div>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
                <div className="p-3 rounded-xl border border-border/70 bg-muted/20 space-y-1.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                    Assigned Companies
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {!viewingTopic.assignedCompanies?.length ? (
                      <Badge variant="outline" className="text-[10.5px]">
                        All Companies
                      </Badge>
                    ) : (
                      viewingTopic.assignedCompanies.map((c) => (
                        <Badge key={c} variant="outline" className="text-[10.5px] bg-primary/5 text-primary border-primary/25">
                          {c}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>

                {getEffectiveSections(viewingTopic).map((sec, idx) => (
                  <div key={idx} className="rounded-xl border border-border/70 bg-card p-3.5 space-y-1.5">
                    <h5 className="text-xs font-bold text-foreground">{sec.heading}</h5>
                    <ul className="list-disc list-inside space-y-1 text-xs text-muted-foreground leading-relaxed">
                      {sec.bullets.map((b, bIdx) => (
                        <li key={bIdx} className="text-foreground/90">{b}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <SheetFooter className="p-4 border-t border-border/60 flex sm:flex-row items-center justify-between gap-2 bg-muted/20">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDeleteTopic(viewingTopic.id, viewingTopic.titleEn)}
                  className="text-xs text-destructive border-destructive/30 hover:bg-destructive/10 rounded-xl"
                >
                  <Trash2 className="size-3.5 mr-1" /> Delete
                </Button>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setIsViewSheetOpen(false)} className="text-xs rounded-xl">
                    Close
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => handleOpenEdit(viewingTopic)}
                    className="text-xs bg-primary text-white font-bold gap-1 rounded-xl shadow-xs"
                  >
                    <Edit2 className="size-3.5" /> Edit / Assign
                  </Button>
                </div>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* 2. SHARED ADD / EDIT TOPIC SHEET */}
      <Sheet open={formMode !== null} onOpenChange={(open) => !open && setFormMode(null)}>
        <SheetContent side="right" className="sm:max-w-xl md:max-w-2xl w-full flex flex-col p-0">
          <SheetHeader className="p-6 pb-4 border-b border-border/60">
            <div className="flex items-center gap-2 text-primary">
              {formMode === "edit" ? <Edit2 className="size-4" /> : <Plus className="size-4" />}
              <SheetTitle className="text-base font-bold">
                {formMode === "edit" ? `Edit Topic #${formState.number}` : "Add New Safety Topic"}
              </SheetTitle>
            </div>
            <SheetDescription className="text-xs text-muted-foreground">
              Configure trade, company assignments, and structured bullet-point content in Supabase.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="font-bold text-foreground text-xs block mb-1.5">Topic Number:</label>
                <Input
                  type="number"
                  value={formState.number}
                  onChange={(e) => setFormState((p) => ({ ...p, number: Number(e.target.value) }))}
                  className="h-10 text-xs rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-foreground text-xs block mb-1.5">Status:</label>
                <select
                  value={formState.status}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, status: e.target.value as "active" | "inactive" }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs font-semibold"
                >
                  <option value="active">Active (Visible)</option>
                  <option value="inactive">Inactive (Hidden)</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-foreground text-xs block mb-1.5">Duration (Min):</label>
                <Input
                  type="number"
                  value={formState.durationMinutes}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, durationMinutes: Number(e.target.value) }))
                  }
                  className="h-10 text-xs rounded-xl"
                />
              </div>
            </div>

            {/* Single Topic Title + Language Toggle */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-bold text-foreground text-xs">
                  Topic Title:
                </label>

                <div className="inline-flex items-center gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                    {isTranslating && <Loader2 className="size-3 animate-spin text-primary" />}
                    Language:
                  </span>
                  <div
                    role="group"
                    aria-label="Topic Language"
                    className="inline-flex rounded-lg border border-border bg-muted/60 p-0.5 text-[11px]"
                  >
                    <button
                      type="button"
                      disabled={isTranslating}
                      onClick={() => handleSwitchFormLanguage("en")}
                      className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer disabled:opacity-70 ${
                        formState.language === "en"
                          ? "bg-primary text-primary-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      disabled={isTranslating}
                      onClick={() => handleSwitchFormLanguage("es")}
                      className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer disabled:opacity-70 ${
                        formState.language === "es"
                          ? "bg-primary text-primary-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Spanish
                    </button>
                  </div>
                </div>
              </div>

              <Input
                disabled={isTranslating}
                placeholder={
                  formState.language === "es"
                    ? "e.g. Prevención de Quemaduras por Cemento"
                    : "e.g. Cement Burn Prevention"
                }
                value={formState.language === "es" ? formState.titleEs : formState.titleEn}
                onChange={(e) => {
                  const val = e.target.value
                  const curLang = formState.language
                  const otherLang: "en" | "es" = curLang === "es" ? "en" : "es"
                  if (autoTranslatedFieldsRef.current.title === curLang) {
                    autoTranslatedFieldsRef.current.title = undefined
                  }
                  const clearAutoOther = autoTranslatedFieldsRef.current.title === otherLang
                  if (clearAutoOther) {
                    autoTranslatedFieldsRef.current.title = undefined
                  }
                  setFormState((p) => ({
                    ...p,
                    titleEn:
                      curLang === "en" ? val : clearAutoOther ? "" : p.titleEn,
                    titleEs:
                      curLang === "es" ? val : clearAutoOther ? "" : p.titleEs,
                  }))
                }}
                className="h-10 text-xs rounded-xl font-medium"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-bold text-foreground text-xs block mb-1.5">Trade Division:</label>
                <select
                  value={formState.trade}
                  onChange={(e) => setFormState((p) => ({ ...p, trade: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs font-medium"
                >
                  {availableTrades.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-foreground text-xs block mb-1.5">OSHA Standard:</label>
                <Input
                  placeholder="29 CFR 1926"
                  value={formState.oshaStandard}
                  onChange={(e) => setFormState((p) => ({ ...p, oshaStandard: e.target.value }))}
                  className="h-10 text-xs rounded-xl font-mono"
                />
              </div>
            </div>

            {/* Assign by Company */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-bold text-foreground text-xs">
                  Assign to Companies
                </label>
                {formState.assignedCompanies.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFormState((p) => ({ ...p, assignedCompanies: [] }))}
                    className="text-[11px] text-primary hover:underline cursor-pointer"
                  >
                    Reset to All Companies
                  </button>
                )}
              </div>
              <CompanyMultiSelectDropdown
                companies={companies}
                selectedCompanies={formState.assignedCompanies}
                onChange={(next) => setFormState((p) => ({ ...p, assignedCompanies: next }))}
                triggerClassName="h-10 w-full justify-between rounded-xl border-input bg-background px-3 text-xs font-medium text-foreground hover:bg-muted/30 cursor-pointer"
              />
            </div>

            {/* Structured Content (Heading + Bullet Points) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-bold text-foreground text-xs">
                  Full Talk Content
                </label>
                <Badge
                  variant="outline"
                  className={`text-[10px] font-mono ${
                    formWordCount >= 300 && formWordCount <= 400
                      ? "text-emerald-700 bg-emerald-500/10 border-emerald-500/30"
                      : "text-muted-foreground"
                  }`}
                >
                  {formWordCount} words (Target: 300–400)
                </Badge>
              </div>
              <textarea
                rows={12}
                disabled={isTranslating}
                value={activeFormContent}
                onChange={(e) => {
                  const val = e.target.value
                  const curLang = formState.language
                  const otherLang: "en" | "es" = curLang === "es" ? "en" : "es"
                  if (autoTranslatedFieldsRef.current.content === curLang) {
                    autoTranslatedFieldsRef.current.content = undefined
                  }
                  const clearAutoOther = autoTranslatedFieldsRef.current.content === otherLang
                  if (clearAutoOther) {
                    autoTranslatedFieldsRef.current.content = undefined
                  }
                  setFormState((p) => ({
                    ...p,
                    contentEn:
                      curLang === "en" ? val : clearAutoOther ? "" : p.contentEn,
                    contentEs:
                      curLang === "es" ? val : clearAutoOther ? "" : p.contentEs,
                  }))
                }}
                placeholder={
                  formState.language === "es"
                    ? `Por qué esto importa\n• Punto clave 1\n• Punto clave 2\n\nRiesgos para la salud\n• Punto clave 1\n\nPregunta de discusión\n• Pregunta para la cuadrilla`
                    : `Why this matters\n• Bullet point 1\n• Bullet point 2\n\nHealth hazards\n• Bullet point 1\n\nDiscussion question\n• Question for crew`
                }
                className="w-full rounded-2xl border border-input bg-background/50 p-3.5 text-xs font-normal leading-relaxed focus:bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-y shadow-2xs disabled:opacity-70"
              />
            </div>
          </div>

          <SheetFooter className="p-4 border-t border-border/60 flex sm:flex-row items-center justify-end gap-2 bg-muted/20">
            <Button variant="outline" size="sm" onClick={() => setFormMode(null)} className="text-xs rounded-xl h-9 px-4">
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSaveForm}
              disabled={isSaving || isTranslating}
              className="text-xs bg-primary text-white font-bold gap-1.5 rounded-xl shadow-xs h-9 px-4"
            >
              {isSaving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
              {formMode === "edit" ? "Save Changes" : "Create Topic"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <ToolboxImportModal
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        companies={companies}
        onImport={handleBulkImport}
      />
    </div>
  )
}
