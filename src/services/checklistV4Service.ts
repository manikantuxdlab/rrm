import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import {
  V4_CHECKLIST_SEED_ITEMS,
  normalizeTradeToV4,
} from "@/data/checklistV4Data"
import type {
  ChecklistItem,
  JobsiteSetupItemState,
  JobsiteTradeAssignment,
  SetupAuditHistoryEntry,
  SetupItemStatus,
  SetupReopenReason,
} from "@/types"

const mapTemplateRow = (r: Record<string, unknown>): ChecklistItem => ({
  id: String(r.id || ""),
  tradeSpecific: String(r.trade || "General Contractor"),
  checklistPhase:
    r.checklist_phase === "one_time_setup" ? "one_time_setup" : "daily_check",
  sectionTitle: String(r.section_title || ""),
  triggerType: (r.trigger_type as ChecklistItem["triggerType"]) || "daily_active",
  triggerKey: String(r.trigger_key || ""),
  renewalIntervalDays:
    typeof r.renewal_interval_days === "number"
      ? r.renewal_interval_days
      : null,
  renewalRuleNote: String(r.renewal_rule_note || ""),
  revisitOnChange: r.revisit_on_change !== false,
  category: (r.category as ChecklistItem["category"]) || "housekeeping",
  labelEn: String(r.label_en || ""),
  labelEs: String(r.label_es || r.label_en || ""),
  oshaRef: String(r.osha_ref || "1926 Standard"),
  jobsiteId: r.jobsite_id ? String(r.jobsite_id) : null,
  sortOrder: Number(r.sort_order ?? 0),
  isActive: r.is_active !== false,
  status: "unanswered",
})

const toTemplateRow = (item: ChecklistItem, idx: number, jobsiteId?: string | null) => ({
  id: item.id,
  trade: normalizeTradeToV4(item.tradeSpecific || "General Contractor"),
  checklist_phase: item.checklistPhase || "daily_check",
  section_title: item.sectionTitle || "",
  trigger_type:
    item.triggerType ||
    (item.checklistPhase === "one_time_setup" ? "pre_work" : "daily_active"),
  trigger_key: item.triggerKey || "",
  renewal_interval_days: item.renewalIntervalDays ?? null,
  renewal_rule_note: item.renewalRuleNote || "",
  revisit_on_change: item.revisitOnChange ?? item.checklistPhase === "one_time_setup",
  category: item.category || "housekeeping",
  label_en: item.labelEn,
  label_es: item.labelEs || item.labelEn,
  osha_ref: item.oshaRef || "1926 Standard",
  jobsite_id: jobsiteId === undefined ? item.jobsiteId ?? null : jobsiteId,
  sort_order: item.sortOrder ?? idx + 1,
  is_active: item.isActive !== false,
  updated_at: new Date().toISOString(),
})

const mapTradeAssignmentRow = (r: Record<string, unknown>): JobsiteTradeAssignment => ({
  id: String(r.id || ""),
  jobsiteId: String(r.jobsite_id || ""),
  trade: String(r.trade || ""),
  workStatus:
    (r.work_status as JobsiteTradeAssignment["workStatus"]) || "pending_setup",
  isActiveToday: Boolean(r.is_active_today),
  activeOperations: Array.isArray(r.active_operations)
    ? (r.active_operations as string[])
    : [],
  startedAt: r.started_at ? String(r.started_at) : null,
  updatedAt: r.updated_at ? String(r.updated_at) : null,
})

const mapSetupStateRow = (r: Record<string, unknown>): JobsiteSetupItemState => {
  const rawStatus = (r.status as SetupItemStatus) || "pending"
  const nextDue = r.next_due_at ? String(r.next_due_at) : null
  const isRenewalDue =
    rawStatus === "completed" &&
    nextDue &&
    !Number.isNaN(new Date(nextDue).getTime()) &&
    new Date(nextDue).getTime() <= Date.now()

  return {
    id: String(r.id || ""),
    jobsiteId: String(r.jobsite_id || ""),
    trade: String(r.trade || ""),
    templateItemId: String(r.template_item_id || ""),
    status: isRenewalDue ? "renewal_due" : rawStatus,
    completedAt: r.completed_at ? String(r.completed_at) : null,
    completedBy: r.completed_by ? String(r.completed_by) : null,
    nextDueAt: nextDue,
    reopenReason: (r.reopen_reason as SetupReopenReason) || null,
    reopenNotes: r.reopen_notes ? String(r.reopen_notes) : null,
    reopenedAt: r.reopened_at ? String(r.reopened_at) : null,
    reopenedBy: r.reopened_by ? String(r.reopened_by) : null,
    history: Array.isArray(r.history)
      ? (r.history as SetupAuditHistoryEntry[])
      : [],
  }
}

