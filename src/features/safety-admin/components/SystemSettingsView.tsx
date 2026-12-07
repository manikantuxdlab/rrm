import * as React from "react"
import { toast } from "sonner"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { toolboxAdminService } from "@/services"
import {
  Settings2,
  Calendar,
  Lock,
  Save,
  Loader2,
  CheckCircle2,
  ShieldAlert,
} from "lucide-react"

export function SystemSettingsView() {
  const [activeTab, setActiveTab] = React.useState<"toolbox" | "routing">("toolbox")
  
  // Toolbox Schedule & Lock Config State
  const [scheduleConfig, setScheduleConfig] = React.useState<{
    scheduleDay: string
    enforceDayOfWeek: boolean
    oneTalkPerWeek: boolean
    allowForemanDayOverride: boolean
  }>({
    scheduleDay: "Friday",
    enforceDayOfWeek: false,
    oneTalkPerWeek: true,
    allowForemanDayOverride: true,
  })
  const [isLoading, setIsLoading] = React.useState<boolean>(true)
  const [isSaving, setIsSaving] = React.useState<boolean>(false)
  const [saveSuccess, setSaveSuccess] = React.useState<boolean>(false)

  React.useEffect(() => {
    let mounted = true
    async function loadConfig() {
      setIsLoading(true)
      try {
        const conf = await toolboxAdminService.fetchScheduleConfig()
        if (mounted) {
          setScheduleConfig(conf)
        }
      } catch (err) {
        console.error("[SystemSettingsView] Error loading settings:", err)
      } finally {
        if (mounted) setIsLoading(false)
      }
    }
    loadConfig()
    return () => {
      mounted = false
    }
  }, [])

  const handleSave = async () => {
    setIsSaving(true)
    setSaveSuccess(false)
    try {
      const ok = await toolboxAdminService.saveScheduleConfig(scheduleConfig)
      if (ok) {
        setSaveSuccess(true)
        toast.success("Toolbox schedule settings synced to mobile.")
        setTimeout(() => setSaveSuccess(false), 3000)
      } else {
        toast.error("Failed to update settings. Please check connection.")
      }
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/60 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <Settings2 className="size-5" />
            </div>
            <h2 className="text-xl font-bold text-foreground">
              Safety & Compliance Settings
            </h2>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Global policies, mobile attendance schedules, site locking rules & audit parameters
          </p>
        </div>

        {/* Top-Right Save Button */}
        <div className="flex items-center gap-2">
          {saveSuccess && (
            <span className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-bold animate-in fade-in">
              <CheckCircle2 className="size-4" />
              Settings Synced to Mobile
            </span>
          )}
          <Button
            size="sm"
            onClick={handleSave}
            disabled={isSaving || isLoading}
            className="text-xs h-9 px-4 rounded-xl bg-primary text-white font-bold gap-2 shadow-xs cursor-pointer"
          >
            {isSaving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            Save System Settings
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border/60 pb-2">
        <button
          onClick={() => setActiveTab("toolbox")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold text-xs transition-all cursor-pointer ${
            activeTab === "toolbox"
              ? "bg-card text-foreground shadow-xs border border-border/80"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
          }`}
        >
          <Calendar className="size-3.5 text-primary" />
          Toolbox Schedule & Site Lock
        </button>
      </div>

      {isLoading ? (
        <div className="p-16 text-center space-y-3">
          <Loader2 className="size-8 animate-spin mx-auto text-primary" />
          <p className="text-sm font-semibold text-foreground">Loading compliance settings...</p>
        </div>
      ) : activeTab === "toolbox" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Main Controls Card */}
          <div className="md:col-span-2 space-y-6">
            <Card className="rounded-2xl border-border/80 shadow-xs">
              <CardHeader className="pb-3 border-b border-border/60">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Calendar className="size-4 text-primary" />
                  Default Weekly Briefing Day
                </CardTitle>
                <CardDescription className="text-xs">
                  Fallback day used in mobile Today&apos;s Tasks when a foreman has not chosen their own preferred day.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "Any"].map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setScheduleConfig((prev) => ({ ...prev, scheduleDay: day }))}
                      className={`py-3 px-3 rounded-xl border text-xs font-bold text-center transition-all cursor-pointer ${
                        scheduleConfig.scheduleDay === day
                          ? "border-primary bg-primary/10 text-primary shadow-xs"
                          : "border-border/70 bg-card hover:bg-muted/40 text-foreground"
                      }`}
                    >
                      {day === "Any" ? "Any Day of Week" : `Every ${day}`}
                    </button>
                  ))}
                </div>
                <p className="text-[11.5px] text-muted-foreground">
                  Foremen can override this default in the mobile app so their Toolbox Talk appears in <b>Today&apos;s Tasks</b> on their chosen day.
                </p>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-border/80 shadow-xs">
              <CardHeader className="pb-3 border-b border-border/60">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Lock className="size-4 text-primary" />
                  Field Flexibility &amp; Attendance Rules
                </CardTitle>
                <CardDescription className="text-xs">
                  Configure Today&apos;s Tasks day selection and whether attendance recording is open on any day.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                {/* 1. Foreman Day Override */}
                <div className="flex items-start justify-between gap-4 p-4 rounded-xl border border-border/70 bg-muted/10">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-foreground">
                      Allow Foremen to Choose Today&apos;s Tasks Day
                    </div>
                    <div className="text-[11px] text-muted-foreground leading-relaxed">
                      Lets each foreman pick which day of the week their Toolbox Talk appears in Today&apos;s Tasks (falls back to {scheduleConfig.scheduleDay} if unset).
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={scheduleConfig.allowForemanDayOverride}
                    onChange={(e) =>
                      setScheduleConfig((prev) => ({
                        ...prev,
                        allowForemanDayOverride: e.target.checked,
                      }))
                    }
                    className="size-4.5 accent-primary cursor-pointer shrink-0 mt-0.5"
                  />
                </div>

                {/* 2. One Talk Per Week Lock */}
                <div className="flex items-start justify-between gap-4 p-4 rounded-xl border border-border/70 bg-muted/10">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-foreground">
                      1 Talk Per Week per Site Lock
                    </div>
                    <div className="text-[11px] text-muted-foreground leading-relaxed">
                      Once attendance is certified for an active jobsite, the mobile module marks that week completed until Monday 00:00. Foremen can still view the signed PDF.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={scheduleConfig.oneTalkPerWeek}
                    onChange={(e) =>
                      setScheduleConfig((prev) => ({
                        ...prev,
                        oneTalkPerWeek: e.target.checked,
                      }))
                    }
                    className="size-4.5 accent-primary cursor-pointer shrink-0 mt-0.5"
                  />
                </div>

                {/* 3. Optional Strict Day Lock (OFF by default) */}
                <div className="flex items-start justify-between gap-4 p-4 rounded-xl border border-border/70 bg-muted/10">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-foreground">
                      Strict Scheduled-Day Lock (Off by Default)
                    </div>
                    <div className="text-[11px] text-muted-foreground leading-relaxed">
                      When unchecked (recommended), foremen can open a talk and record attendance on any day of the week, even if scheduled for another day. Enable only to restrict attendance to {scheduleConfig.scheduleDay} only.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={scheduleConfig.enforceDayOfWeek}
                    onChange={(e) =>
                      setScheduleConfig((prev) => ({
                        ...prev,
                        enforceDayOfWeek: e.target.checked,
                      }))
                    }
                    className="size-4.5 accent-primary cursor-pointer shrink-0 mt-0.5"
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Information & Preview Card */}
          <div className="space-y-4">
            <Card className="rounded-2xl border-primary/30 bg-primary/5 p-5 shadow-xs">
              <div className="flex items-center gap-2 mb-2">
                <ShieldAlert className="size-4 text-primary" />
                <h4 className="text-xs font-bold text-primary uppercase tracking-wider">
                  Live Mobile Rules Preview
                </h4>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                These rules sync to connected foreman devices for Today&apos;s Tasks and attendance recording:
              </p>

              <div className="mt-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-primary/15">
                  <span className="text-muted-foreground">Default Day:</span>
                  <Badge variant="outline" className="font-bold border-primary/30">
                    {scheduleConfig.scheduleDay}
                  </Badge>
                </div>
                <div className="flex items-center justify-between pb-2 border-b border-primary/15">
                  <span className="text-muted-foreground">Foreman Day Choice:</span>
                  <span className={`font-bold ${scheduleConfig.allowForemanDayOverride ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>
                    {scheduleConfig.allowForemanDayOverride ? "Allowed (Today's Tasks)" : "Admin Default Only"}
                  </span>
                </div>
                <div className="flex items-center justify-between pb-2 border-b border-primary/15">
                  <span className="text-muted-foreground">Attendance Access:</span>
                  <span className={`font-bold ${!scheduleConfig.enforceDayOfWeek ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600"}`}>
                    {scheduleConfig.enforceDayOfWeek ? `Strict (${scheduleConfig.scheduleDay}s only)` : "Any Day (Unlocked)"}
                  </span>
                </div>
                <div className="flex items-center justify-between pb-2 border-b border-primary/15">
                  <span className="text-muted-foreground">Duplicate Lock:</span>
                  <span className={`font-bold ${scheduleConfig.oneTalkPerWeek ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600"}`}>
                    {scheduleConfig.oneTalkPerWeek ? "Enabled (1/Week)" : "Disabled"}
                  </span>
                </div>
              </div>
            </Card>

            <Card className="rounded-2xl border-border/80 bg-card p-4 space-y-2 text-xs text-muted-foreground shadow-2xs">
              <div className="font-bold text-foreground">💡 How Flexible Scheduling Works:</div>
              <p className="leading-relaxed">
                Each foreman can pick their preferred day so the Toolbox Talk appears in <b>Today&apos;s Tasks</b> on that day, while still being able to open and record attendance on any other day of the week.
              </p>
              <p className="leading-relaxed">
                Once a jobsite submits attendance for the week, switching to another jobsite allows attendance there if not yet covered.
              </p>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  )
}
