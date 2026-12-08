import * as React from "react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { GlobalLoader } from "@/components/ui/global-loader"
import {
  CHECKLIST_TRIGGER_LABELS,
  V4_OPERATION_TRIGGER_OPTIONS,
} from "@/data/checklistV4Data"
import { checklistV4Service } from "@/services/checklistV4Service"
import { useAuth } from "@/context"
import type {
  ChecklistItem,
  JobSite,
  JobsiteSetupItemState,
  JobsiteTradeAssignment,
  SetupItemStatus,
  SetupReopenReason,
} from "@/types"
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  HardHat,
  History,
  RefreshCw,
  RotateCcw,
} from "lucide-react"

interface ChecklistSetupTrackerTabProps {
  selectedSiteId: string
  jobsites: JobSite[]
  checklistItems: ChecklistItem[]
}

const REOPEN_REASONS: Array<{ value: SetupReopenReason; label: string }> = [
  { value: "work_area", label: "Work Area Changed" },
  { value: "phase", label: "New Phase Started" },
  { value: "crew", label: "Crew Changed / New Workers" },
  { value: "equipment", label: "Equipment Setup Changed" },
  { value: "site_conditions", label: "Site Conditions Changed" },
  { value: "renewal", label: "Renewal / Periodic Review" },
]