export const checklistV4Service = {
  /**
   * Fetch master (or site-scoped) checklist templates from Supabase, falling back to V4 seed items.
   */
  async fetchTemplates(jobsiteId?: string): Promise<ChecklistItem[]> {
    if (!isSupabaseConfigured) {
      return V4_CHECKLIST_SEED_ITEMS
    }

    try {
      let query = supabase
        .from("checklist_templates")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })

      if (jobsiteId && jobsiteId !== "global") {
        query = query.or(`jobsite_id.is.null,jobsite_id.eq.${jobsiteId}`)
      } else {
        query = query.is("jobsite_id", null)
      }

      const { data, error } = await query
      if (error) {
        console.warn("[checklistV4Service] fetchTemplates fallback:", error.message)
        return V4_CHECKLIST_SEED_ITEMS
      }

      if (!data || data.length === 0) {
        return V4_CHECKLIST_SEED_ITEMS
      }

      return data.map((row) => mapTemplateRow(row as Record<string, unknown>))
    } catch (err) {
      console.warn("[checklistV4Service] fetchTemplates exception:", err)
      return V4_CHECKLIST_SEED_ITEMS
    }
  },

  /**
   * Seed all 517 V4 items across 20 trades into public.checklist_templates (chunked upsert).
   */
  async seedV4MasterLibrary(): Promise<{ ok: boolean; count: number; error?: string }> {
    if (!isSupabaseConfigured) {
      return { ok: false, count: 0, error: "Supabase not configured" }
    }

    try {
      const rows = V4_CHECKLIST_SEED_ITEMS.map((item, idx) =>
        toTemplateRow(item, idx, null)
      )
      const chunkSize = 100
      for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = rows.slice(i, i + chunkSize)
        const { error } = await supabase
          .from("checklist_templates")
          .upsert(chunk, { onConflict: "id" })
        if (error) {
          return { ok: false, count: i, error: error.message }
        }
      }
      return { ok: true, count: rows.length }
    } catch (err: unknown) {
      return {
        ok: false,
        count: 0,
        error: err instanceof Error ? err.message : "Failed to seed V4 library",
      }
    }
  },

  async saveTemplateItem(
    item: ChecklistItem,
    jobsiteId?: string | null
  ): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured) return { ok: false, error: "Supabase not configured" }
    try {
      const row = toTemplateRow(item, item.sortOrder ?? 999, jobsiteId)
      const { error } = await supabase
        .from("checklist_templates")
        .upsert(row, { onConflict: "id" })
      if (error) return { ok: false, error: error.message }
      return { ok: true }
    } catch (err: unknown) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to save checklist template",
      }
    }
  },

  async bulkSaveTemplateItems(
    items: ChecklistItem[],
    mode: "replace" | "append",
    jobsiteId?: string | null
  ): Promise<{ ok: boolean; count: number; error?: string }> {
    if (!isSupabaseConfigured) return { ok: false, count: 0, error: "Supabase not configured" }
    try {
      if (mode === "replace") {
        let del = supabase.from("checklist_templates").delete()
        del =
          jobsiteId && jobsiteId !== "global"
            ? del.eq("jobsite_id", jobsiteId)
            : del.is("jobsite_id", null)
        const { error: delErr } = await del
        if (delErr) return { ok: false, count: 0, error: delErr.message }
      }

      const rows = items.map((item, idx) => toTemplateRow(item, idx, jobsiteId))
      const chunkSize = 100
      for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = rows.slice(i, i + chunkSize)
        const { error } = await supabase
          .from("checklist_templates")
          .upsert(chunk, { onConflict: "id" })
        if (error) return { ok: false, count: i, error: error.message }
      }
      return { ok: true, count: rows.length }
    } catch (err: unknown) {
      return {
        ok: false,
        count: 0,
        error: err instanceof Error ? err.message : "Bulk save failed",
      }
    }
  },

  async deleteTemplateItem(id: string): Promise<boolean> {
    if (!isSupabaseConfigured) return false
    const { error } = await supabase
      .from("checklist_templates")
      .delete()
      .eq("id", id)
    if (error) {
      console.error("[checklistV4Service] deleteTemplateItem error:", error.message)
      return false
    }
    return true
  },

  /**
   * Fetch multi-trade assignments for one or all jobsites.
   */
  async fetchJobsiteTrades(jobsiteId?: string): Promise<JobsiteTradeAssignment[]> {
    if (!isSupabaseConfigured) return []
    try {
      let query = supabase
        .from("jobsite_trades")
        .select("*")
        .order("trade", { ascending: true })
      if (jobsiteId && jobsiteId !== "global") {
        query = query.eq("jobsite_id", jobsiteId)
      }
      const { data, error } = await query
      if (error) {
        console.warn("[checklistV4Service] fetchJobsiteTrades:", error.message)
        return []
      }
      return (data || []).map((row) => mapTradeAssignmentRow(row as Record<string, unknown>))
    } catch {
      return []
    }
  },

  /**
   * Assign trades to a jobsite and auto-provision pending One-Time Setup items in jobsite_setup_item_states.
   */
  async syncJobsiteTrades(
    jobsiteId: string,
    rawTrades: string[]
  ): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured || !jobsiteId || jobsiteId === "global") {
      return { ok: true }
    }

    const normalizedTrades = Array.from(
      new Set(rawTrades.map((t) => normalizeTradeToV4(t)).filter(Boolean))
    )

    try {
      const existing = await this.fetchJobsiteTrades(jobsiteId)
      const existingByTrade = new Map(existing.map((e) => [e.trade, e]))

      const toDelete = existing
        .filter((e) => !normalizedTrades.includes(e.trade))
        .map((e) => e.id)

      if (toDelete.length > 0) {
        await supabase.from("jobsite_trades").delete().in("id", toDelete)
      }

      if (normalizedTrades.length > 0) {
        const upsertRows = normalizedTrades.map((trade) => {
          const prev = existingByTrade.get(trade)
          return {
            id: prev?.id || `jt-${jobsiteId}-${trade.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
            jobsite_id: jobsiteId,
            trade,
            work_status: prev?.workStatus || "pending_setup",
            is_active_today: prev?.isActiveToday ?? true,
            active_operations: prev?.activeOperations || [],
            started_at: prev?.startedAt || null,
            updated_at: new Date().toISOString(),
          }
        })

        const { error: tradeErr } = await supabase
          .from("jobsite_trades")
          .upsert(upsertRows, { onConflict: "jobsite_id,trade" })

        if (tradeErr) {
          console.warn("[checklistV4Service] jobsite_trades upsert warning:", tradeErr.message)
        }
      }

      // Auto-provision One-Time Jobsite Setup items for all assigned trades
      const allTemplates = await this.fetchTemplates(jobsiteId)
      const setupItems = allTemplates.filter(
        (item) =>
          item.checklistPhase === "one_time_setup" &&
          normalizedTrades.includes(normalizeTradeToV4(item.tradeSpecific || ""))
      )

      if (setupItems.length > 0) {
        const existingStates = await this.fetchSetupStates(jobsiteId)
        const existingItemIds = new Set(existingStates.map((s) => s.templateItemId))
        const missingSetupRows = setupItems
          .filter((item) => !existingItemIds.has(item.id))
          .map((item) => ({
            id: `jss-${jobsiteId}-${item.id}`,
            jobsite_id: jobsiteId,
            trade: normalizeTradeToV4(item.tradeSpecific || "General Contractor"),
            template_item_id: item.id,
            status: "pending",
            history: [],
            updated_at: new Date().toISOString(),
          }))

        if (missingSetupRows.length > 0) {
          const chunkSize = 100
          for (let i = 0; i < missingSetupRows.length; i += chunkSize) {
            await supabase
              .from("jobsite_setup_item_states")
              .upsert(missingSetupRows.slice(i, i + chunkSize), {
                onConflict: "jobsite_id,template_item_id",
              })
          }
        }
      }

      // Sync backward-compatible customChecklist JSON onto jobsites for legacy readers
      const tradeItemsForSite = allTemplates.filter((item) =>
        normalizedTrades.length === 0
          ? false
          : normalizedTrades.includes(normalizeTradeToV4(item.tradeSpecific || ""))
      )

      if (tradeItemsForSite.length > 0) {
        const { data: siteRow } = await supabase
          .from("jobsites")
          .select("emergency_hospital")
          .eq("id", jobsiteId)
          .maybeSingle()

        const currentHospital =
          (siteRow?.emergency_hospital as Record<string, unknown> | null) || {}
        await supabase
          .from("jobsites")
          .update({
            assigned_trades: normalizedTrades,
            trade: normalizedTrades.join(", "),
            emergency_hospital: {
              ...currentHospital,
              customChecklist: tradeItemsForSite,
            },
            updated_at: new Date().toISOString(),
          })
          .eq("id", jobsiteId)
      }

      return { ok: true }
    } catch (err: unknown) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to sync jobsite trades",
      }
    }
  },

  async updateJobsiteTradeActivity(
    jobsiteId: string,
    trade: string,
    updates: Partial<Pick<JobsiteTradeAssignment, "isActiveToday" | "workStatus" | "activeOperations">>
  ): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured) return { ok: false, error: "Supabase not configured" }
    try {
      const payload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      }
      if (updates.isActiveToday !== undefined) payload.is_active_today = updates.isActiveToday
      if (updates.workStatus !== undefined) {
        payload.work_status = updates.workStatus
        if (updates.workStatus === "active") {
          payload.started_at = new Date().toISOString()
        }
      }
      if (updates.activeOperations !== undefined) {
        payload.active_operations = updates.activeOperations
      }

      const { error } = await supabase
        .from("jobsite_trades")
        .update(payload)
        .eq("jobsite_id", jobsiteId)
        .eq("trade", trade)

      if (error) return { ok: false, error: error.message }
      return { ok: true }
    } catch (err: unknown) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to update trade activity",
      }
    }
  },

  async fetchSetupStates(jobsiteId?: string): Promise<JobsiteSetupItemState[]> {
    if (!isSupabaseConfigured) return []
    try {
      let query = supabase
        .from("jobsite_setup_item_states")
        .select("*")
        .order("updated_at", { ascending: false })
      if (jobsiteId && jobsiteId !== "global") {
        query = query.eq("jobsite_id", jobsiteId)
      }
      const { data, error } = await query
      if (error) {
        console.warn("[checklistV4Service] fetchSetupStates:", error.message)
        return []
      }
      return (data || []).map((row) => mapSetupStateRow(row as Record<string, unknown>))
    } catch {
      return []
    }
  },

  async completeSetupItem(
    state: JobsiteSetupItemState,
    actor: string,
    renewalIntervalDays?: number | null,
    notes?: string
  ): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured) return { ok: false, error: "Supabase not configured" }
    try {
      const nowIso = new Date().toISOString()
      const nextDueAt =
        renewalIntervalDays && renewalIntervalDays > 0
          ? new Date(Date.now() + renewalIntervalDays * 86400000).toISOString()
          : null

      const entry: SetupAuditHistoryEntry = {
        action: "completed",
        status: "completed",
        actor,
        reason: null,
        notes: notes || "",
        timestamp: nowIso,
      }

      const { error } = await supabase
        .from("jobsite_setup_item_states")
        .upsert(
          {
            id: state.id,
            jobsite_id: state.jobsiteId,
            trade: state.trade,
            template_item_id: state.templateItemId,
            status: "completed",
            completed_at: nowIso,
            completed_by: actor,
            next_due_at: nextDueAt,
            reopen_reason: null,
            reopen_notes: null,
            history: [...(state.history || []), entry],
            updated_at: nowIso,
          },
          { onConflict: "jobsite_id,template_item_id" }
        )

      if (error) return { ok: false, error: error.message }
      return { ok: true }
    } catch (err: unknown) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to complete setup item",
      }
    }
  },

  async reopenSetupItem(
    state: JobsiteSetupItemState,
    reason: SetupReopenReason,
    notes: string,
    actor: string
  ): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured) return { ok: false, error: "Supabase not configured" }
    try {
      const nowIso = new Date().toISOString()
      const entry: SetupAuditHistoryEntry = {
        action: "reopened",
        status: "reopened",
        actor,
        reason,
        notes: notes.trim(),
        timestamp: nowIso,
      }

      const { error } = await supabase
        .from("jobsite_setup_item_states")
        .upsert(
          {
            id: state.id,
            jobsite_id: state.jobsiteId,
            trade: state.trade,
            template_item_id: state.templateItemId,
            status: "reopened",
            reopen_reason: reason,
            reopen_notes: notes.trim(),
            reopened_at: nowIso,
            reopened_by: actor,
            history: [...(state.history || []), entry],
            updated_at: nowIso,
          },
          { onConflict: "jobsite_id,template_item_id" }
        )

      if (error) return { ok: false, error: error.message }
      return { ok: true }
    } catch (err: unknown) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to reopen setup item",
      }
    }
  },
}
