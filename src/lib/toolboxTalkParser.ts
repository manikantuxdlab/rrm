import type { ToolboxTalkSection, ToolboxTopic } from "@/types"

const BULLET_PREFIX_RE = /^(?:[•●◦▪▫\-*]|\d+[.)])\s+/

/**
 * Counts literal words excluding bullets, commas, periods, and standalone punctuation,
 * matching the client's 300-400 word specification.
 */
export function countLiteralWords(text: string): number {
  if (!text.trim()) return 0
  const cleaned = text
    .replace(/^[•●◦▪▫\-*]\s+/gm, "")
    .replace(/[.,;:!?()[\]{}"'•●◦▪▫]/g, " ")
  return cleaned
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0 && /[a-zA-Z0-9]/.test(w)).length
}

/**
 * Counts literal words across structured sections.
 */
export function countSectionsWords(sections: ToolboxTalkSection[]): number {
  if (!sections.length) return 0
  const combined = sections
    .map((s) => [s.heading, ...s.bullets].join(" "))
    .join(" ")
  return countLiteralWords(combined)
}

/**
 * Parses structured heading + bullet text into ToolboxTalkSection[].
 */
export function parseSectionsFromText(raw: string): ToolboxTalkSection[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  const sections: ToolboxTalkSection[] = []
  let current: ToolboxTalkSection | null = null

  for (const line of lines) {
    const isBullet = BULLET_PREFIX_RE.test(line)
    const isMarkdownHeading = /^#{1,4}\s+/.test(line)

    if (isMarkdownHeading || (!isBullet && (line.endsWith(":") || line.length <= 75))) {
      const heading = line.replace(/^#{1,4}\s+/, "").replace(/:$/, "").trim()
      if (!heading) continue
      current = { heading, bullets: [] }
      sections.push(current)
      continue
    }

    const bulletText = line.replace(BULLET_PREFIX_RE, "").trim()
    if (!bulletText) continue

    if (!current) {
      current = { heading: "Key Points", bullets: [] }
      sections.push(current)
    }
    current.bullets.push(bulletText)
  }

  return sections.filter((s) => s.heading || s.bullets.length > 0)
}

/**
 * Converts ToolboxTalkSection[] back to clean editable heading + bullet text.
 */
export function formatSectionsToText(sections: ToolboxTalkSection[]): string {
  return sections
    .map((sec) => {
      const bullets = (sec.bullets || []).map((b) => `• ${b}`).join("\n")
      return bullets ? `${sec.heading}\n${bullets}` : sec.heading
    })
    .join("\n\n")
}

/**
 * Derives legacy keyHazards / discussionPoints / recommendedActionItems from structured sections
 * so older consumers remain populated without manual double entry.
 */
export function deriveLegacyFieldsFromSections(
  sections: ToolboxTalkSection[]
): Pick<ToolboxTopic, "keyHazards" | "discussionPoints" | "recommendedActionItems"> {
  const keyHazards: string[] = []
  const discussionPoints: string[] = []
  const recommendedActionItems: string[] = []

  for (const sec of sections) {
    const h = sec.heading.toLowerCase()
    if (h.includes("hazard") || h.includes("risk") || h.includes("why this matters")) {
      keyHazards.push(...sec.bullets)
    } else if (
      h.includes("responsibilit") ||
      h.includes("takeaway") ||
      h.includes("discussion") ||
      h.includes("ppe") ||
      h.includes("action")
    ) {
      recommendedActionItems.push(...sec.bullets)
    } else {
      discussionPoints.push(
        ...sec.bullets.map((b) => (sec.heading ? `${sec.heading}: ${b}` : b))
      )
    }
  }

  return { keyHazards, discussionPoints, recommendedActionItems }
}

/**
 * Converts legacy topic arrays into structured sections when no explicit sections exist.
 */
export function getEffectiveSections(topic: ToolboxTopic): ToolboxTalkSection[] {
  if (topic.sections && topic.sections.length > 0) {
    return topic.sections
  }
  const derived: ToolboxTalkSection[] = []
  if (topic.keyHazards?.length) {
    derived.push({ heading: "Key Hazards Identified", bullets: topic.keyHazards })
  }
  if (topic.discussionPoints?.length) {
    derived.push({ heading: "Meeting Discussion Points", bullets: topic.discussionPoints })
  }
  if (topic.recommendedActionItems?.length) {
    derived.push({ heading: "Required Crew Action Items", bullets: topic.recommendedActionItems })
  }
  return derived
}
