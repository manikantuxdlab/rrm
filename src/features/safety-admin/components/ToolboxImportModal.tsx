import * as React from "react"
import * as XLSX from "xlsx"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { TOOLBOX_TRADES_LIST } from "@/data/safetyMockData"
import type { ClientCompany, ToolboxTalkSection, ToolboxTopic } from "@/types"
import {
  countSectionsWords,
  deriveLegacyFieldsFromSections,
  parseSectionsFromText,
} from "@/lib/toolboxTalkParser"
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Download,
  FileCode,
  FileSpreadsheet,
  FileText,
  Globe,
  Loader2,
  UploadCloud,
} from "lucide-react"

interface ToolboxImportModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companies: ClientCompany[]
  onImport: (topics: Omit<ToolboxTopic, "id">[], mode: "append" | "replace") => Promise<void>
}

const SAMPLE_SILICA_CONTENT = `Why this matters
• Concrete, masonry, and stone contain crystalline silica
• Cutting, grinding, drilling, or demolishing concrete releases fine silica dust
• Silica dust is invisible and can stay airborne for hours
• Exposure can cause permanent and sometimes fatal lung disease

Health hazards
• Silicosis (scarring of the lungs, no cure)
• Lung cancer
• Chronic obstructive pulmonary disease (COPD)
• Kidney disease
• Increased risk of tuberculosis
• Symptoms may not appear until years after exposure

High-risk concrete activities
• Saw cutting concrete and asphalt
• Grinding and polishing slabs
• Jackhammering or chipping
• Drilling anchors or dowels
• Dry sweeping concrete dust
• Demolition of concrete structures

Engineering controls (first line of defense)
• Use wet cutting and wet drilling whenever possible
• Use tools with integrated water delivery systems
• Use HEPA-filtered vacuum systems on grinders and saws
• Keep dust-generating tools properly maintained
• Never disable dust-control features

Personal protective equipment (PPE)
• Wear required respiratory protection when dust controls are not enough
• Use only respirators approved for silica exposure
• Ensure respirators are properly fitted and maintained
• Safety glasses or goggles to protect eyes
• Gloves and protective clothing to prevent dust transfer

Employer responsibilities
• Identify silica-producing tasks on the jobsite
• Implement dust controls and provide proper equipment
• Train workers on silica hazards and safe practices
• Monitor exposure when required
• Follow applicable regulations from Occupational Safety and Health Administration

Worker responsibilities
• Use dust controls and PPE as instructed
• Report damaged equipment or failed dust controls
• Do not bypass safety features
• Speak up if dust levels seem excessive

Key takeaway
• Silica dust is a serious, long-term health hazard
• Most exposure is preventable with proper controls
• If you see dust, you are likely breathing silica

Discussion question
• What silica-producing tasks are we performing on this job today, and what controls are in place for each?`

