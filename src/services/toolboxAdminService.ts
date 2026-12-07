import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import type { ToolboxTopic, ToolboxTalkSection, SubmissionRecord } from "@/types"

const mapTopicRow = (row: Record<string, unknown>): ToolboxTopic => ({
  id: String(row.id || ""),
  number: Number(row.number ?? 1),
  titleEn: String(row.title_en || ""),
  titleEs: String(row.title_es || ""),
  trade: String(row.trade || "General Contractor"),
  oshaStandard: String(row.osha_standard || ""),
  durationMinutes: Number(row.duration_minutes || 15),
  keyHazards: Array.isArray(row.key_hazards) ? (row.key_hazards as string[]) : [],
  discussionPoints: Array.isArray(row.discussion_points) ? (row.discussion_points as string[]) : [],
  recommendedActionItems: Array.isArray(row.recommended_action_items)
    ? (row.recommended_action_items as string[])
    : [],
  sections: Array.isArray(row.sections) ? (row.sections as ToolboxTalkSection[]) : [],
  assignedCompanies: Array.isArray(row.assigned_companies) ? (row.assigned_companies as string[]) : [],
  lastCovered: row.last_covered ? String(row.last_covered) : undefined,
  language: String(row.language || "").toLowerCase() === "es" ? "es" : "en",
  status:
    String(row.status || "").toLowerCase() === "inactive" || row.status === "no"
      ? "inactive"
      : "active",
})

const toTopicRow = (topic: Omit<ToolboxTopic, "id">, id: string, includeLanguage = true) => ({
  id,
  number: topic.number,
  status: topic.status || "active",
  ...(includeLanguage ? { language: topic.language === "es" ? "es" : "en" } : {}),
  title_en: topic.titleEn,
  title_es: topic.titleEs || topic.titleEn,
  trade: topic.trade || "General Contractor",
  osha_standard: topic.oshaStandard || "",
  duration_minutes: topic.durationMinutes || 15,
  key_hazards: topic.keyHazards || [],
  discussion_points: topic.discussionPoints || [],
  recommended_action_items: topic.recommendedActionItems || [],
  sections: topic.sections || [],
  assigned_companies: topic.assignedCompanies || [],
})

