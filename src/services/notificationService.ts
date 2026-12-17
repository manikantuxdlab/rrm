import { supabase, isSupabaseConfigured } from "@/lib/supabase"

export interface SendSmsResult {
  ok: boolean
  sid?: string
  to?: string
  error?: string
  code?: number | string
}

async function extractEdgeFunctionError(error: unknown, fallback: string): Promise<string> {
  if (error && typeof error === "object" && "context" in error) {
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === "function") {
      try {
        const body = await ctx.clone().json()
        if (body && typeof body.error === "string" && body.error.trim()) {
          return body.error
        }
      } catch {
        // Ignore JSON parse error and fall through to default message
      }
    }
  }
  if (error instanceof Error && error.message) return error.message
  return fallback
}

/**
 * Dispatches an SMS via the deployed Supabase `send-sms` Edge Function (Twilio).
 */
export async function sendSmsAlert(params: {
  to: string
  message: string
  submissionId?: string
}): Promise<SendSmsResult> {
  const to = params.to.trim()
  const message = params.message.trim()

  if (!to) {
    return { ok: false, error: "Please enter a valid mobile phone number first." }
  }
  if (!message) {
    return { ok: false, error: "SMS message body cannot be empty." }
  }
  if (!isSupabaseConfigured) {
    return { ok: false, error: "Supabase is not configured in .env." }
  }

  try {
    const { data, error } = await supabase.functions.invoke("send-sms", {
      body: { to, message, submissionId: params.submissionId },
    })

    if (error) {
      const msg = await extractEdgeFunctionError(error, "Failed to send SMS via Edge Function.")
      return { ok: false, error: msg }
    }

    if (data && data.success) {
      return { ok: true, sid: data.sid, to: data.to || to }
    }

    return {
      ok: false,
      error: (data && typeof data.error === "string" && data.error) || "SMS dispatch did not succeed.",
      code: data?.code,
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unexpected error sending SMS.",
    }
  }
}

/**
 * Dispatches a test routing verification email via Supabase `send-email` (with local fallback).
 */
export async function sendTestRoutingEmail(params: {
  to: string
  companyName: string
}): Promise<{ ok: boolean; error?: string }> {
  const to = params.to.trim()
  if (!to) {
    return { ok: false, error: "Please enter a recipient email address first." }
  }
  if (!isSupabaseConfigured) {
    return { ok: false, error: "Supabase is not configured in .env." }
  }

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px;">
      <h2 style="margin: 0 0 8px 0; color: #111827; font-size: 18px;">RRM Safety • Notification Routing Test</h2>
      <p style="margin: 0 0 12px 0; color: #4b5563; font-size: 14px; line-height: 1.5;">
        This test email confirms that automated safety and claim email routing is active for <strong>${params.companyName}</strong>.
      </p>
      <p style="margin: 0; color: #6b7280; font-size: 12px;">Sent at ${new Date().toISOString()}</p>
    </div>
  `

  try {
    const { error } = await supabase.functions.invoke("send-email", {
      body: {
        type: "account_updated",
        to,
        fullName: params.companyName,
        companyName: params.companyName,
        html,
      },
    })

    if (!error) return { ok: true }

    const res = await fetch("/api/send-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to,
        subject: `[TEST] Notification Routing Verified • ${params.companyName}`,
        html,
      }),
    })
    if (res.ok) return { ok: true }

    const msg = await extractEdgeFunctionError(error, "Failed to dispatch test email.")
    return { ok: false, error: msg }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to dispatch test email.",
    }
  }
}
