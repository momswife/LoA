import assert from "node:assert/strict"
import { test } from "node:test"
import remarkParse from "remark-parse"
import remarkRehype from "remark-rehype"
import { unified } from "unified"
import { visit } from "unist-util-visit"
import { VFile } from "vfile"
import { CrawlLinks } from "../../../.quartz/plugins/crawl-links/dist/index.js"
import type { BuildCtx } from "../../util/ctx"
import { type FilePath, slugifyFilePath } from "../../util/path"
import { withMapPinLinks } from "./mapPinLinks"

test("an authored map link retains its pin and uses Quartz's resolved page", async () => {
  const vault = "Aerathon - Eternal Labyrinths"
  const source = `${vault}/Guides/Forges.md` as FilePath
  const slug = slugifyFilePath(source)
  const mapSlug = slugifyFilePath(`${vault}/Explore Locations.md` as FilePath)
  const ctx = { allSlugs: [slug, mapSlug] } as BuildCtx
  const file = new VFile("[View on map](<../Explore Locations.md?pin=malarthain-005>)")
  file.data.relativePath = source
  file.data.slug = slug
  const plugin = withMapPinLinks(CrawlLinks({ markdownLinkResolution: "shortest" }))
  const processor = unified().use(remarkParse).use(remarkRehype).use(plugin.htmlPlugins(ctx))
  const html = await processor.run(processor.parse(file), file)

  let verified = false
  visit(html, "element", (link) => {
    if (link.tagName !== "a") return
    assert.equal(link.properties.href, `../../${mapSlug}?pin=malarthain-005`)
    assert.equal(link.properties["data-slug"], mapSlug)
    verified = true
  })
  assert.equal(verified, true)
})
