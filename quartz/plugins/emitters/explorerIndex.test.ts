import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import type { BuildCtx } from "../../util/ctx"
import type { FilePath, FullSlug } from "../../util/path"
import type { StaticResources } from "../../util/resources"
import { contentIndexFile, explorerIndexFile, searchTitlesFile } from "../../util/siteIndexes"
import { defaultProcessedContent } from "../vfile"
import { withExplorerIndex } from "./explorerIndex"

test("search previews use public metadata without copying it into the Explorer index", async (t) => {
  const output = await mkdtemp(path.join(os.tmpdir(), "vault-search-preview-"))
  t.after(() => rm(output, { recursive: true, force: true }))
  const records = [
    { slug: "vault/explore-locations", title: "Vault Map", description: "Explore the city." },
    {
      slug: "vault/city",
      title: "City",
      recordType: "Settlement Record",
      summary: "City summary.",
      aliases: ["  Old   City ", "City", "Old City"],
    },
    { slug: "vault/spoiler", title: "Sealed", spoiler: true, summary: "Gated details." },
    { slug: "vault/hidden", title: "Hidden", summary: "Unlisted details." },
  ]
  const content = records.map(({ slug, ...frontmatter }) =>
    defaultProcessedContent({
      slug: slug as FullSlug,
      relativePath: `${slug}.md` as FilePath,
      frontmatter: { tags: [], ...frontmatter },
      unlisted: slug === "vault/hidden",
    }),
  )
  const emitter = withExplorerIndex({
    name: "ContentIndex",
    async emit() {
      const destination = path.join(output, contentIndexFile) as FilePath
      await mkdir(path.dirname(destination), { recursive: true })
      const indexed = records
        .slice(0, 3)
        .map(({ slug, title }) => [slug, { slug, title, filePath: `${slug}.md` }])
      await writeFile(destination, JSON.stringify(Object.fromEntries(indexed)))
      return [destination]
    },
  })

  const emitted: string[] = []
  for await (const file of await emitter.emit(
    { argv: { output } } as BuildCtx,
    content,
    {} as StaticResources,
  )) {
    emitted.push(path.basename(file))
  }
  assert.deepEqual(emitted, ["contentIndex.json", "explorerIndex.json", "searchTitles.json"])
  const readIndex = async (file: string) =>
    JSON.parse(await readFile(path.join(output, file), "utf8"))
  const search = await readIndex(contentIndexFile)
  const explorer = await readIndex(explorerIndexFile)
  assert.deepEqual(search["vault/explore-locations"].preview, {
    type: "Interactive map",
    summary: "Explore the city.",
  })
  assert.deepEqual(search["vault/city"].preview, {
    type: "Settlement Record",
    summary: "City summary.",
  })
  assert.equal(search["vault/spoiler"].preview, undefined)
  assert.equal(search["vault/hidden"], undefined)
  assert.equal(explorer["vault/city"].preview, undefined)
  assert.deepEqual(await readIndex(searchTitlesFile), [
    ["vault/explore-locations", "Vault Map"],
    ["vault/city", "City", ["Old City"]],
  ])
})
