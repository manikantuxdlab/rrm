import * as React from "react"
import { toast } from "sonner"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { GlobalLoader } from "@/components/ui/global-loader"
import type { SubmissionRecord } from "@/types"
import { submissionsService } from "@/services/submissionsService"
import { googleMeetService, isGoogleMeetUrl } from "@/services/googleMeetService"
import {
  Video,
  Phone,
  MapPin,
  Calendar,
  Clock,
  Search,
  ExternalLink,
  Copy,
  Sparkles,
  XCircle,
  RefreshCw,
  Building2,
  User,
  Filter,
} from "lucide-react"

type MeetingFilter = "upcoming" | "all" | "pending_link" | "cancelled"

function toIsoDateToday(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function ScheduledMeetingsView() {
  const [meetings, setMeetings] = React.useState<SubmissionRecord[]>([])
  const [loading, setLoading] = React.useState(true)
  const [filter, setFilter] = React.useState<MeetingFilter>("upcoming")
  const [search, setSearch] = React.useState("")
  const [busyId, setBusyId] = React.useState<string | null>(null)

  const todayIso = React.useMemo(() => toIsoDateToday(), [])

  const loadMeetings = React.useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true)
    try {
      const rows = await submissionsService.fetchAll({ moduleType: "schedule_meeting" })
      setMeetings(rows)
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    let active = true
    submissionsService
      .fetchAll({ moduleType: "schedule_meeting" })
      .then((rows) => {
        if (active) setMeetings(rows)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    const unsubscribe = submissionsService.subscribeToChanges(() => {
      void loadMeetings(false)
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [loadMeetings])

  const stats = React.useMemo(() => {
    let upcoming = 0
    let googleMeet = 0
    let pendingLink = 0
    let cancelled = 0

    meetings.forEach((m) => {
      const status = String(m.data?.bookingStatus || "confirmed")
      const dateStr = String(m.data?.date || "")
      const link = String(m.data?.meetingLink || "")
      const fmt = String(m.data?.meetingFormat || "virtual")

      if (status === "cancelled") {
        cancelled += 1
        return
      }
      if (!dateStr || dateStr >= todayIso) upcoming += 1
      if (isGoogleMeetUrl(link)) googleMeet += 1
      if (fmt === "virtual" && !isGoogleMeetUrl(link)) pendingLink += 1
    })

    return { upcoming, googleMeet, pendingLink, cancelled }
  }, [meetings, todayIso])

  const filteredMeetings = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return meetings.filter((m) => {
      const status = String(m.data?.bookingStatus || "confirmed")
      const dateStr = String(m.data?.date || "")
      const link = String(m.data?.meetingLink || "")
      const fmt = String(m.data?.meetingFormat || "virtual")

      if (filter === "upcoming") {
        if (status === "cancelled") return false
        if (dateStr && dateStr < todayIso) return false
      } else if (filter === "cancelled") {
        if (status !== "cancelled") return false
      } else if (filter === "pending_link") {
        if (status === "cancelled" || fmt !== "virtual" || isGoogleMeetUrl(link)) return false
      }

      if (q) {
        const hay = [
          m.companyName,
          m.jobSiteName,
          m.foremanName,
          m.foremanEmail,
          String(m.data?.reasonLabel || ""),
          String(m.data?.notes || ""),
          dateStr,
        ]
          .join(" ")
          .toLowerCase()
        if (!hay.includes(q)) return false
      }

      return true
    })
  }, [meetings, filter, search, todayIso])

  const handleGenerateGoogleMeet = async (m: SubmissionRecord) => {
    setBusyId(m.id)
    try {
      const res = await googleMeetService.createMeeting({
        title: `SiteFirstCheck: ${m.data?.reasonLabel || "Consultation"} (${m.companyName})`,
        date: String(m.data?.date || todayIso),
        time: String(m.data?.time || "09:30 AM"),
        durationMinutes: Number(m.data?.durationMinutes) || 30,
        location: [m.jobSiteName, m.data?.jobAddress].filter(Boolean).join(" - "),
        description: `Company: ${m.companyName}\nRequested by: ${m.foremanName}\nNotes: ${m.data?.notes || "None"}`,
        attendeeEmails: [m.foremanEmail, ...(m.recipients || [])].filter(Boolean),
        includeGoogleMeet: true,
      })

      if (!res.ok || !res.meetingLink) {
        toast.error("Failed to create Google Meet link", {
          description: res.error || "Check Supabase Edge Function `google-calendar-meet`.",
        })
        return
      }

      const saved = await submissionsService.updateSubmissionData(m.id, {
        meetingLink: res.meetingLink,
        googleEventId: res.googleEventId || "",
        googleHtmlLink: res.htmlLink || "",
        meetingProvider: "google_meet",
        meetError: null,
      })

      if (saved) {
        toast.success("Google Meet link created & saved!", {
          description: res.meetingLink,
        })
        await loadMeetings(false)
      }
    } finally {
      setBusyId(null)
    }
  }

  const handleCancelMeeting = async (m: SubmissionRecord) => {
    setBusyId(m.id)
    try {
      if (m.data?.googleEventId) {
        const cancelRes = await googleMeetService.cancelMeeting(String(m.data.googleEventId))
        if (!cancelRes.ok) {
          toast.warning("Calendar event cleanup notice", {
            description: cancelRes.error,
          })
        }
      }

      const ok = await submissionsService.updateSubmissionData(m.id, {
        bookingStatus: "cancelled",
        cancelledAt: new Date().toISOString(),
      })

      if (ok) {
        toast.success("Meeting cancelled and slot released.")
        await loadMeetings(false)
      } else {
        toast.error("Failed to cancel meeting in database.")
      }
    } finally {
      setBusyId(null)
    }
  }

  const handleCopyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Google Meet link copied to clipboard.")
    } catch {
      toast.error("Could not copy link.")
    }
  }

  if (loading) {
    return <GlobalLoader label="Loading scheduled meetings..." />
  }

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
            <Video className="size-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground">Scheduled Meetings</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Broker consultations booked from mobile with live Google Meet links
            </p>
          </div>
        </div>

        <Button
          size="sm"
          variant="outline"
          onClick={() => void loadMeetings(true)}
          className="h-8 text-xs gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="size-3.5" />
          Refresh
        </Button>
      </div>

      {/* Compact Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <Card className="border-border/70">
          <CardContent className="p-3 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase text-muted-foreground">Upcoming</p>
              <p className="text-lg font-bold text-foreground">{stats.upcoming}</p>
            </div>
            <Calendar className="size-4 text-primary" />
          </CardContent>
        </Card>
        <Card className="border-border/70">
          <CardContent className="p-3 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase text-muted-foreground">Google Meet</p>
              <p className="text-lg font-bold text-emerald-600">{stats.googleMeet}</p>
            </div>
            <Video className="size-4 text-emerald-600" />
          </CardContent>
        </Card>
        <Card className="border-border/70">
          <CardContent className="p-3 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase text-muted-foreground">Pending Meet Link</p>
              <p className="text-lg font-bold text-amber-600">{stats.pendingLink}</p>
            </div>
            <Sparkles className="size-4 text-amber-600" />
          </CardContent>
        </Card>
        <Card className="border-border/70">
          <CardContent className="p-3 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase text-muted-foreground">Cancelled</p>
              <p className="text-lg font-bold text-muted-foreground">{stats.cancelled}</p>
            </div>
            <XCircle className="size-4 text-muted-foreground" />
          </CardContent>
        </Card>
      </div>

      {/* Search & Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, site, foreman, topic..."
            className="w-full h-8 pl-8 pr-3 text-xs rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="size-3.5 text-muted-foreground shrink-0" />
          <select
            aria-label="Filter meetings"
            value={filter}
            onChange={(e) => setFilter(e.target.value as MeetingFilter)}
            className="h-8 text-xs rounded-lg border border-border bg-background px-2.5 text-foreground font-medium focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
          >
            <option value="upcoming">Upcoming ({stats.upcoming})</option>
            <option value="pending_link">Pending Meet Link ({stats.pendingLink})</option>
            <option value="cancelled">Cancelled ({stats.cancelled})</option>
            <option value="all">All Meetings ({meetings.length})</option>
          </select>
        </div>
      </div>

      {/* Meetings Table */}
      <Card className="border-border/70 shadow-none">
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/40 text-muted-foreground uppercase text-[10px] tracking-wider border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Date &amp; Time</th>
                <th className="px-4 py-2.5 font-semibold">Company &amp; Jobsite</th>
                <th className="px-4 py-2.5 font-semibold">Requested By</th>
                <th className="px-4 py-2.5 font-semibold">Topic &amp; Format</th>
                <th className="px-4 py-2.5 font-semibold text-right">Google Meet &amp; Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredMeetings.map((m) => {
                const status = String(m.data?.bookingStatus || "confirmed")
                const isCancelled = status === "cancelled"
                const fmt = String(m.data?.meetingFormat || "virtual")
                const link = String(m.data?.meetingLink || "")
                const isMeet = isGoogleMeetUrl(link)
                const isBusy = busyId === m.id

                return (
                  <tr key={m.id} className="hover:bg-muted/25 transition-colors">
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <div className="font-semibold text-foreground flex items-center gap-1.5">
                        <Calendar className="size-3.5 text-primary" />
                        <span>{String(m.data?.date || "TBD")}</span>
                      </div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                        <Clock className="size-3" />
                        <span>
                          {String(m.data?.time || "TBD")} ({Number(m.data?.durationMinutes) || 30}m)
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-foreground flex items-center gap-1">
                        <Building2 className="size-3 text-muted-foreground shrink-0" />
                        <span>{m.companyName}</span>
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {m.jobSiteName}
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-foreground flex items-center gap-1">
                        <User className="size-3 text-muted-foreground shrink-0" />
                        <span>{m.foremanName}</span>
                      </div>
                      {m.foremanEmail && (
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {m.foremanEmail}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3 align-top space-y-1 max-w-[280px]">
                      <div className="font-medium text-foreground">
                        {String(m.data?.reasonLabel || m.title)}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px] gap-1 font-medium">
                          {fmt === "virtual" ? (
                            <Video className="size-2.5 text-primary" />
                          ) : fmt === "phone" ? (
                            <Phone className="size-2.5" />
                          ) : (
                            <MapPin className="size-2.5" />
                          )}
                          <span>
                            {fmt === "virtual"
                              ? "Google Meet"
                              : fmt === "phone"
                                ? "Phone Call"
                                : "In Person"}
                          </span>
                        </Badge>
                        {isCancelled && (
                          <Badge
                            variant="outline"
                            className="text-[10px] bg-rose-500/10 text-rose-600 border-rose-500/20"
                          >
                            Cancelled
                          </Badge>
                        )}
                      </div>
                      {m.data?.notes && (
                        <p className="text-[11px] text-muted-foreground line-clamp-2">
                          {String(m.data.notes)}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3 align-top text-right">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        {!isCancelled && link && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleCopyLink(link)}
                              title="Copy meeting link"
                              className="h-7 px-2 text-xs cursor-pointer"
                            >
                              <Copy className="size-3" />
                            </Button>
                            <a
                              href={link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90"
                            >
                              <Video className="size-3" />
                              <span>{isMeet ? "Join Google Meet" : "Join"}</span>
                              <ExternalLink className="size-3" />
                            </a>
                          </>
                        )}

                        {!isCancelled && fmt === "virtual" && !isMeet && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void handleGenerateGoogleMeet(m)}
                            className="h-7 px-2.5 text-xs gap-1 border-amber-500/40 text-amber-700 hover:bg-amber-500/10 cursor-pointer"
                          >
                            <Sparkles className="size-3" />
                            <span>{isBusy ? "Creating..." : "Create Meet Link"}</span>
                          </Button>
                        )}

                        {!isCancelled && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => void handleCancelMeeting(m)}
                            className="h-7 px-2 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 cursor-pointer"
                          >
                            Cancel
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}

              {filteredMeetings.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-xs text-muted-foreground">
                    No scheduled meetings match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
