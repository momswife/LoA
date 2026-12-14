import { publicDivisionSlug } from "../util/archiveDivisions"
import type { SearchTitle } from "../util/siteIndexes"
import type { FullSlug } from "../util/path"

const limit = 4

// Resolve stored slugs against the current public titles. Never trust a saved URL or label.
export function recentRecords(saved: unknown, titles: SearchTitle[], current?: string) {
  const slugs = new Set<string>()
  if (current) slugs.add(current)
  if (Array.isArray(saved)) {
    for (const slug of saved) if (typeof slug === "string") slugs.add(slug)
  }
  const valid = new Map(titles.map(([slug, title]) => [slug, title]))
  return [...slugs]
    .flatMap((slug) => {
      const title = valid.get(slug)
      if (!title || !publicDivisionSlug(slug)) return []
      return [{ slug: slug as FullSlug, title }]
    })
    .slice(0, limit + 1)
}

export function visibleHistory(records: ReturnType<typeof recentRecords>, current?: string) {
  return records.filter((record) => record.slug !== current).slice(0, limit)
}
