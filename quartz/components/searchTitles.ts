import type { SearchTitle } from "../util/siteIndexes"

function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
}

function rank(name: string, query: string): number {
  const label = normalize(name)
  if (label === query) return 0
  if (label.startsWith(query) || label.includes(` ${query}`)) return 1
  if (label.includes(query)) return 2
  return Infinity
}

export function matchSearchTitles(
  records: SearchTitle[],
  queryText: string,
  divisionPrefix?: string,
  limit = 5,
) {
  const query = normalize(queryText)
  if (!query) return []
  return records
    .filter(([slug]) => !divisionPrefix || slug.startsWith(divisionPrefix))
    .map(([slug, title, aliases = []]) => ({
      slug,
      title,
      rank: Math.min(rank(title, query), ...aliases.map((alias) => rank(alias, query))),
    }))
    .filter((record) => Number.isFinite(record.rank))
    .sort((left, right) => left.rank - right.rank || left.title.localeCompare(right.title))
    .slice(0, limit)
    .map(({ slug, title }) => ({
      slug,
      // Quartz's result renderer expects escaped HTML for highlighted text.
      title: title.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;"),
      content: "",
      tags: [],
    }))
}