export function ToolboxImportModal({
  open,
  onOpenChange,
  companies,
  onImport,
}: ToolboxImportModalProps) {
  const [importMode, setImportMode] = React.useState<"append" | "replace">("append")
  const [activeTab, setActiveTab] = React.useState<"file" | "paste">("file")
  const [defaultTrade, setDefaultTrade] = React.useState<string>(TOOLBOX_TRADES_LIST[4] || "Concrete")
  const [defaultCompanies, setDefaultCompanies] = React.useState<string[]>([])
  const [pasteText, setPasteText] = React.useState("")
  const [parsedTopics, setParsedTopics] = React.useState<Omit<ToolboxTopic, "id">[]>([])
  const [fileName, setFileName] = React.useState<string | null>(null)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)
  const [isProcessing, setIsProcessing] = React.useState(false)
  const [isImporting, setIsImporting] = React.useState(false)

  const fileInputRef = React.useRef<HTMLInputElement>(null)

  const handleModalOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setErrorMsg(null)
      setFileName(null)
      setPasteText("")
      setParsedTopics([])
      setDefaultCompanies([])
    }
    onOpenChange(nextOpen)
  }

  const normalizeTopic = (raw: {
    number?: number
    trade?: string
    titleEn: string
    titleEs?: string
    oshaStandard?: string
    durationMinutes?: number
    assignedCompanies?: string[]
    sections?: ToolboxTalkSection[]
    content?: string
    keyHazards?: string[]
    discussionPoints?: string[]
    recommendedActionItems?: string[]
  }, idx: number): Omit<ToolboxTopic, "id"> => {
    const sections =
      raw.sections && raw.sections.length > 0
        ? raw.sections
        : raw.content
          ? parseSectionsFromText(raw.content)
          : []

    const derived =
      sections.length > 0
        ? deriveLegacyFieldsFromSections(sections)
        : {
            keyHazards: raw.keyHazards || [],
            discussionPoints: raw.discussionPoints || [],
            recommendedActionItems: raw.recommendedActionItems || [],
          }

    return {
      number: Number(raw.number) || idx + 1,
      status: "active",
      trade: raw.trade?.trim() || defaultTrade,
      titleEn: raw.titleEn.trim(),
      titleEs: raw.titleEs?.trim() || raw.titleEn.trim(),
      oshaStandard: raw.oshaStandard?.trim() || "29 CFR 1926",
      durationMinutes: Number(raw.durationMinutes) || 15,
      assignedCompanies:
        raw.assignedCompanies && raw.assignedCompanies.length > 0
          ? raw.assignedCompanies
          : defaultCompanies,
      sections,
      keyHazards: raw.keyHazards?.length ? raw.keyHazards : derived.keyHazards,
      discussionPoints: raw.discussionPoints?.length ? raw.discussionPoints : derived.discussionPoints,
      recommendedActionItems: raw.recommendedActionItems?.length
        ? raw.recommendedActionItems
        : derived.recommendedActionItems,
    }
  }

  const handleDownloadTemplate = () => {
    const templateRows = [
      {
        Trade: "Concrete",
        TopicNumber: 1,
        TitleEN: "Silica Dust Hazards for Concrete Contractors",
        TitleES: "Peligros del Polvo de Sílice para Contratistas de Concreto",
        OSHAStandard: "29 CFR 1926.1153",
        DurationMinutes: 15,
        AssignedCompanies: "",
        Content: SAMPLE_SILICA_CONTENT,
      },
      {
        Trade: "Concrete",
        TopicNumber: 2,
        TitleEN: "Cement Burn Prevention",
        TitleES: "Prevención de Quemaduras por Cemento",
        OSHAStandard: "29 CFR 1926.95",
        DurationMinutes: 15,
        AssignedCompanies: "",
        Content:
          "Why this matters\n• Wet cement is caustic and causes severe chemical burns\n\nPersonal protective equipment (PPE)\n• Wear waterproof gloves, boots, and safety glasses",
      },
    ]

    const wb = XLSX.utils.book_new()
    const wsTopics = XLSX.utils.json_to_sheet(templateRows)
    wsTopics["!cols"] = [
      { wch: 24 },
      { wch: 12 },
      { wch: 42 },
      { wch: 42 },
      { wch: 18 },
      { wch: 15 },
      { wch: 28 },
      { wch: 80 },
    ]
    XLSX.utils.book_append_sheet(wb, wsTopics, "Toolbox_Talks_Import")

    const wsTrades = XLSX.utils.json_to_sheet(
      TOOLBOX_TRADES_LIST.map((t, idx) => ({ TradeNumber: idx + 1, TradeName: t }))
    )
    wsTrades["!cols"] = [{ wch: 14 }, { wch: 52 }]
    XLSX.utils.book_append_sheet(wb, wsTrades, "Valid_21_Trades")

    XLSX.writeFile(wb, "RRM_Toolbox_Talks_Library_Template.xlsx")
  }

  const parseCompanyCell = (val: unknown): string[] => {
    const str = String(val ?? "").trim()
    if (!str || str.toLowerCase() === "all" || str.toLowerCase() === "global") return []
    return str
      .split(/[;,]/)
      .map((s) => s.trim())
      .filter(Boolean)
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsProcessing(true)
    setErrorMsg(null)
    setFileName(file.name)
    const ext = file.name.split(".").pop()?.toLowerCase()

    try {
      if (ext === "json") {
        const parsed = JSON.parse(await file.text())
        const rawArr = (Array.isArray(parsed) ? parsed : parsed.topics || parsed.talks || []) as Record<string, unknown>[]
        if (!Array.isArray(rawArr) || rawArr.length === 0) {
          throw new Error("JSON must contain an array of topics or a 'topics' array.")
        }
        const mapped = rawArr
          .filter((r) => Boolean(r?.titleEn || r?.title || r?.TitleEN))
          .map((r, idx: number) =>
            normalizeTopic(
              {
                number: Number(r.number ?? r.topicNumber ?? r.TopicNumber) || undefined,
                trade: String(r.trade || r.Trade || ""),
                titleEn: String(r.titleEn || r.title || r.TitleEN || ""),
                titleEs: String(r.titleEs || r.TitleES || ""),
                oshaStandard: String(r.oshaStandard || r.OSHAStandard || ""),
                durationMinutes: Number(r.durationMinutes || r.DurationMinutes) || undefined,
                assignedCompanies: Array.isArray(r.assignedCompanies)
                  ? (r.assignedCompanies as string[])
                  : parseCompanyCell(r.assignedCompanies || r.AssignedCompanies),
                sections: Array.isArray(r.sections) ? (r.sections as ToolboxTalkSection[]) : undefined,
                content: String(r.content || r.Content || r.body || ""),
                keyHazards: Array.isArray(r.keyHazards) ? (r.keyHazards as string[]) : undefined,
                discussionPoints: Array.isArray(r.discussionPoints)
                  ? (r.discussionPoints as string[])
                  : undefined,
                recommendedActionItems: Array.isArray(r.recommendedActionItems)
                  ? (r.recommendedActionItems as string[])
                  : undefined,
              },
              idx
            )
          )
        if (!mapped.length) throw new Error("No valid topics found in JSON.")
        setParsedTopics(mapped)
      } else if (ext === "xlsx" || ext === "xls" || ext === "csv") {
        const buffer = await file.arrayBuffer()
        const wb = XLSX.read(buffer, { type: "array" })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" })

        if (!records.length) {
          throw new Error("Spreadsheet is empty.")
        }

        const mapped = records
          .map((row, idx) => {
            const get = (...keys: string[]) => {
              for (const k of keys) {
                const hit = Object.keys(row).find(
                  (rk) => rk.toLowerCase().replace(/[^a-z0-9]/g, "") === k.toLowerCase()
                )
                if (hit && String(row[hit]).trim()) return String(row[hit]).trim()
              }
              return ""
            }

            const titleEn = get("titleen", "title", "topic", "topictitle", "name")
            if (!titleEn) return null

            return normalizeTopic(
              {
                trade: get("trade", "tradedivision", "category") || defaultTrade,
                number: Number(get("topicnumber", "number", "no")) || idx + 1,
                titleEn,
                titleEs: get("titlees", "spanishtitle") || titleEn,
                oshaStandard: get("oshastandard", "osha", "standard") || "29 CFR 1926",
                durationMinutes: Number(get("durationminutes", "duration", "minutes")) || 15,
                assignedCompanies: parseCompanyCell(get("assignedcompanies", "companies", "company")),
                content: get("content", "body", "talk", "talkingpoints", "sections"),
              },
              idx
            )
          })
          .filter((x): x is Omit<ToolboxTopic, "id"> => x !== null)

        if (!mapped.length) {
          throw new Error("Could not find any topic titles. Ensure your spreadsheet has a 'TitleEN' or 'Title' column.")
        }
        setParsedTopics(mapped)
      } else {
        const text = await file.text()
        const parsed = parseRawTalkBlocks(text)
        if (!parsed.length) throw new Error("No topics detected in text file.")
        setParsedTopics(parsed)
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to parse import file.")
      setParsedTopics([])
    } finally {
      setIsProcessing(false)
    }
  }

  /**
   * Parses pasted batches of talks separated by `---` (or single talk with title on line 1).
   */
  const parseRawTalkBlocks = (raw: string): Omit<ToolboxTopic, "id">[] => {
    const blocks = raw
      .split(/\n-{3,}\n/)
      .map((b) => b.trim())
      .filter(Boolean)

    return blocks
      .map((block, idx) => {
        const lines = block.split(/\r?\n/)
        const firstLine = lines[0]?.trim() || ""
        const rest = lines.slice(1).join("\n").trim()

        if (!firstLine) return null
        const titleEn = firstLine.replace(/^\d+[.)]\s*/, "").trim()
        return normalizeTopic(
          {
            number: idx + 1,
            trade: defaultTrade,
            titleEn,
            content: rest,
          },
          idx
        )
      })
      .filter((x): x is Omit<ToolboxTopic, "id"> => x !== null)
  }

  const handlePasteChange = (value: string) => {
    setPasteText(value)
    setErrorMsg(null)
    if (!value.trim()) {
      setParsedTopics([])
      return
    }
    try {
      if (value.trim().startsWith("[") || value.trim().startsWith("{")) {
        const parsed = JSON.parse(value)
        const arr = (Array.isArray(parsed) ? parsed : parsed.topics || []) as Record<string, unknown>[]
        setParsedTopics(
          arr
            .filter((r) => Boolean(r?.titleEn || r?.title))
            .map((r, idx: number) =>
              normalizeTopic(
                {
                  number: Number(r.number) || undefined,
                  trade: String(r.trade || ""),
                  titleEn: String(r.titleEn || r.title || ""),
                  titleEs: String(r.titleEs || ""),
                  oshaStandard: String(r.oshaStandard || ""),
                  durationMinutes: Number(r.durationMinutes) || undefined,
                  assignedCompanies: Array.isArray(r.assignedCompanies)
                    ? (r.assignedCompanies as string[])
                    : undefined,
                  sections: Array.isArray(r.sections) ? (r.sections as ToolboxTalkSection[]) : undefined,
                  content: String(r.content || ""),
                },
                idx
              )
            )
        )
        return
      }
      setParsedTopics(parseRawTalkBlocks(value))
    } catch {
      setParsedTopics(parseRawTalkBlocks(value))
    }
  }

  const toggleDefaultCompany = (companyName: string) => {
    setDefaultCompanies((prev) =>
      prev.includes(companyName) ? prev.filter((c) => c !== companyName) : [...prev, companyName]
    )
  }

  const handleConfirmImport = async () => {
    if (!parsedTopics.length) return
    setIsImporting(true)
    try {
      const finalTopics = parsedTopics.map((t) => ({
        ...t,
        assignedCompanies:
          t.assignedCompanies && t.assignedCompanies.length > 0
            ? t.assignedCompanies
            : defaultCompanies,
      }))
      await onImport(finalTopics, importMode)
      onOpenChange(false)
    } finally {
      setIsImporting(false)
    }
  }

  const companySummaryLabel = React.useMemo(() => {
    if (defaultCompanies.length === 0) return "Global (All Companies)"
    if (defaultCompanies.length === 1) return defaultCompanies[0]
    return `${defaultCompanies.length} companies selected`
  }, [defaultCompanies])

  return (
    <Dialog open={open} onOpenChange={handleModalOpenChange}>
      <DialogContent className="sm:max-w-2xl md:max-w-3xl max-h-[90vh] overflow-y-auto p-6">
        <DialogHeader className="pr-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-primary/10 text-primary shrink-0">
                <UploadCloud className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold tracking-tight">
                  Bulk Import Toolbox Talks Library
                </DialogTitle>
                <DialogDescription className="text-xs mt-0.5">
                  Upload Excel (.xlsx/.xls), CSV, JSON, or paste structured talks across all 21 trades.
                </DialogDescription>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadTemplate}
              className="h-8.5 px-3 text-xs gap-1.5 rounded-lg shrink-0 cursor-pointer border-border shadow-2xs self-start sm:self-center"
            >
              <Download className="size-3.5 text-primary" />
              Download Template (.xlsx)
            </Button>
          </div>
        </DialogHeader>

        <div className="space-y-4 pt-1 text-xs">
          {/* Default Trade & Company Assignment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-muted/30 border border-border/70">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">
                Default Trade <span className="text-muted-foreground font-normal">(if omitted in file)</span>
              </Label>
              <Select value={defaultTrade} onValueChange={setDefaultTrade}>
                <SelectTrigger className="h-9.5 w-full rounded-lg border-border bg-background text-xs font-medium">
                  <SelectValue placeholder="Select default trade" />
                </SelectTrigger>
                <SelectContent className="text-xs max-h-64">
                  {TOOLBOX_TRADES_LIST.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">
                Default Company Assignment
              </Label>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9.5 w-full justify-between rounded-lg border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted/30 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      {defaultCompanies.length === 0 && (
                        <Globe className="size-3.5 text-primary shrink-0" />
                      )}
                      <span className="truncate">{companySummaryLabel}</span>
                    </span>
                    <ChevronDown className="size-3.5 text-muted-foreground shrink-0 ml-2" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-h-64 overflow-y-auto">
                  <DropdownMenuItem
                    onSelect={(e) => {
                      e.preventDefault()
                      setDefaultCompanies([])
                    }}
                    className="text-xs font-semibold cursor-pointer gap-2"
                  >
                    <Globe className="size-3.5 text-primary" />
                    <span>Global (All Companies)</span>
                    {defaultCompanies.length === 0 && (
                      <CheckCircle2 className="size-3.5 text-primary ml-auto" />
                    )}
                  </DropdownMenuItem>
                  {companies.length > 0 && <DropdownMenuSeparator />}
                  {companies.map((c) => (
                    <DropdownMenuCheckboxItem
                      key={c.id}
                      checked={defaultCompanies.includes(c.name)}
                      onCheckedChange={() => toggleDefaultCompany(c.name)}
                      onSelect={(e) => e.preventDefault()}
                      className="text-xs cursor-pointer"
                    >
                      <span className="truncate">{c.name}</span>
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Source Tabs */}
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-muted/60 border border-border/60">
            <button
              type="button"
              onClick={() => setActiveTab("file")}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === "file"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileSpreadsheet className="size-3.5" />
              Upload File (.xlsx / .csv / .json)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("paste")}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === "paste"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileText className="size-3.5" />
              Paste Structured Talks
            </button>
          </div>

          {activeTab === "file" ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-border/80 hover:border-primary/60 rounded-2xl p-7 text-center cursor-pointer transition-all bg-muted/15 hover:bg-primary/5"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.json,.txt"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="flex flex-col items-center justify-center gap-2.5">
                <div className="p-3 rounded-full bg-primary/10 text-primary">
                  <UploadCloud className="size-7" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {isProcessing
                      ? "Parsing toolbox library..."
                      : fileName
                        ? `Selected: ${fileName}`
                        : "Click to browse or drop toolbox library file"}
                  </p>
                  <p className="text-[11.5px] text-muted-foreground mt-1">
                    Columns: <code className="bg-muted px-1 py-0.5 rounded">Trade</code>,{" "}
                    <code className="bg-muted px-1 py-0.5 rounded">TopicNumber</code>,{" "}
                    <code className="bg-muted px-1 py-0.5 rounded">TitleEN</code>,{" "}
                    <code className="bg-muted px-1 py-0.5 rounded">OSHAStandard</code>,{" "}
                    <code className="bg-muted px-1 py-0.5 rounded">AssignedCompanies</code>,{" "}
                    <code className="bg-muted px-1 py-0.5 rounded">Content</code>
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Badge variant="outline" className="text-[10px] gap-1 bg-background">
                    <FileSpreadsheet className="size-3 text-emerald-600" /> Excel .xlsx
                  </Badge>
                  <Badge variant="outline" className="text-[10px] gap-1 bg-background">
                    <FileText className="size-3 text-blue-600" /> CSV
                  </Badge>
                  <Badge variant="outline" className="text-[10px] gap-1 bg-background">
                    <FileCode className="size-3 text-purple-600" /> JSON
                  </Badge>
                  <Badge variant="outline" className="text-[10px] gap-1 bg-background">
                    <FileText className="size-3 text-amber-600" /> Text
                  </Badge>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Label className="text-xs font-semibold">
                Paste one or more talks (line 1 = Title, followed by Headings & bullet points; separate multiple talks with <code>---</code>)
              </Label>
              <textarea
                rows={7}
                value={pasteText}
                onChange={(e) => handlePasteChange(e.target.value)}
                placeholder={`Silica Dust Hazards for Concrete Contractors\nWhy this matters\n• Concrete, masonry, and stone contain crystalline silica\n\n---\n\nCement Burn Prevention\nWhy this matters\n• Wet cement causes severe caustic burns`}
                className="w-full rounded-xl border border-input bg-background p-3 text-xs leading-relaxed focus:outline-none focus:ring-1 focus:ring-primary font-mono"
              />
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/25 text-destructive flex items-center gap-2 text-xs">
              <AlertCircle className="size-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {parsedTopics.length > 0 && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-600" />
                  <span className="font-bold text-foreground">
                    Ready to import {parsedTopics.length} topic{parsedTopics.length === 1 ? "" : "s"}
                  </span>
                </div>

                <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setImportMode("append")}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                      importMode === "append" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground"
                    }`}
                  >
                    Append to Library
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode("replace")}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                      importMode === "replace" ? "bg-destructive text-white shadow-2xs" : "text-muted-foreground"
                    }`}
                  >
                    Replace Existing Library
                  </button>
                </div>
              </div>

              <div className="max-h-52 overflow-y-auto rounded-xl border border-border divide-y divide-border/60 bg-card">
                {parsedTopics.slice(0, 50).map((t, i) => {
                  const words = countSectionsWords(t.sections || [])
                  const inTargetRange = words >= 300 && words <= 400
                  return (
                    <div key={i} className="p-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground truncate">
                          #{t.number} • {t.titleEn}
                        </div>
                        <div className="text-[10.5px] text-muted-foreground flex items-center gap-2 flex-wrap mt-0.5">
                          <span className="text-primary font-medium">{t.trade}</span>
                          <span>•</span>
                          <span>{(t.sections || []).length} sections</span>
                          <span>•</span>
                          <span>
                            {(t.assignedCompanies?.length ? t.assignedCompanies : defaultCompanies).length > 0
                              ? (t.assignedCompanies?.length ? t.assignedCompanies : defaultCompanies).join(", ")
                              : "Global (All Companies)"}
                          </span>
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={`text-[10px] shrink-0 font-mono ${
                          words === 0
                            ? "text-muted-foreground"
                            : inTargetRange
                              ? "text-emerald-700 bg-emerald-500/10 border-emerald-500/30"
                              : "text-amber-700 bg-amber-500/10 border-amber-500/30"
                        }`}
                      >
                        {words} words
                      </Badge>
                    </div>
                  )
                })}
                {parsedTopics.length > 50 && (
                  <div className="p-2 text-center text-[11px] text-muted-foreground">
                    Showing first 50 of {parsedTopics.length} topics...
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="pt-3 border-t border-border/60 gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => handleModalOpenChange(false)} disabled={isImporting}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleConfirmImport}
            disabled={parsedTopics.length === 0 || isImporting}
            className="gap-1.5 font-bold"
          >
            {isImporting ? <Loader2 className="size-3.5 animate-spin" /> : <UploadCloud className="size-3.5" />}
            {isImporting ? "Importing..." : `Import ${parsedTopics.length || ""} Topics`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
