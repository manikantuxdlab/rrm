import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

function jsonResponse(payload: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  })
}

function cleanEnvSecret(name: string): string {
  return (Deno.env.get(name) || "").trim().replace(/^["']|["']$/g, "")
}

async function getGoogleAccessToken(): Promise<string> {
  const clientId = cleanEnvSecret("GOOGLE_CLIENT_ID")
  const clientSecret = cleanEnvSecret("GOOGLE_CLIENT_SECRET")
  const refreshToken = cleanEnvSecret("GOOGLE_REFRESH_TOKEN")

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Missing Google OAuth secrets (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN)."
    )
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  })

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  })

  const data = await res.json()
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || "Failed to refresh Google access token")
  }

  return String(data.access_token)
}

/**
 * Converts YYYY-MM-DD + "hh:mm AM/PM" and duration into local RFC3339 timestamps without UTC offset
 * so Google Calendar interprets them natively in the provided IANA `timeZone`.
 */
function buildCalendarStartEnd(dateStr: string, timeStr: string, durationMinutes = 30) {
  const [y, m, d] = dateStr.split("-").map(Number)
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  let hours = 9
  let minutes = 30

  if (match) {
    hours = Number(match[1])
    minutes = Number(match[2])
    const meridiem = match[3].toUpperCase()
    if (meridiem === "PM" && hours < 12) hours += 12
    if (meridiem === "AM" && hours === 12) hours = 0
  }

  const startUtc = new Date(Date.UTC(y, m - 1, d, hours, minutes, 0))
  const endUtc = new Date(startUtc.getTime() + durationMinutes * 60_000)

  const fmt = (dt: Date) => {
    const pad = (n: number) => String(n).padStart(2, "0")
    return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}T${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}:00`
  }

  return { startDateTime: fmt(startUtc), endDateTime: fmt(endUtc) }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405)
  }

  try {
    const body = await req.json()
    const action = body.action === "cancel" ? "cancel" : "create"
    const calendarId = cleanEnvSecret("GOOGLE_CALENDAR_ID") || "primary"
    const accessToken = await getGoogleAccessToken()

    if (action === "cancel") {
      const eventId = String(body.googleEventId || "").trim()
      if (!eventId) {
        return jsonResponse({ ok: false, error: "googleEventId is required to cancel" }, 400)
      }

      const delUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}?sendUpdates=all`
      const delRes = await fetch(delUrl, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      })

      if (!delRes.ok && delRes.status !== 404 && delRes.status !== 410) {
        const errData = await delRes.json().catch(() => ({}))
        throw new Error(errData?.error?.message || `Calendar delete failed (${delRes.status})`)
      }

      return jsonResponse({ ok: true, cancelled: true })
    }

    const title = String(body.title || "RRM Safety Consultation")
    const date = String(body.date || "")
    const time = String(body.time || "09:30 AM")
    const durationMinutes = Number(body.durationMinutes) || 30
    const timeZone =
      String(body.timeZone || "").trim() ||
      Deno.env.get("GOOGLE_CALENDAR_TIMEZONE") ||
      "America/Los_Angeles"
    const description = String(body.description || "")
    const location = String(body.location || "")
    const includeGoogleMeet = body.includeGoogleMeet !== false

    if (!date) {
      return jsonResponse({ ok: false, error: "Meeting date is required (YYYY-MM-DD)" }, 400)
    }

    const { startDateTime, endDateTime } = buildCalendarStartEnd(date, time, durationMinutes)

    const rawAttendees: string[] = Array.isArray(body.attendeeEmails)
      ? body.attendeeEmails.map((e: unknown) => String(e || "").trim()).filter((e: string) => e.includes("@"))
      : []
    const uniqueAttendees = Array.from(new Set(rawAttendees)).map((email) => ({ email }))

    const requestId = `rrm-${date}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`

    const eventPayload: Record<string, unknown> = {
      summary: title,
      description,
      location: location || undefined,
      start: { dateTime: startDateTime, timeZone },
      end: { dateTime: endDateTime, timeZone },
      attendees: uniqueAttendees.length > 0 ? uniqueAttendees : undefined,
      reminders: { useDefault: true },
    }

    if (includeGoogleMeet) {
      eventPayload.conferenceData = {
        createRequest: {
          requestId,
          conferenceSolutionKey: { type: "hangoutsMeet" },
        },
      }
    }

    const insertUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?conferenceDataVersion=1&sendUpdates=all`
    const calRes = await fetch(insertUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(eventPayload),
    })

    const calData = await calRes.json()
    if (!calRes.ok) {
      throw new Error(calData?.error?.message || `Google Calendar API error (${calRes.status})`)
    }

    const videoEntry = Array.isArray(calData?.conferenceData?.entryPoints)
      ? calData.conferenceData.entryPoints.find(
          (ep: { entryPointType?: string; uri?: string }) => ep.entryPointType === "video" && ep.uri
        )
      : null

    const meetingLink = String(calData.hangoutLink || videoEntry?.uri || "")

    return jsonResponse({
      ok: true,
      googleEventId: String(calData.id || ""),
      meetingLink,
      htmlLink: String(calData.htmlLink || ""),
      organizerEmail: String(calData.organizer?.email || ""),
      timeZone,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown Google Meet Edge Function error"
    console.error("[google-calendar-meet] Error:", message)
    return jsonResponse({ ok: false, error: message }, 500)
  }
})
