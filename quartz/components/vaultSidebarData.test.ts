import assert from "node:assert/strict"
import test from "node:test"
import type { QuartzPluginData } from "../plugins/vfile"
import { archiveRoot, publicDivisions } from "../util/archiveDivisions"
import { forbiddenArchivesRoot } from "../util/forbiddenArchives"
import type { FullSlug, FilePath } from "../util/path"
import { recentRecords, visibleHistory } from "./recentRecords"
import { deskData, isPublicPage, isPublicRecord } from "./vaultSidebarData"

const atlas = `${archiveRoot}/${publicDivisions[1].folder}`
function record(path: string, modified = 1, recordType = "") {
  return {
    slug: `${atlas}/${path}` as FullSlug,
    filePath: `content/${path}.md` as FilePath,
    dates: { created: new Date(0), published: new Date(0), modified: new Date(modified) },
    frontmatter: { title: path, recordType, tags: [] },
  } as QuartzPluginData
}

test("only published source records enter sidebar discovery", () => {
  const page = record("record")
  const folder = { ...record("folder/index"), filePath: undefined }
  assert(isPublicRecord(page))
  assert(isPublicPage(folder))
  assert(!isPublicRecord(folder))
  for (const extra of [
    { unlisted: true },
    { encrypted: true },
    { frontmatter: { spoiler: true } },
    { frontmatter: { draft: true } },
    { slug: `${forbiddenArchivesRoot}/restricted` },
    { slug: `${atlas}-copy/record` },
    { slug: undefined },
  ]) {
    assert(!isPublicPage({ ...page, ...extra } as QuartzPluginData))
  }
})

test("the campaign desk counts profiles once and orders real updates ahead of indexes", () => {
  const { updated, counts } = deskData([
    record("city", 5, "Settlement Record"),
    record("delver", 3, "Delver Profile"),
    record("people/i.-peoples--and--lineages/1.-aquaticfolk/01.-sample", 2),
    record("people/i.-peoples--and--lineages/01.-playable-lineage-quick-reference"),
    record("folder/index", 8),
    record("overview", 9),
    record("shelf/∅-overview", 10),
    { ...record("hidden", 11), unlisted: true },
  ])
  assert.deepEqual(counts, { Records: 4, Settlements: 1, Lineages: 1, Delvers: 1 })
  assert.deepEqual(
    updated.map((file) => file.dates?.modified.getTime()),
    [5, 3, 2],
  )
})

test("recent history deduplicates, refreshes titles, and excludes the current record", () => {
  const titles = [1, 2, 3, 4, 5, 6].map((n) => [`${atlas}/${n}`, `Title ${n}`] as [string, string])
  const slugs = titles.map(([slug]) => slug)
  const history = recentRecords([slugs[0], ...slugs], titles, slugs[2])
  assert.deepEqual(
    history.map((item) => item.title),
    ["Title 3", "Title 1", "Title 2", "Title 4", "Title 5"],
  )
  assert.deepEqual(
    visibleHistory(history, slugs[2]).map((item) => item.title),
    ["Title 1", "Title 2", "Title 4", "Title 5"],
  )
  assert.equal(visibleHistory(history).length, 4)
})

test("invalid storage, removed pages and restricted branches cannot supply recent links", () => {
  const forbidden = `${forbiddenArchivesRoot}/index`
  assert.deepEqual(recentRecords({}, []), [])
  assert.deepEqual(
    recentRecords(
      [null, {}, forbidden, `${atlas}/removed`, "https://example.com"],
      [[forbidden, "Private"]],
    ),
    [],
  )
})