export const toolboxAdminService = {
  /**
   * Fetch all safety topics from Supabase
   */
  async fetchTopics(): Promise<ToolboxTopic[]> {
    if (!isSupabaseConfigured) return []

    try {
      const { data, error } = await supabase
        .from("toolbox_topics")
        .select("*")
        .order("trade", { ascending: true })
        .order("number", { ascending: true })

      if (error) {
        console.error("[toolboxAdminService] Error fetching topics:", error.message)
        return []
      }

      return (data || []).map(mapTopicRow)
    } catch (err) {
      console.error("[toolboxAdminService] Unexpected error:", err)
      return []
    }
  },

  /**
   * Add a new safety topic to Supabase
   */
  async createTopic(topic: Omit<ToolboxTopic, "id">): Promise<ToolboxTopic | null> {
    if (!isSupabaseConfigured) return null

    try {
      const id = `tt-${Date.now()}`
      const payload = toTopicRow(topic, id)

      let { data, error } = await supabase
        .from("toolbox_topics")
        .insert(payload)
        .select()
        .single()

      if (error && error.message.toLowerCase().includes("language")) {
        const fallbackPayload = toTopicRow(topic, id, false)
        const retry = await supabase
          .from("toolbox_topics")
          .insert(fallbackPayload)
          .select()
          .single()
        data = retry.data
        error = retry.error
      }

      if (error) {
        console.error("[toolboxAdminService] Error creating topic:", error.message)
        return null
      }

      return mapTopicRow(data)
    } catch (err) {
      console.error("[toolboxAdminService] Topic insert exception:", err)
      return null
    }
  },

  /**
   * Bulk import / upsert topics (chunked for 525+ talks across 21 trades)
   */
  async bulkImportTopics(
    topics: Omit<ToolboxTopic, "id">[],
    mode: "append" | "replace"
  ): Promise<{ ok: boolean; count: number; error?: string }> {
    if (!isSupabaseConfigured) return { ok: false, count: 0, error: "Supabase not configured" }
    if (!topics.length) return { ok: false, count: 0, error: "No topics to import" }

    try {
      if (mode === "replace") {
        const { error: delErr } = await supabase
          .from("toolbox_topics")
          .delete()
          .neq("id", "")
        if (delErr) {
          console.error("[toolboxAdminService] Replace clear error:", delErr.message)
          return { ok: false, count: 0, error: delErr.message }
        }
      }

      const batchStamp = Date.now().toString(36)
      const rows = topics.map((t, idx) => toTopicRow(t, `tt-${batchStamp}-${idx + 1}`))

      const chunkSize = 100
      let omitLanguage = false
      for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = omitLanguage
          ? topics.slice(i, i + chunkSize).map((t, idx) => toTopicRow(t, `tt-${batchStamp}-${i + idx + 1}`, false))
          : rows.slice(i, i + chunkSize)
        let { error } = await supabase.from("toolbox_topics").upsert(chunk)
        if (error && !omitLanguage && error.message.toLowerCase().includes("language")) {
          omitLanguage = true
          const retryChunk = topics
            .slice(i, i + chunkSize)
            .map((t, idx) => toTopicRow(t, `tt-${batchStamp}-${i + idx + 1}`, false))
          const retry = await supabase.from("toolbox_topics").upsert(retryChunk)
          error = retry.error
        }
        if (error) {
          console.error("[toolboxAdminService] Bulk upsert error:", error.message)
          return { ok: false, count: i, error: error.message }
        }
      }

      return { ok: true, count: rows.length }
    } catch (err: unknown) {
      console.error("[toolboxAdminService] Bulk import exception:", err)
      return { ok: false, count: 0, error: err instanceof Error ? err.message : "Bulk import failed" }
    }
  },

  /**
   * Update topic content in Supabase
   */
  async updateTopic(id: string, updates: Partial<ToolboxTopic>): Promise<boolean> {
    if (!isSupabaseConfigured) return false

    try {
      const payload: Record<string, unknown> = {}
      if (updates.number !== undefined) payload.number = updates.number
      if (updates.status !== undefined) payload.status = updates.status
      if (updates.language !== undefined) payload.language = updates.language
      if (updates.titleEn !== undefined) payload.title_en = updates.titleEn
      if (updates.titleEs !== undefined) payload.title_es = updates.titleEs
      if (updates.oshaStandard !== undefined) payload.osha_standard = updates.oshaStandard
      if (updates.trade !== undefined) payload.trade = updates.trade
      if (updates.durationMinutes !== undefined) payload.duration_minutes = updates.durationMinutes
      if (updates.keyHazards !== undefined) payload.key_hazards = updates.keyHazards
      if (updates.discussionPoints !== undefined) payload.discussion_points = updates.discussionPoints
      if (updates.recommendedActionItems !== undefined) payload.recommended_action_items = updates.recommendedActionItems
      if (updates.sections !== undefined) payload.sections = updates.sections
      if (updates.assignedCompanies !== undefined) payload.assigned_companies = updates.assignedCompanies
      if ("lastCovered" in updates) payload.last_covered = updates.lastCovered || null

      let { error } = await supabase
        .from("toolbox_topics")
        .update(payload)
        .eq("id", id)

      if (error && "language" in payload && error.message.toLowerCase().includes("language")) {
        const fallbackPayload = { ...payload }
        delete fallbackPayload.language
        const retry = await supabase
          .from("toolbox_topics")
          .update(fallbackPayload)
          .eq("id", id)
        error = retry.error
      }

      if (error) {
        console.error("[toolboxAdminService] Topic update error:", error.message)
        return false
      }
      return true
    } catch (err) {
      console.error("[toolboxAdminService] Topic update exception:", err)
      return false
    }
  },

  /**
   * Bulk assign selected topics to companies (empty array = Global / All Companies)
   */
  async assignTopicsToCompanies(topicIds: string[], companies: string[]): Promise<boolean> {
    if (!isSupabaseConfigured || topicIds.length === 0) return false

    try {
      const { error } = await supabase
        .from("toolbox_topics")
        .update({ assigned_companies: companies })
        .in("id", topicIds)

      if (error) {
        console.error("[toolboxAdminService] Bulk company assign error:", error.message)
        return false
      }
      return true
    } catch (err) {
      console.error("[toolboxAdminService] Bulk company assign exception:", err)
      return false
    }
  },

  /**
   * Bulk update topic active/inactive status
   */
  async bulkSetTopicsStatus(topicIds: string[], newStatus: "active" | "inactive"): Promise<boolean> {
    if (!isSupabaseConfigured || topicIds.length === 0) return false

    try {
      const { error } = await supabase
        .from("toolbox_topics")
        .update({ status: newStatus })
        .in("id", topicIds)

      if (error) {
        console.error("[toolboxAdminService] Bulk status update error:", error.message)
        return false
      }
      return true
    } catch (err) {
      console.error("[toolboxAdminService] Bulk status exception:", err)
      return false
    }
  },

  /**
   * Bulk delete selected topics
   */
  async bulkDeleteTopics(topicIds: string[]): Promise<boolean> {
    if (!isSupabaseConfigured || topicIds.length === 0) return false

    try {
      const { error } = await supabase
        .from("toolbox_topics")
        .delete()
        .in("id", topicIds)

      if (error) {
        console.error("[toolboxAdminService] Bulk delete error:", error.message)
        return false
      }
      return true
    } catch (err) {
      console.error("[toolboxAdminService] Bulk delete exception:", err)
      return false
    }
  },

  /**
   * Toggle or update active status for a topic
   */
  async setTopicStatus(id: string, newStatus: "active" | "inactive"): Promise<boolean> {
    if (!isSupabaseConfigured) return false

    try {
      const { error } = await supabase
        .from("toolbox_topics")
        .update({ status: newStatus })
        .eq("id", id)

      if (error) {
        console.error("[toolboxAdminService] Status update error:", error.message)
        return false
      }
      return true
    } catch (err) {
      console.error("[toolboxAdminService] Status update exception:", err)
      return false
    }
  },

  /**
   * Toggle or update covered status for a topic (backward compatibility)
   */
  async setTopicCoveredStatus(id: string, isCovered: boolean): Promise<boolean> {
    if (!isSupabaseConfigured) return false

    try {
      const { error } = await supabase
        .from("toolbox_topics")
        .update({ last_covered: isCovered ? new Date().toISOString() : null })
        .eq("id", id)

      if (error) {
        console.error("[toolboxAdminService] Status update error:", error.message)
        return false
      }
      return true
    } catch (err) {
      console.error("[toolboxAdminService] Status update exception:", err)
      return false
    }
  },

  /**
   * Delete a topic from Supabase
   */
  async deleteTopic(id: string): Promise<boolean> {
    if (!isSupabaseConfigured) return false

    try {
      const { error } = await supabase
        .from("toolbox_topics")
        .delete()
        .eq("id", id)

      if (error) {
        console.error("[toolboxAdminService] Topic delete error:", error.message)
        return false
      }
      return true
    } catch (err) {
      console.error("[toolboxAdminService] Topic delete exception:", err)
      return false
    }
  },

  /**
   * Fetch real toolbox talk submissions logged by foremen in the field
   */
  async fetchToolboxSubmissions(): Promise<SubmissionRecord[]> {
    if (!isSupabaseConfigured) return []

    try {
      const { data, error } = await supabase
        .from("submissions")
        .select("*")
        .eq("module_type", "toolbox_talk")
        .order("created_at", { ascending: false })

      if (error) {
        console.error("[toolboxAdminService] Error fetching submissions:", error.message)
        return []
      }

      return (data || []).map((row: Record<string, unknown>) => ({
        id: String(row.id || ""),
        moduleType: row.module_type as SubmissionRecord["moduleType"],
        title: String(row.title || ""),
        companyName: String(row.company_name || ""),
        foremanName: String(row.foreman_name || ""),
        foremanEmail: String(row.foreman_email || ""),
        jobSiteId: String(row.job_site_id || ""),
        jobSiteName: String(row.job_site_name || ""),
        timestamp: row.created_at
          ? new Date(String(row.created_at)).toLocaleString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "Recently",
        syncStatus: (row.sync_status || "synced") as SubmissionRecord["syncStatus"],
        recipients: Array.isArray(row.recipients) ? (row.recipients as string[]) : [],
        data: (row.data as Record<string, unknown>) || {},
        pdfGenerated: true,
      }))
    } catch (err) {
      console.error("[toolboxAdminService] Submissions fetch error:", err)
      return []
    }
  },
  /**
   * Fetch company-wide weekly Toolbox Talk schedule & lock settings
   */
  async fetchScheduleConfig(): Promise<{
    scheduleDay: string
    enforceDayOfWeek: boolean
    oneTalkPerWeek: boolean
    allowForemanDayOverride: boolean
  }> {
    const fallback = {
      scheduleDay: "Friday",
      enforceDayOfWeek: false,
      oneTalkPerWeek: true,
      allowForemanDayOverride: true,
    }

    if (!isSupabaseConfigured) return fallback

    try {
      const { data, error } = await supabase
        .from("jobsites")
        .select("emergency_hospital")
        .eq("id", "global-toolbox-schedule")
        .maybeSingle()

      if (error || !data?.emergency_hospital) {
        return fallback
      }

      const conf = data.emergency_hospital as {
        scheduleDay?: string
        enforceDayOfWeek?: boolean
        oneTalkPerWeek?: boolean
        allowForemanDayOverride?: boolean
      }
      return {
        scheduleDay: conf.scheduleDay || "Friday",
        enforceDayOfWeek: conf.enforceDayOfWeek === true,
        oneTalkPerWeek: conf.oneTalkPerWeek !== false,
        allowForemanDayOverride: conf.allowForemanDayOverride !== false,
      }
    } catch (err) {
      console.error("[toolboxAdminService] Error fetching schedule config:", err)
      return fallback
    }
  },

  /**
   * Update company-wide weekly Toolbox Talk schedule & lock settings
   */
  async saveScheduleConfig(config: {
    scheduleDay: string
    enforceDayOfWeek: boolean
    oneTalkPerWeek: boolean
    allowForemanDayOverride: boolean
  }): Promise<boolean> {
    if (!isSupabaseConfigured) return false

    try {
      const { error } = await supabase.from("jobsites").upsert({
        id: "global-toolbox-schedule",
        name: "Global Toolbox Schedule Settings",
        job_number: "GLOBAL-TOOLBOX-CONFIG",
        company_name: "All Contractors",
        status: "active",
        emergency_hospital: config,
        urgent_care: {},
        updated_at: new Date().toISOString(),
      })

      if (error) {
        console.error("[toolboxAdminService] Error saving schedule config:", error.message)
        return false
      }
      return true
    } catch (err) {
      console.error("[toolboxAdminService] Exception saving schedule config:", err)
      return false
    }
  },
}
