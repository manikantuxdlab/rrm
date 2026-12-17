import { supabase } from "@/lib/supabase"
import type { ClientCompany, CompanyRoutingConfig } from "@/types"

const fromRow = (r: any): ClientCompany => ({
  id: r.id,
  name: r.name,
  trade: r.trade,
  contactPerson: r.contact_person ?? "",
  contactPhone: r.contact_phone ?? "",
  routingEmail: r.routing_email ?? "",
  policyNumber: r.policy_number ?? "",
  policyExpires: r.policy_expires ?? "",
  safetyScore: r.safety_score,
  status: r.status,
  routingConfig:
    r.routing_config && typeof r.routing_config === "object" && Object.keys(r.routing_config).length > 0
      ? (r.routing_config as CompanyRoutingConfig)
      : undefined,
  activeJobsCount: 0,
  usersCount: 0,
} as ClientCompany)

const toRow = (c: Partial<ClientCompany>, includeRoutingConfig = true) => {
  const row: Record<string, unknown> = {
    name: c.name,
    trade: c.trade,
    contact_person: c.contactPerson,
    contact_phone: c.contactPhone,
    routing_email: c.routingEmail,
    policy_number: c.policyNumber,
    policy_expires: c.policyExpires || null,
    safety_score: c.safetyScore,
    status: c.status,
  }
  if (includeRoutingConfig && c.routingConfig !== undefined) {
    row.routing_config = c.routingConfig
  }
  return row
}

export async function fetchCompanies() {
  const { data, error } = await supabase
    .from("companies").select("*").order("created_at", { ascending: false })
  if (error) throw error
  return (data ?? []).map(fromRow)
}

export async function createCompany(c: Partial<ClientCompany>) {
  const { data, error } = await supabase
    .from("companies").insert(toRow(c)).select().single()
  if (error) throw error
  return fromRow(data)
}

export async function updateCompany(id: string, c: Partial<ClientCompany>) {
  let { data, error } = await supabase
    .from("companies").update(toRow(c, true)).eq("id", id).select().single()
  if (error && error.message?.includes("routing_config")) {
    const retry = await supabase
      .from("companies").update(toRow(c, false)).eq("id", id).select().single()
    data = retry.data
    error = retry.error
  }
  if (error) throw error
  return fromRow(data)
}

export async function deleteCompany(id: string) {
  const { error } = await supabase.from("companies").delete().eq("id", id)
  if (error) throw error
}