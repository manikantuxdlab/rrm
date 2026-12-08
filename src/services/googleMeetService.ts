import { supabase, isSupabaseConfigured } from "@/lib/supabase"

export interface CreateGoogleMeetInput {
  title: string
  date: string
  time: string
  durationMinutes?: number
  timeZone?: string
  description?: string
  location?: string
  attendeeEmails?: string[]
  includeGoogleMeet?: boolean
}

export interface CreateGoogleMeetResult {
  ok: boolean
  googleEventId?: string
  meetingLink?: string
  htmlLink?: string
  organizerEmail?: string
  error?: string
}

export function isGoogleMeetUrl(url?: string): boolean {
  return Boolean(url && url.includes("meet.google.com"))
}

async function extractInvokeError(error: unknown, fallback: string): Promise<string> {
  if (!error || typeof error !== "object") return fallback
  const errObj = error as { message?: string; context?: Response }
  if (errObj.context && typeof errObj.context.json === "function") {
    try {
      const body = await errObj.context.clone().json()
      if (body?.error) return String(body.error)
    } catch {
      // fallback to message
    }
  }
  return errObj.message || fallback
}

export const googleMeetService = {
  async createMeeting(input: CreateGoogleMeetInput): Promise<CreateGoogleMeetResult> {
    if (!isSupabaseConfigured) {
      return { ok: false, error: "Supabase is not configured" }
    }

    try {
      const resolvedTimeZone =
        input.timeZone ||
        (typeof Intl !== "undefined"
          ? Intl.DateTimeFormat().resolvedOptions().timeZone
          : "America/Los_Angeles") ||
        "America/Los_Angeles"

      const { data, error } = await supabase.functions.invoke("google-calendar-meet", {
        body: {
          action: "create",
          ...input,
          timeZone: resolvedTimeZone,
        },
      })

      if (error) {
        const msg = await extractInvokeError(error, "Edge function call failed")
        return { ok: false, error: msg }
      }

      if (!data?.ok) {
        return { ok: false, error: data?.error || "Failed to generate Google Meet link" }
      }

      return {
        ok: true,
        googleEventId: data.googleEventId,
        meetingLink: data.meetingLink,
        htmlLink: data.htmlLink,
        organizerEmail: data.organizerEmail,
      }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to connect to Google Meet service",
      }
    }
  },

  async cancelMeeting(googleEventId?: string): Promise<{ ok: boolean; error?: string }> {
    if (!isSupabaseConfigured || !googleEventId) {
      return { ok: true }
    }

    try {
      const { data, error } = await supabase.functions.invoke("google-calendar-meet", {
        body: {
          action: "cancel",
          googleEventId,
        },
      })

      if (error) {
        return { ok: false, error: error.message }
      }

      return { ok: Boolean(data?.ok), error: data?.error }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to cancel Google Calendar event",
      }
    }
  },
}
