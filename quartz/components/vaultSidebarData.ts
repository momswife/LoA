import type { QuartzPluginData } from "../plugins/vfile"
import { publicDivisionSlug } from "../util/archiveDivisions"
import type { FullSlug } from "../util/path"
import { isSpoilerFrontmatter } from "../util/spoilers"

export type PublicRecord = QuartzPluginData & { slug: FullSlug }

export function isPublicPage(file: QuartzPluginData): file is PublicRecord {
  return !!(
    file.slug &&
    publicDivisionSlug(file.slug) &&
    !file.unlisted &&
    !file.encrypted &&
    !file.frontmatter?.draft &&
    !isSpoilerFrontmatter(file.frontmatter)
  )
}

export function isPublicRecord(file: QuartzPluginData): file is PublicRecord {
  return !!file.filePath && isPublicPage(file)
}

export function deskData(files: QuartzPluginData[]) {
  const records = files
    .filter(isPublicRecord)
    .filter(
      (file) =>
        !file.slug.endsWith("/index") &&
        !file.slug.endsWith("/overview") &&
        !file.slug.includes("/∅"),
    )
  const updated = records
    .filter((file) => file.dates?.modified && Number.isFinite(+file.dates.modified))
    .sort((a, b) => +b.dates!.modified - +a.dates!.modified || a.slug.localeCompare(b.slug))
    .slice(0, 3)
  return {
    updated,
    counts: {
      Records: records.length,
      Settlements: records.filter((file) => file.frontmatter?.recordType === "Settlement Record")
        .length,
      Lineages: records.filter((file) =>
        /\/i\.-peoples--and--lineages\/\d+\.-[^/]+\/\d+\.-[^/]+$/.test(file.slug),
      ).length,
      Delvers: records.filter((file) => file.frontmatter?.recordType === "Delver Profile").length,
    },
  }
}
