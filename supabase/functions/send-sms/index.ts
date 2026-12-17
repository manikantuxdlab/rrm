import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
}

function normalizePhone(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ""
  if (trimmed.startsWith("+")) {
    return "+" + trimmed.slice(1).replace(/\D/g, "")
  }
  const digits = trimmed.replace(/\D/g, "")
  if (digits.length === 10) return `+1${digits}`
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`
  return digits ? `+${digits}` : ""
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }

  try {
    const { to, message, submissionId } = await req.json()
    const normalizedTo = normalizePhone(String(to || Deno.env.get("DEFAULT_CLAIM_SMS_TO") || ""))
    const bodyText = String(message || "").trim()

    if (!normalizedTo || !bodyText) {
      return new Response(
        JSON.stringify({ success: false, error: "Recipient phone 'to' and 'message' are required." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    // Optional server-side allowlist for staging/testing safety
    const allowlistRaw = Deno.env.get("SMS_ALLOWLIST") || ""
    if (allowlistRaw.trim()) {
      const allowed = new Set(
        allowlistRaw
          .split(",")
          .map((n) => normalizePhone(n))
          .filter(Boolean)
      )
      if (!allowed.has(normalizedTo)) {
        return new Response(
          JSON.stringify({
            success: false,
            blocked: true,
            error: `Phone number ${normalizedTo} is not in SMS_ALLOWLIST.`,
          }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        )
      }
    }

    const accountSid = Deno.env.get("TWILIO_ACCOUNT_SID") || ""
    const authToken = Deno.env.get("TWILIO_AUTH_TOKEN") || ""
    const fromNumber = normalizePhone(Deno.env.get("TWILIO_FROM_NUMBER") || "")

    if (!accountSid || !authToken || !fromNumber) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "SMS provider not configured (missing TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, or TWILIO_FROM_NUMBER).",
        }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    const form = new URLSearchParams({
      To: normalizedTo,
      From: fromNumber,
      Body: bodyText,
    })

    const twilioRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      }
    )

    const twilioData = await twilioRes.json()
    if (!twilioRes.ok) {
      return new Response(
        JSON.stringify({
          success: false,
          error: twilioData?.message || `Twilio error (${twilioRes.status})`,
          code: twilioData?.code,
        }),
        { status: twilioRes.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    return new Response(
      JSON.stringify({
        success: true,
        sid: twilioData.sid,
        to: normalizedTo,
        submissionId: submissionId || null,
        sentAt: new Date().toISOString(),
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    )
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: err instanceof Error ? err.message : "Unknown SMS error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    )
  }
})