export function ChecklistSetupTrackerTab({
  selectedSiteId,
  jobsites,
  checklistItems,
}: ChecklistSetupTrackerTabProps) {
  const { user, profile } = useAuth()
  const actorName = profile?.full_name || user?.email || "Safety Admin"

  const [tradeAssignments, setTradeAssignments] = React.useState<JobsiteTradeAssignment[]>([])
  const [setupStates, setSetupStates] = React.useState<JobsiteSetupItemState[]>([])
  const [loading, setLoading] = React.useState(true)
  const [statusFilter, setStatusFilter] = React.useState<"all" | SetupItemStatus>("all")
  const [tradeFilter, setTradeFilter] = React.useState<string>("all")

  // Reopen / Flag Condition Change modal
  const [reopeningState, setReopeningState] = React.useState<JobsiteSetupItemState | null>(null)
  const [reopenReason, setReopenReason] = React.useState<SetupReopenReason>("site_conditions")
  const [reopenNotes, setReopenNotes] = React.useState("")
  const [submittingAction, setSubmittingAction] = React.useState(false)

  // History timeline modal
  const [historyState, setHistoryState] = React.useState<JobsiteSetupItemState | null>(null)

  const loadTracker = React.useCallback(async () => {
    try {
      const siteScope = selectedSiteId === "global" ? undefined : selectedSiteId
      const [trades, states] = await Promise.all([
        checklistV4Service.fetchJobsiteTrades(siteScope),
        checklistV4Service.fetchSetupStates(siteScope),
      ])
      setTradeAssignments(trades)
      setSetupStates(states)
    } finally {
      setLoading(false)
    }
  }, [selectedSiteId])

  React.useEffect(() => {
    let active = true
    const siteScope = selectedSiteId === "global" ? undefined : selectedSiteId
    Promise.all([
      checklistV4Service.fetchJobsiteTrades(siteScope),
      checklistV4Service.fetchSetupStates(siteScope),
    ])
      .then(([trades, states]) => {
        if (!active) return
        setTradeAssignments(trades)
        setSetupStates(states)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [selectedSiteId])

  const templateMap = React.useMemo(
    () => new Map(checklistItems.map((i) => [i.id, i])),
    [checklistItems]
  )

  const jobsiteMap = React.useMemo(
    () => new Map(jobsites.map((j) => [j.id, j])),
    [jobsites]
  )

  const availableTrades = React.useMemo(() => {
    const s = new Set<string>()
    tradeAssignments.forEach((t) => s.add(t.trade))
    setupStates.forEach((st) => s.add(st.trade))
    return Array.from(s).sort()
  }, [tradeAssignments, setupStates])

  const counts = React.useMemo(() => {
    return {
      pending: setupStates.filter((s) => s.status === "pending").length,
      reopened: setupStates.filter((s) => s.status === "reopened").length,
      renewalDue: setupStates.filter((s) => s.status === "renewal_due").length,
      completed: setupStates.filter((s) => s.status === "completed").length,
    }
  }, [setupStates])

  const filteredStates = React.useMemo(() => {
    return setupStates.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false
      if (tradeFilter !== "all" && s.trade !== tradeFilter) return false
      return true
    })
  }, [setupStates, statusFilter, tradeFilter])

  const handleToggleActiveToday = async (assignment: JobsiteTradeAssignment) => {
    const next = !assignment.isActiveToday
    setTradeAssignments((prev) =>
      prev.map((a) => (a.id === assignment.id ? { ...a, isActiveToday: next } : a))
    )
    const res = await checklistV4Service.updateJobsiteTradeActivity(
      assignment.jobsiteId,
      assignment.trade,
      { isActiveToday: next }
    )
    if (res.ok) {
      toast.success(
        `${assignment.trade} marked ${next ? "Active Today (Daily Checks ON)" : "Standby (Daily Checks Hidden)"}`
      )
    } else {
      toast.error(res.error || "Failed to update trade active status")
      await loadTracker()
    }
  }

  const handleToggleOperation = async (
    assignment: JobsiteTradeAssignment,
    opKey: string
  ) => {
    const exists = assignment.activeOperations.includes(opKey)
    const nextOps = exists
      ? assignment.activeOperations.filter((k) => k !== opKey)
      : [...assignment.activeOperations, opKey]
    setTradeAssignments((prev) =>
      prev.map((a) =>
        a.id === assignment.id ? { ...a, activeOperations: nextOps } : a
      )
    )
    const res = await checklistV4Service.updateJobsiteTradeActivity(
      assignment.jobsiteId,
      assignment.trade,
      { activeOperations: nextOps }
    )
    if (!res.ok) {
      toast.error(res.error || "Failed to update operation trigger")
      await loadTracker()
    }
  }

  const handleCompleteItem = async (st: JobsiteSetupItemState) => {
    const tpl = templateMap.get(st.templateItemId)
    setSubmittingAction(true)
    try {
      const res = await checklistV4Service.completeSetupItem(
        st,
        actorName,
        tpl?.renewalIntervalDays ?? null
      )
      if (res.ok) {
        toast.success("Setup item marked complete.")
        await loadTracker()
      } else {
        toast.error(res.error || "Failed to complete item")
      }
    } finally {
      setSubmittingAction(false)
    }
  }

  const handleConfirmReopen = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reopeningState) return
    setSubmittingAction(true)
    try {
      const res = await checklistV4Service.reopenSetupItem(
        reopeningState,
        reopenReason,
        reopenNotes,
        actorName
      )
      if (res.ok) {
        toast.success("Setup item reopened — pinned back to Today's Tasks.")
        setReopeningState(null)
        setReopenNotes("")
        await loadTracker()
      } else {
        toast.error(res.error || "Failed to reopen setup item")
      }
    } finally {
      setSubmittingAction(false)
    }
  }

  if (loading) {
    return <GlobalLoader label="Loading Jobsite Setup & Active Trades..." />
  }

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card
          onClick={() => setStatusFilter((p) => (p === "pending" ? "all" : "pending"))}
          className={`cursor-pointer border ring-0 border-amber-500/45 hover:border-amber-500/80 hover:bg-amber-500/5 py-2.5 px-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
            statusFilter === "pending" ? "ring-2 ring-amber-500/40 bg-amber-500/5" : ""
          }`}
        >
          <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
            Pre-Work Pending
          </div>
          <div className="text-xl font-bold text-foreground mt-0.5">{counts.pending}</div>
          <div className="text-[10px] text-muted-foreground">Stay in Today&apos;s Tasks until done</div>
        </Card>

        <Card
          onClick={() => setStatusFilter((p) => (p === "reopened" ? "all" : "reopened"))}
          className={`cursor-pointer border ring-0 border-rose-500/45 hover:border-rose-500/80 hover:bg-rose-500/5 py-2.5 px-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
            statusFilter === "reopened" ? "ring-2 ring-rose-500/40 bg-rose-500/5" : ""
          }`}
        >
          <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">
            Revisited / Condition Changed
          </div>
          <div className="text-xl font-bold text-rose-600 mt-0.5">{counts.reopened}</div>
          <div className="text-[10px] text-muted-foreground">Reopened due to site change</div>
        </Card>

        <Card
          onClick={() => setStatusFilter((p) => (p === "renewal_due" ? "all" : "renewal_due"))}
          className={`cursor-pointer border ring-0 border-blue-500/45 hover:border-blue-500/80 hover:bg-blue-500/5 py-2.5 px-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
            statusFilter === "renewal_due" ? "ring-2 ring-blue-500/40 bg-blue-500/5" : ""
          }`}
        >
          <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
            Renewals Due
          </div>
          <div className="text-xl font-bold text-blue-600 mt-0.5">{counts.renewalDue}</div>
          <div className="text-[10px] text-muted-foreground">Periodic review interval reached</div>
        </Card>

        <Card
          onClick={() => setStatusFilter((p) => (p === "completed" ? "all" : "completed"))}
          className={`cursor-pointer border ring-0 border-emerald-500/45 hover:border-emerald-500/80 hover:bg-emerald-500/5 py-2.5 px-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
            statusFilter === "completed" ? "ring-2 ring-emerald-500/40 bg-emerald-500/5" : ""
          }`}
        >
          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            Completed Setup Items
          </div>
          <div className="text-xl font-bold text-emerald-600 mt-0.5">{counts.completed}</div>
          <div className="text-[10px] text-muted-foreground">Verified &amp; archived</div>
        </Card>
      </div>

      {/* Assigned Trades & Active Today Controls */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardHat className="size-4 text-primary" />
              <h3 className="text-xs font-bold text-foreground">
                Assigned Trades, Active Today &amp; Active Operation Triggers
              </h3>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={loadTracker}
              className="h-7 text-[11px] gap-1"
            >
              <RefreshCw className="size-3" />
              Refresh
            </Button>
          </div>

          {tradeAssignments.length === 0 ? (
            <div className="p-6 text-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
              No V4 trades assigned to jobsites yet. Edit a jobsite in <strong>Jobsites</strong> and select its assigned trades to auto-provision One-Time Setup and Daily Checks.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {tradeAssignments.map((ta) => {
                const site = jobsiteMap.get(ta.jobsiteId)
                const tradeStates = setupStates.filter(
                  (s) => s.jobsiteId === ta.jobsiteId && s.trade === ta.trade
                )
                const doneCount = tradeStates.filter((s) => s.status === "completed").length
                return (
                  <div
                    key={ta.id}
                    className="p-3 rounded-xl border border-border/80 bg-muted/20 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-foreground">{ta.trade}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {site ? `${site.name} (${site.jobNumber})` : ta.jobsiteId} • Setup {doneCount}/{tradeStates.length}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleActiveToday(ta)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-bold border transition-colors cursor-pointer ${
                          ta.isActiveToday
                            ? "bg-emerald-500/15 text-emerald-700 border-emerald-500/40"
                            : "bg-muted text-muted-foreground border-border"
                        }`}
                      >
                        <span
                          className={`size-1.5 rounded-full ${
                            ta.isActiveToday ? "bg-emerald-500" : "bg-muted-foreground/50"
                          }`}
                        />
                        {ta.isActiveToday ? "Active Today" : "Standby"}
                      </button>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Active Operations / Event Triggers Today:
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {V4_OPERATION_TRIGGER_OPTIONS.map((op) => {
                          const enabled = ta.activeOperations.includes(op.key)
                          return (
                            <button
                              key={op.key}
                              type="button"
                              onClick={() => handleToggleOperation(ta, op.key)}
                              className={`px-2 py-0.5 rounded-md text-[10px] border transition-colors cursor-pointer ${
                                enabled
                                  ? "bg-primary/15 text-primary border-primary/40 font-semibold"
                                  : "bg-background text-muted-foreground border-border hover:text-foreground"
                              }`}
                            >
                              {enabled ? "✓ " : "+ "}
                              {op.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Setup Items Table */}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <div className="p-3 border-b border-border flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-foreground">
              One-Time Jobsite Setup &amp; Renewal Items ({filteredStates.length})
            </div>
            <div className="flex items-center gap-2">
              <select
                value={tradeFilter}
                onChange={(e) => setTradeFilter(e.target.value)}
                className="h-7.5 px-2 rounded-lg border border-border bg-background text-xs"
              >
                <option value="all">All Assigned Trades</option>
                {availableTrades.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | SetupItemStatus)}
                className="h-7.5 px-2 rounded-lg border border-border bg-background text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending Pre-Work</option>
                <option value="reopened">Revisited / Reopened</option>
                <option value="renewal_due">Renewal Due</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          <table className="w-full text-xs text-left">
            <thead className="bg-muted/60 text-muted-foreground uppercase text-[10px] tracking-wider border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Jobsite &amp; Trade</th>
                <th className="px-4 py-2.5 font-semibold">Setup Item &amp; Timing Rule</th>
                <th className="px-4 py-2.5 font-semibold w-36">Status</th>
                <th className="px-4 py-2.5 font-semibold w-44 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredStates.map((st) => {
                const tpl = templateMap.get(st.templateItemId)
                const site = jobsiteMap.get(st.jobsiteId)
                const triggerLabel = tpl?.triggerType
                  ? CHECKLIST_TRIGGER_LABELS[tpl.triggerType]?.shortLabel
                  : "Pre-Work"
                return (
                  <tr key={st.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 align-top">
                      <div className="font-semibold text-foreground">
                        {site?.name || st.jobsiteId}
                      </div>
                      <Badge variant="outline" className="text-[10px] mt-1">
                        {st.trade}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 align-top space-y-1">
                      <div className="font-medium text-foreground">
                        {tpl?.labelEn || st.templateItemId}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted-foreground">
                        <span className="font-mono text-primary">{triggerLabel}</span>
                        {tpl?.renewalRuleNote && <span>• {tpl.renewalRuleNote}</span>}
                        {st.nextDueAt && st.status === "completed" && (
                          <span className="inline-flex items-center gap-1 text-blue-600">
                            <CalendarClock className="size-3" />
                            Next due: {new Date(st.nextDueAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      {st.status === "reopened" && st.reopenReason && (
                        <div className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-md px-2 py-1 inline-flex items-center gap-1">
                          <AlertTriangle className="size-3 shrink-0" />
                          <span>
                            Reopened ({REOPEN_REASONS.find((r) => r.value === st.reopenReason)?.label || st.reopenReason})
                            {st.reopenNotes ? `: ${st.reopenNotes}` : ""}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top">
                      {st.status === "completed" && (
                        <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-500/30 text-[10px]">
                          <CheckCircle2 className="size-3 mr-1" />
                          Completed
                        </Badge>
                      )}
                      {st.status === "pending" && (
                        <Badge className="bg-amber-500/15 text-amber-700 border-amber-500/30 text-[10px]">
                          <Clock className="size-3 mr-1" />
                          Pending Pre-Work
                        </Badge>
                      )}
                      {st.status === "reopened" && (
                        <Badge className="bg-rose-500/15 text-rose-700 border-rose-500/30 text-[10px]">
                          <RotateCcw className="size-3 mr-1" />
                          Reopened
                        </Badge>
                      )}
                      {st.status === "renewal_due" && (
                        <Badge className="bg-blue-500/15 text-blue-700 border-blue-500/30 text-[10px]">
                          <CalendarClock className="size-3 mr-1" />
                          Renewal Due
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {st.status !== "completed" ? (
                          <Button
                            type="button"
                            size="xs"
                            disabled={submittingAction}
                            onClick={() => handleCompleteItem(st)}
                            className="h-7 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            Complete
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => {
                              setReopeningState(st)
                              setReopenReason("site_conditions")
                              setReopenNotes("")
                            }}
                            className="h-7 px-2 text-[11px] border-amber-500/40 text-amber-700 hover:bg-amber-500/10"
                          >
                            <RotateCcw className="size-3 mr-1" />
                            Revisit
                          </Button>
                        )}
                        {(st.history?.length ?? 0) > 0 && (
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            onClick={() => setHistoryState(st)}
                            className="h-7 px-2 text-[11px]"
                            title="View audit history"
                          >
                            <History className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}

              {filteredStates.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-xs text-muted-foreground">
                    No One-Time Setup states match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Reopen / Flag Condition Change Dialog */}
      <Dialog
        open={Boolean(reopeningState)}
        onOpenChange={(open) => !open && setReopeningState(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <RotateCcw className="size-4 text-amber-600" />
              Reopen Setup Item for Re-Verification
            </DialogTitle>
            <DialogDescription className="text-xs">
              Flagging a change pins this item back into Today&apos;s Tasks while keeping previous completion history intact.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmReopen} className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">What changed on the jobsite?</Label>
              <select
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value as SetupReopenReason)}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
              >
                {REOPEN_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Notes for Foreman</Label>
              <textarea
                rows={3}
                value={reopenNotes}
                onChange={(e) => setReopenNotes(e.target.value)}
                placeholder="e.g. Crew shifted to Level 4 east wing — reverify fall anchor points and guardrails."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setReopeningState(null)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submittingAction}
                className="text-xs bg-amber-600 hover:bg-amber-700 text-white font-semibold"
              >
                Reopen Item
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* History Timeline Dialog */}
      <Dialog
        open={Boolean(historyState)}
        onOpenChange={(open) => !open && setHistoryState(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <History className="size-4 text-primary" />
              Setup Verification Audit Trail
            </DialogTitle>
            <DialogDescription className="text-xs">
              {historyState ? templateMap.get(historyState.templateItemId)?.labelEn : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 max-h-72 overflow-y-auto py-1">
            {(historyState?.history || []).map((entry, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-lg border border-border/70 bg-muted/20 text-xs space-y-1"
              >
                <div className="flex items-center justify-between font-semibold">
                  <span className="capitalize">{entry.action.replace("_", " ")}</span>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {new Date(entry.timestamp).toLocaleString()}
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground">By: {entry.actor}</div>
                {entry.reason && (
                  <div className="text-[11px] text-amber-700 font-medium">
                    Reason: {REOPEN_REASONS.find((r) => r.value === entry.reason)?.label || entry.reason}
                  </div>
                )}
                {entry.notes && <div className="text-[11px] text-foreground">{entry.notes}</div>}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
