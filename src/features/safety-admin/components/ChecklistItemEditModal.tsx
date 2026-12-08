import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import {
  CHECKLIST_TRIGGER_LABELS,
  V4_CHECKLIST_TRADES,
  normalizeTradeToV4,
} from "@/data/checklistV4Data"
import { translateText } from "@/lib/translateText"
import type { ChecklistItem, ChecklistPhase, ChecklistTriggerType } from "@/types"
import { ClipboardCheck, Check, Languages, Loader2 } from "lucide-react"

interface ChecklistItemEditModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  item: ChecklistItem | null
  defaultTrade?: string
  onSave: (item: ChecklistItem) => void
}

const CATEGORIES: Array<{ key: ChecklistItem["category"]; label: string }> = [
  { key: "ppe", label: "PPE & Personal Safety" },
  { key: "housekeeping", label: "Housekeeping & Access" },
  { key: "fall_protection", label: "Fall Protection & Guardrails" },
  { key: "ladders_scaffolds", label: "Ladders & Scaffolding" },
  { key: "electrical_tools", label: "Electrical, Power Tools & GFCI" },
  { key: "excavation", label: "Excavation, Trenches & Shoring" },
  { key: "heavy_equipment", label: "Heavy Equipment, Cranes & Rigging" },
  { key: "fire_hazards", label: "Fire Prevention & Flammables" },
]

