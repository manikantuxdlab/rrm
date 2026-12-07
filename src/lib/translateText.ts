/**
 * Lightweight bidirectional English <-> Spanish translation helper.
 * Uses Google Translate dict-chrome-ex client endpoint with MyMemory API fallback.
 * Preserves multi-line structure, blank lines, and bullet prefixes.
 */

const CHUNK_CHAR_LIMIT = 1200

async function translateViaClients5(
  text: string,
  from: "en" | "es",
  to: "en" | "es"
): Promise<string | null> {
  try {
    const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${from}&tl=${to}&q=${encodeURIComponent(
      text
    )}`
    const res = await fetch(url)
    if (!res.ok) return null

    const data: unknown = await res.json()
    if (!Array.isArray(data) || data.length === 0) return null

    if (typeof data[0] === "string") {
      return data.filter((v): v is string => typeof v === "string").join("").trim() || null
    }

    if (Array.isArray(data[0])) {
      const joined = data
        .map((part) => (Array.isArray(part) && typeof part[0] === "string" ? part[0] : ""))
        .join("")
        .trim()
      return joined || null
    }

    return null
  } catch {
    return null
  }
}

async function translateViaMyMemory(
  text: string,
  from: "en" | "es",
  to: "en" | "es"
): Promise<string | null> {
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.slice(0, 480)
    )}&langpair=${from}|${to}`
    const res = await fetch(url)
    if (!res.ok) return null

    const data = (await res.json()) as {
      responseStatus?: number
      quotaFinished?: boolean
      responseData?: { translatedText?: string }
    }

    if (data.quotaFinished || (data.responseStatus && data.responseStatus !== 200)) {
      return null
    }

    const translated = data.responseData?.translatedText?.trim()
    if (!translated || translated.toUpperCase().includes("MYMEMORY WARNING")) {
      return null
    }

    return translated
  } catch {
    return null
  }
}

async function translateChunk(
  text: string,
  from: "en" | "es",
  to: "en" | "es"
): Promise<string> {
  const trimmed = text.trim()
  if (!trimmed || from === to) return text

  const primary = await translateViaClients5(trimmed, from, to)
  if (primary && primary.toLowerCase() !== trimmed.toLowerCase()) {
    return primary
  }

  const fallback = await translateViaMyMemory(trimmed, from, to)
  if (fallback) {
    return fallback
  }

  return primary || text
}

export async function translateText(
  text: string,
  from: "en" | "es",
  to: "en" | "es"
): Promise<string> {
  if (!text.trim() || from === to) return text

  const lines = text.split(/\r?\n/)
  if (lines.length === 1 && text.length <= CHUNK_CHAR_LIMIT) {
    return translateChunk(text, from, to)
  }

  const outLines: string[] = new Array(lines.length).fill("")
  let batchIndices: number[] = []
  let batchTexts: string[] = []
  let batchChars = 0

  const flushBatch = async () => {
    if (batchTexts.length === 0) return
    const joined = batchTexts.join("\n")
    const translated = await translateChunk(joined, from, to)
    const parts = translated.split(/\r?\n/)
    batchIndices.forEach((lineIdx, pos) => {
      const originalLine = lines[lineIdx]
      const bulletMatch = originalLine.match(/^(\s*[•\-*]\s+)/)
      const translatedLine = (parts[pos] ?? originalLine).trim()
      if (bulletMatch) {
        const cleanBody = translatedLine.replace(/^\s*[•\-*]\s+/, "")
        outLines[lineIdx] = `${bulletMatch[1]}${cleanBody}`
      } else {
        outLines[lineIdx] = translatedLine
      }
    })
    batchIndices = []
    batchTexts = []
    batchChars = 0
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const cleanLine = line.replace(/^\s*[•\-*]\s+/, "").trim()
    if (!cleanLine) {
      outLines[i] = line
      continue
    }

    if (batchChars + cleanLine.length + 1 > CHUNK_CHAR_LIMIT && batchTexts.length > 0) {
      await flushBatch()
    }

    batchIndices.push(i)
    batchTexts.push(cleanLine)
    batchChars += cleanLine.length + 1
  }

  await flushBatch()
  return outLines.join("\n")
}
