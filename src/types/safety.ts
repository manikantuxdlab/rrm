export type Language = "en" | "es"
export type SyncStatus = "draft" | "pending" | "synced" | "failed" | "archived"

export interface JobSite {
  id: string
  name: string
  jobNumber: string
  address: string
  cityStateZip: string
  superintendent: string
  superPhone: string
  gcCompany: string
  gcContact: string
  gcPhone: string
  gcEmail: string
  trade: string
  status: "active" | "completed" | "paused"
  emergencyHospital: {
    name: string
    address: string
    phone: string
    distanceMiles: number
  }
  urgentCare: {
    name: string
    address: string
    phone: string
  }
  musterPoint: string
  utilityEmergency: string
  accessGateInstructions?: string
  companyName?: string
  activeCrewCount: number
  assignedTrades?: string[]
}

export interface Worker {
  id: string
  name: string
  role: string
  phone: string
  trade: string
  active: boolean
  companyName?: string
  jobSiteId?: string | null
  foremanId?: string | null
  foremanName?: string | null
  documentUrl?: string | null
  certifications: {
    name: string
    issuedDate: string
    expiresDate: string
    status: "valid" | "expiring_soon" | "expired"
  }[]
}

export interface ToolboxTalkSection {
  heading: string
  bullets: string[]
}

export interface ToolboxTopic {
  id: string
  number: number
  trade: string
  titleEn: string
  titleEs: string
  durationMinutes: number
  lastCovered?: string
  status?: string
  language?: Language
  keyHazards: string[]
  discussionPoints: string[]
  oshaStandard: string
  recommendedActionItems: string[]
  sections?: ToolboxTalkSection[]
  assignedCompanies?: string[]
}

export type ChecklistPhase = "one_time_setup" | "daily_check"

export type ChecklistTriggerType =
  | "pre_work"
  | "daily_active"
  | "before_new_phase"
  | "when_operation_occurs"
  | "on_incident_or_defect"
  | "scheduled_renewal"

export type SetupReopenReason =
  | "work_area"
  | "phase"
  | "crew"
  | "equipment"
  | "site_conditions"
  | "renewal"

export type SetupItemStatus = "pending" | "completed" | "reopened" | "renewal_due"

export interface ChecklistItem {
  id: string
  category: "ppe" | "housekeeping" | "fall_protection" | "ladders_scaffolds" | "electrical_tools" | "excavation" | "heavy_equipment" | "fire_hazards"
  labelEn: string
  labelEs: string
  tradeSpecific?: string
  checklistPhase?: ChecklistPhase
  sectionTitle?: string
  triggerType?: ChecklistTriggerType
  triggerKey?: string
  renewalIntervalDays?: number | null
  renewalRuleNote?: string
  revisitOnChange?: boolean
  jobsiteId?: string | null
  sortOrder?: number
  isActive?: boolean
  status: "pass" | "fail" | "na" | "unanswered"
  notes?: string
  photoUri?: string
  audioUri?: string
  audioDuration?: number
  severity?: "low" | "medium" | "high" | "critical"
  isArchived?: boolean
  oshaRef?: string
}

export interface JobsiteTradeAssignment {
  id: string
  jobsiteId: string
  trade: string
  workStatus: "pending_setup" | "active" | "standby" | "completed"
  isActiveToday: boolean
  activeOperations: string[]
  startedAt?: string | null
  updatedAt?: string | null
}

export interface SetupAuditHistoryEntry {
  action: "completed" | "reopened" | "renewal_due"
  status: SetupItemStatus
  actor: string
  reason?: SetupReopenReason | null
  notes?: string
  timestamp: string
}

export interface JobsiteSetupItemState {
  id: string
  jobsiteId: string
  trade: string
  templateItemId: string
  status: SetupItemStatus
  completedAt?: string | null
  completedBy?: string | null
  nextDueAt?: string | null
  reopenReason?: SetupReopenReason | null
  reopenNotes?: string | null
  reopenedAt?: string | null
  reopenedBy?: string | null
  history: SetupAuditHistoryEntry[]
}

export type ModuleType =
  | "daily_checklist"
  | "toolbox_talk"
  | "customer_coi"
  | "subcontractor_coi"
  | "claim_alert"
  | "add_equipment"
  | "loss_control"
  | "schedule_meeting"
  | "referral"
  | "near_miss"
  | "jha"
  | "equipment_inspection"

export type AuditApprovalStatus = "pending_approval" | "approved" | "revision_requested" | "rejected"

export interface SubmissionRecord {
  id: string
  moduleType: ModuleType
  title: string
  companyName: string
  foremanName: string
  foremanEmail: string
  jobSiteId: string
  jobSiteName: string
  timestamp: string
  syncStatus: SyncStatus
  data: any
  recipients: string[]
  signatureUri?: string
  pdfGenerated?: boolean
  severity?: "low" | "medium" | "high" | "critical"
  isArchived?: boolean
  approvalStatus?: AuditApprovalStatus
  approvedBy?: string
  approvedAt?: string
  approvalNotes?: string
}