export function ChecklistItemEditModal({
  open,
  onOpenChange,
  item,
  defaultTrade,
  onSave,
}: ChecklistItemEditModalProps) {
  const [labelEn, setLabelEn] = React.useState("")
  const [labelEs, setLabelEs] = React.useState("")
  const [category, setCategory] = React.useState<ChecklistItem["category"]>("ppe")
  const [oshaRef, setOshaRef] = React.useState("1926 Standard")
  const [tradeSpecific, setTradeSpecific] = React.useState<string>("General Contractor")
  const [checklistPhase, setChecklistPhase] = React.useState<ChecklistPhase>("daily_check")
  const [triggerType, setTriggerType] = React.useState<ChecklistTriggerType>("daily_active")
  const [sectionTitle, setSectionTitle] = React.useState("")
  const [renewalIntervalDays, setRenewalIntervalDays] = React.useState<string>("")
  const [renewalRuleNote, setRenewalRuleNote] = React.useState("")
  const [revisitOnChange, setRevisitOnChange] = React.useState(true)
  const [isTranslating, setIsTranslating] = React.useState(false)

  React.useEffect(() => {
    if (item) {
      setLabelEn(item.labelEn || "")
      setLabelEs(item.labelEs || "")
      setCategory(item.category || "ppe")
      setOshaRef(item.oshaRef || "1926 Standard")
      setTradeSpecific(
        normalizeTradeToV4(item.tradeSpecific || defaultTrade || "General Contractor")
      )
      setChecklistPhase(item.checklistPhase || "daily_check")
      setTriggerType(
        item.triggerType ||
          (item.checklistPhase === "one_time_setup" ? "pre_work" : "daily_active")
      )
      setSectionTitle(item.sectionTitle || "")
      setRenewalIntervalDays(
        item.renewalIntervalDays ? String(item.renewalIntervalDays) : ""
      )
      setRenewalRuleNote(item.renewalRuleNote || "")
      setRevisitOnChange(
        item.revisitOnChange ?? item.checklistPhase === "one_time_setup"
      )
    } else {
      setLabelEn("")
      setLabelEs("")
      setCategory("ppe")
      setOshaRef("1926 Standard")
      setTradeSpecific(
        normalizeTradeToV4(
          defaultTrade && defaultTrade !== "all" ? defaultTrade : "General Contractor"
        )
      )
      setChecklistPhase("daily_check")
      setTriggerType("daily_active")
      setSectionTitle("")
      setRenewalIntervalDays("")
      setRenewalRuleNote("")
      setRevisitOnChange(true)
    }
  }, [item, defaultTrade, open])

  const handleAutoTranslateEs = async () => {
    if (!labelEn.trim() || isTranslating) return
    setIsTranslating(true)
    try {
      const translated = await translateText(labelEn.trim(), "en", "es")
      setLabelEs(translated)
    } finally {
      setIsTranslating(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!labelEn.trim()) return

    const parsedInterval = Number(renewalIntervalDays)
    const updated: ChecklistItem = {
      id:
        item?.id ||
        `chk-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
      labelEn: labelEn.trim(),
      labelEs: labelEs.trim() || labelEn.trim(),
      category,
      oshaRef: oshaRef.trim() || "1926 Standard",
      tradeSpecific: normalizeTradeToV4(tradeSpecific),
      checklistPhase,
      sectionTitle:
        sectionTitle.trim() ||
        (checklistPhase === "one_time_setup"
          ? "One-Time Jobsite Setup"
          : "Daily Jobsite Checks"),
      triggerType,
      triggerKey: item?.triggerKey || triggerType,
      renewalIntervalDays:
        Number.isFinite(parsedInterval) && parsedInterval > 0 ? parsedInterval : null,
      renewalRuleNote: renewalRuleNote.trim(),
      revisitOnChange,
      status: item?.status || "unanswered",
    }

    onSave(updated)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <ClipboardCheck className="size-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold">
                {item ? "Edit V4 Inspection Item" : "Add New V4 Inspection Item"}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Assign trade, One-Time Setup vs. Daily Checks, V4 timing/trigger rule, and bilingual labels.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-muted/30 border border-border/70">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">V4 Trade</Label>
              <select
                value={tradeSpecific}
                onChange={(e) => setTradeSpecific(e.target.value)}
                className="w-full h-9 text-xs rounded-md border border-input bg-background px-3 text-foreground"
              >
                {V4_CHECKLIST_TRADES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Checklist Type</Label>
              <select
                value={checklistPhase}
                onChange={(e) => {
                  const next = e.target.value as ChecklistPhase
                  setChecklistPhase(next)
                  if (next === "one_time_setup") {
                    setTriggerType("pre_work")
                    setRevisitOnChange(true)
                  } else if (triggerType === "pre_work") {
                    setTriggerType("daily_active")
                  }
                }}
                className="w-full h-9 text-xs rounded-md border border-input bg-background px-3 text-foreground"
              >
                <option value="one_time_setup">One-Time Jobsite Setup (Pre-Work)</option>
                <option value="daily_check">Daily Jobsite Checks</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Timing / Trigger Rule</Label>
              <select
                value={triggerType}
                onChange={(e) => setTriggerType(e.target.value as ChecklistTriggerType)}
                className="w-full h-9 text-xs rounded-md border border-input bg-background px-3 text-foreground"
              >
                {Object.entries(CHECKLIST_TRIGGER_LABELS).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">V4 Subsection Heading</Label>
              <Input
                value={sectionTitle}
                onChange={(e) => setSectionTitle(e.target.value)}
                placeholder="e.g. When the applicable task or operation occurs"
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Inspection Standard (English)</Label>
            <textarea
              rows={2}
              required
              value={labelEn}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setLabelEn(e.target.value)}
              placeholder="e.g. Workers trained on cement burn hazards"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs font-semibold">Spanish Bilingual Label</Label>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={!labelEn.trim() || isTranslating}
                onClick={handleAutoTranslateEs}
                className="h-6 px-2 text-[11px] gap-1"
              >
                {isTranslating ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Languages className="size-3 text-primary" />
                )}
                Auto-Translate ES
              </Button>
            </div>
            <textarea
              rows={2}
              value={labelEs}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setLabelEs(e.target.value)}
              placeholder="Optional Spanish translation"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Safety Category</Label>
              <select
                value={category}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                  setCategory(e.target.value as ChecklistItem["category"])
                }
                className="w-full h-9 text-xs rounded-md border border-input bg-background px-3 text-foreground"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat.key} value={cat.key}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">OSHA / Cal-OSHA Code</Label>
              <Input
                value={oshaRef}
                onChange={(e) => setOshaRef(e.target.value)}
                placeholder="e.g. 29 CFR 1926.1153"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Renewal Interval (Days)</Label>
              <Input
                type="number"
                min={0}
                value={renewalIntervalDays}
                onChange={(e) => setRenewalIntervalDays(e.target.value)}
                placeholder="Optional (e.g. 30, 90, 365)"
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="space-y-2 p-3 rounded-xl border border-border/70 bg-muted/20">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Renewal / Re-Verification Note (Optional)</Label>
              <Input
                value={renewalRuleNote}
                onChange={(e) => setRenewalRuleNote(e.target.value)}
                placeholder="e.g. Reverify when drivers or site conditions change"
                className="h-8.5 text-xs bg-background"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-foreground pt-1">
              <Checkbox
                checked={revisitOnChange}
                onCheckedChange={(v) => setRevisitOnChange(Boolean(v))}
              />
              <span>
                Allow Foreman to revisit item when work area, phase, crew, equipment, or site conditions change
              </span>
            </label>
          </div>

          <DialogFooter className="mt-4 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!labelEn.trim()}
              className="text-xs gap-1.5 bg-primary text-primary-foreground font-semibold"
            >
              <Check className="size-4" />
              {item ? "Update Item" : "Add Item"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
