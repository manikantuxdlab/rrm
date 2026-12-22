import * as React from "react"
import { Play, Pause, Trash2, Mic } from "lucide-react"

interface VoiceAudioPlayerProps {
  audioUri: string
  duration?: number
  label?: string
  onRemove?: () => void
}

export function VoiceAudioPlayer({
  audioUri,
  duration = 0,
  label = "Foreman Field Voice Recording",
  onRemove,
}: VoiceAudioPlayerProps) {
  const [isPlaying, setIsPlaying] = React.useState(false)
  const [currentTime, setCurrentTime] = React.useState(0)
  const [audioDuration, setAudioDuration] = React.useState(duration || 0)
  const audioRef = React.useRef<HTMLAudioElement | null>(null)

  const togglePlay = () => {
    if (!audioRef.current) return
    if (isPlaying) {
      audioRef.current.pause()
      setIsPlaying(false)
    } else {
      audioRef.current.volume = 1.0
      if (audioRef.current.ended || audioRef.current.currentTime >= (audioDuration || 1)) {
        audioRef.current.currentTime = 0
      }
      audioRef.current.play().catch((err) => console.warn("[VoiceAudioPlayer] Playback error:", err))
      setIsPlaying(true)
    }
  }

  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0 || !isFinite(secs)) secs = 0
    const m = Math.floor(secs / 60)
    const s = Math.floor(secs % 60)
    return `${m}:${s < 10 ? "0" : ""}${s}`
  }

  return (
    <div
      className={`flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-orange-500/10 border border-orange-500/30 text-xs shadow-2xs transition-all ${
        isPlaying ? "ring-2 ring-orange-500/30 bg-orange-500/15" : ""
      }`}
    >
      <audio
        ref={audioRef}
        src={audioUri}
        preload="auto"
        onLoadedMetadata={() => {
          if (audioRef.current?.duration && !isNaN(audioRef.current.duration) && isFinite(audioRef.current.duration)) {
            setAudioDuration(audioRef.current.duration)
          }
        }}
        onTimeUpdate={() => {
          if (audioRef.current) {
            setCurrentTime(audioRef.current.currentTime)
            if (audioRef.current.duration && !isNaN(audioRef.current.duration) && isFinite(audioRef.current.duration)) {
              setAudioDuration(audioRef.current.duration)
            }
          }
        }}
        onEnded={() => {
          setIsPlaying(false)
          setCurrentTime(0)
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />

      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={togglePlay}
          className={`size-8 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer shadow-xs active:scale-95 ${
            isPlaying
              ? "bg-[#ea580c] text-white ring-2 ring-orange-400"
              : "bg-[#f95721] hover:bg-[#ea580c] text-white"
          }`}
          title={isPlaying ? "Pause voice note" : "Listen to exact voice recording"}
        >
          {isPlaying ? (
            <Pause className="size-3.5 fill-current" />
          ) : (
            <Play className="size-3.5 fill-current ml-0.5" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-bold text-[11px] text-foreground tracking-tight flex items-center gap-1.5 truncate">
              <Mic className="size-3 text-[#f95721] shrink-0" />
              <span className="truncate">{label}</span>
            </span>
            <span className="text-[10px] font-mono text-muted-foreground font-bold shrink-0">
              {formatTime(currentTime)} / {formatTime(audioDuration || duration || 3)}
            </span>
          </div>

          {/* Equalizer animation bar when playing */}
          <div className="flex items-center gap-1 h-3 mt-1">
            <span
              className={`w-1 bg-[#f95721] rounded-full transition-all duration-150 ${
                isPlaying ? "h-3 animate-bounce delay-75" : "h-1 opacity-60"
              }`}
            />
            <span
              className={`w-1 bg-[#f95721] rounded-full transition-all duration-150 ${
                isPlaying ? "h-3.5 animate-bounce delay-150" : "h-1.5 opacity-60"
              }`}
            />
            <span
              className={`w-1 bg-[#f95721] rounded-full transition-all duration-150 ${
                isPlaying ? "h-2.5 animate-bounce delay-100" : "h-1 opacity-60"
              }`}
            />
            <span
              className={`w-1 bg-[#f95721] rounded-full transition-all duration-150 ${
                isPlaying ? "h-4 animate-bounce delay-200" : "h-2 opacity-60"
              }`}
            />
            <span
              className={`w-1 bg-[#f95721] rounded-full transition-all duration-150 ${
                isPlaying ? "h-2 animate-bounce delay-75" : "h-1 opacity-60"
              }`}
            />
            <span
              className={`w-1 bg-[#f95721] rounded-full transition-all duration-150 ${
                isPlaying ? "h-3 animate-bounce delay-150" : "h-1.5 opacity-60"
              }`}
            />
            <span
              className={`w-1 bg-[#f95721] rounded-full transition-all duration-150 ${
                isPlaying ? "h-1.5 animate-bounce delay-100" : "h-1 opacity-60"
              }`}
            />
          </div>
        </div>
      </div>

      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="size-7 rounded-lg text-rose-600 hover:bg-rose-500/10 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          title="Remove voice note"
        >
          <Trash2 className="size-3" />
        </button>
      )}
    </div>
  )
}

const DEFAULT_AUDIO_KEYS = [
  "audioUri",
  "audioUrl",
  "audio_uri",
  "audio_url",
  "voiceUri",
  "voiceUrl",
  "voice_uri",
  "voice_url",
  "voiceNoteUri",
  "voiceNoteUrl",
  "recordingUri",
  "recordingUrl",
]

/**
 * Picks the first non-empty audio/voice URI string from an object using preferred keys first,
 * then falling back to standard audio/voice field names.
 */
export function pickAudioUri(
  obj: Record<string, any> | null | undefined,
  preferredKeys: string[] = []
): string | null {
  if (!obj || typeof obj !== "object") return null
  for (const key of [...preferredKeys, ...DEFAULT_AUDIO_KEYS]) {
    const val = obj[key]
    if (typeof val === "string" && val.trim()) {
      return val.trim()
    }
  }
  return null
}

export interface ExtractedVoiceRecording {
  audioUri: string
  duration: number
  label: string
}

/**
 * Extracts all unique top-level voice recordings from a submission's `data` payload.
 */
export function extractAllVoiceRecordings(
  data: Record<string, any> | null | undefined
): ExtractedVoiceRecording[] {
  if (!data || typeof data !== "object") return []

  const seen = new Set<string>()
  const results: ExtractedVoiceRecording[] = []

  const addIfPresent = (uri: unknown, duration: unknown, label: string) => {
    if (typeof uri !== "string") return
    const trimmed = uri.trim()
    if (!trimmed || seen.has(trimmed)) return
    seen.add(trimmed)
    results.push({
      audioUri: trimmed,
      duration: Number(duration) || 0,
      label,
    })
  }

  const narrativeKeys = [
    "descriptionAudioUri",
    "descriptionAudioUrl",
    "hazardAudioUri",
    "hazardAudioUrl",
    "beforeAudioUri",
    "beforeAudioUrl",
    "narrativeAudioUri",
    "narrativeAudioUrl",
  ]
  for (const key of narrativeKeys) {
    addIfPresent(
      data[key],
      data.descriptionAudioDuration || data.audioDuration || data.voiceDuration,
      "Observation / Narrative Voice Note"
    )
  }

  const actionKeys = [
    "correctiveActionAudioUri",
    "correctiveActionAudioUrl",
    "actionAudioUri",
    "actionAudioUrl",
    "afterAudioUri",
    "afterAudioUrl",
    "remediationAudioUri",
    "remediationAudioUrl",
  ]
  for (const key of actionKeys) {
    addIfPresent(
      data[key],
      data.correctiveActionAudioDuration || data.actionAudioDuration,
      "Corrective Action Voice Note"
    )
  }

  for (const key of DEFAULT_AUDIO_KEYS) {
    addIfPresent(
      data[key],
      data.audioDuration || data.voiceDuration || data.duration,
      "Foreman Field Voice Recording"
    )
  }

  const listKeys = ["audioRecordings", "voiceNotes", "recordings"]
  for (const listKey of listKeys) {
    const arr = data[listKey]
    if (Array.isArray(arr)) {
      arr.forEach((entry: any, idx: number) => {
        if (typeof entry === "string") {
          addIfPresent(entry, 0, `Field Voice Recording #${idx + 1}`)
        } else if (entry && typeof entry === "object") {
          addIfPresent(
            pickAudioUri(entry),
            entry.duration || entry.audioDuration,
            entry.label || `Field Voice Recording #${idx + 1}`
          )
        }
      })
    }
  }

  return results
}

export function VoiceRecordingsSection({
  data,
  title = "Attached Field Voice Recordings",
}: {
  data: Record<string, any> | null | undefined
  title?: string
}) {
  const recordings = React.useMemo(() => extractAllVoiceRecordings(data), [data])
  if (recordings.length === 0) return null

  return (
    <div className="space-y-2">
      <span className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground block">
        {title}
      </span>
      <div className="space-y-2">
        {recordings.map((rec, idx) => (
          <VoiceAudioPlayer
            key={`${rec.audioUri}-${idx}`}
            audioUri={rec.audioUri}
            duration={rec.duration}
            label={rec.label}
          />
        ))}
      </div>
    </div>
  )
}