export interface CertificationRecord {
  id: string
  workerId: string
  workerName: string
  companyName: string
  certType: string
  certNumber: string
  issueDate: string
  expirationDate: string
  issuer: string
  cardPhotoUri?: string
  status: "valid" | "expiring_soon" | "expired"
}

export interface EquipmentFleetItem {
  id: string
  companyName: string
  unitNumber: string
  year: string
  make: string
  model: string
  type: string
  vinOrSerial: string
  estimatedValue: number
  dateAdded: string
  status: "active" | "in_repair" | "inspection_due"
  insuranceStatus: "insured" | "pending_backoffice" | "under_review" | "endorsed" | "declined"
  jobSiteId?: string
  jobSiteName?: string
  ownership?: "owned" | "rented" | "sub"
  disclaimerAcknowledged?: boolean
  disclaimerTimestamp?: string
  platePhotoUri?: string
  deliveryPhotoUri?: string
  lastInspectionDate?: string
  photoUri?: string
}

export interface ClientCompany {
  id: string
  name: string
  trade: string
  routingEmail: string
  usersCount: number
  activeJobsCount: number
  safetyScore: number
  status: "active" | "pending_setup" | "on_hold"
  contactPerson: string
  contactPhone: string
  policyNumber: string
  policyExpires: string
  routingConfig?: CompanyRoutingConfig
}

export interface SubcontractorInfo {
  id: string
  name: string
  contact: string
  email: string
  phone: string
  trade: string
  defaultLimits: string
  coiStatus: "approved" | "expiring" | "missing"
  expiresDate: string
}

export interface JHATemplate {
  id: string
  activity: string
  trade: string
  hazards: string[]
  requiredPPE: string[]
  controlMeasures: string[]
}

export interface EmailDispatchLog {
  id: string
  to: string[]
  cc?: string[]
  subject: string
  bodySummary: string
  timestamp: string
  priority: "normal" | "high" | "critical"
  type: string
}

export interface AppUser {
  id: string
  fullName: string
  email: string
  phone: string
  companyId: string
  companyName: string
  role: "foreman" | "boss" | "superintendent" | "super_admin"
  assignedJobsiteIds: string[]
  assignedJobsiteNames: string[]
  languagePreference: Language
  toolboxPreferredDay?: string | null
  status: "active" | "deactivated" | "invited"
  lastActive: string
  submissionsCount: number
  avatarUrl?: string
}

export interface CompanyRoutingConfig {
  companyId: string
  claimAlertEmail: string
  claimAlertPhone: string
  checklistSubmissionsEmail: string
  toolboxRosterEmail: string
  nearMissHazardEmail: string
  coiNotificationEmail: string
  autoCcBroker: boolean
}

export type FAQCategory =
  | "general"
  | "toolbox_talks"
  | "coi_insurance"
  | "incidents_claims"
  | "mobile_app"
  | "osha_compliance"

export type FAQTargetAudience = "all" | "foreman" | "boss" | "super_admin"

export interface FAQItem {
  id: string
  question: string
  answer: string
  category: FAQCategory
  targetAudience: FAQTargetAudience
  orderIndex: number
  status: "published" | "draft" | "archived"
  updatedAt: string
  createdByName?: string
}

export type TicketCategory =
  | "mobile_app"
  | "incident_claim"
  | "coi_billing"
  | "osha_compliance"
  | "jobsite_access"
  | "general"

export type TicketPriority = "low" | "medium" | "high" | "urgent"

export type TicketStatus = "open" | "in_progress" | "waiting_on_user" | "resolved" | "closed"

export type TicketStage =
  | "company_level"
  | "escalated_to_admin"
  | "resolved_by_boss"
  | "resolved_by_admin"

export interface SupportTicketMessage {
  id: string
  ticketId: string
  senderName: string
  senderRole: "foreman" | "boss" | "superintendent" | "super_admin"
  message: string
  createdAt: string
}

export interface SupportTicket {
  id: string
  ticketNumber: string
  subject: string
  description: string
  category: TicketCategory
  priority: TicketPriority
  status: TicketStatus
  stage: TicketStage
  userId?: string | null
  userName: string
  userEmail: string
  userRole: "foreman" | "boss" | "superintendent" | "super_admin"
  companyName: string
  jobsiteName?: string | null
  assignedTo?: string | null
  resolutionNotes?: string | null
  resolvedBy?: string | null
  resolvedAt?: string | null
  createdAt: string
  updatedAt: string
  messages?: SupportTicketMessage[]
}


