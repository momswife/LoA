import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdir, mkdtemp, rm, unlink, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import preV5Urls from "../quartz/plugins/emitters/preV5Urls.json" with { type: "json" }

const check = fileURLToPath(new URL("./check-published-site.mjs", import.meta.url))
const site = "https://momswife.github.io/LoA"
const vault = "aerathon---eternal-labyrinths"
const compact = `${vault}/ii.-the-living-atlas/09.-organizations,-companies--and--associations/i.-civic-defense--and--emergency-service/01.-the-hearthward-compact`
const map = `${vault}/explore-locations`
const dossier = `${vault}/iv.-forbidden-archives/01.-the-black-writ`
const searchIndex = "static/contentIndex.json"
const explorerIndex = "static/explorerIndex.json"
const searchTitles = "static/searchTitles.json"
const articleSectionStyles = `
article > .markdown-preview-view > h2 { border-bottom: 0; }
article > .markdown-preview-view > h2::after { width: 3rem; }
article > .markdown-preview-view > hr:not(.record-header-divider, .record-footer-divider) {
  margin-inline: auto;
  width: 3.25rem;
}
article hr:has(+ :is(h3, h4, h5, h6)) { margin-block: var(--lorevault-stack-gap); }
article h2 { margin-top: 1.75rem; }
`

function redirect(target) {
  return `<meta http-equiv="refresh" content="0; url=${target}">`
}

function compatibilityPage(route) {
  const cleanPath = route.to.endsWith("/index.html")
    ? route.to.replace(/index\.html$/, "")
    : route.to.replace(/\.html$/, "")
  const target = `/LoA/${cleanPath.split("/").map(encodeURIComponent).join("/")}`
  const metadata =
    "title" in route ? "" : `<link rel="canonical" href="${target}">${redirect(target)}`
  return `<meta name="robots" content="noindex">${metadata}<a href="${target}">Current archive</a>`
}

async function createArtifact(t) {
  const temp = path.resolve(os.tmpdir())
  const directory = await mkdtemp(path.join(temp, "loa-published-site-"))
  t.after(() => {
    assert.equal(path.dirname(path.resolve(directory)), temp)
    assert.ok(path.basename(directory).startsWith("loa-published-site-"))
    return rm(directory, { recursive: true, force: true })
  })

  const write = async (file, content) => {
    const target = path.join(directory, file)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, content)
  }
  const navigation = Object.fromEntries(
    ["index", compact, map, "another-record"].map((slug) => [slug, { slug, title: slug }]),
  )
  const routes = [...preV5Urls.redirects, ...preV5Urls.notices]
  for (const { to } of routes) {
    const slug = to.slice(0, -5)
    navigation[slug] ??= { slug, title: slug }
  }
  const index = Object.fromEntries(
    Object.entries(navigation).map(([slug, entry]) => [
      slug,
      { ...entry, content: "Searchable text." },
    ]),
  )
  const files = {
    "index.html":
      '<link href="./index-f00.css"><script src="./postscript-f00.js"></script><body data-basepath="/LoA"><a href="#vault-content">Skip to content</a><main id="vault-content"></main>',
    "index-f00.css": articleSectionStyles,
    "postscript-f00.js": "void 0",
    "sitemap.xml": `<urlset><loc>${site}/${compact}</loc><loc>${site}/${map}</loc></urlset>`,
    "index.xml": `<rss><channel><link>${site}</link><item></item></channel></rss>`,
    "hearthward-compact.html": redirect(`./${compact}`),
    "malarthain-stronghold-map.html": redirect(`./${map}`),
    [`${compact}.html`]: "<article>Published record</article>",
    [`${map}.html`]: "<article>Map</article>",
    [`${vault}/malarthain-stronghold.png`]: "map attachment",
    [`${vault}/malarthain-stronghold-overview.webp`]: "map overview",
    [`${vault}/map-of-aerathon-overview.webp`]: "map overview",
    [`${dossier}.html`]: '<section class="spoiler-gate"></section>',
    "another-record.html": "<article>Another record</article>",
    [searchIndex]: JSON.stringify(index),
    [explorerIndex]: JSON.stringify(navigation),
    [searchTitles]: JSON.stringify(
      Object.values(navigation).map(({ slug, title }) => [slug, title]),
    ),
  }
  for (const route of routes) {
    files[route.to] ??= "<article>Current record</article>"
    for (const file of route.from) files[file] = compatibilityPage(route)
  }
  for (const [file, target] of Object.entries(preV5Urls.assets)) {
    files[target] ??= "public attachment"
    files[file] = files[target]
  }
  await Promise.all(Object.entries(files).map(([file, content]) => write(file, content)))
  const run = () => spawnSync(process.execPath, [check, directory], { encoding: "utf8" })
  return { directory, write, index, run }
}

test("accepts a generated artifact with the expected routes and discovery boundary", async (t) => {
  const { run } = await createArtifact(t)
  const result = run()
  assert.equal(result.status, 0, result.stderr)
})

test("rejects oversized map overviews and private title records", async (t) => {
  const { write, run } = await createArtifact(t)
  await write(`${vault}/map-of-aerathon-overview.webp`, Buffer.alloc(200_001))
  await write(
    searchTitles,
    JSON.stringify([
      ["index", "index"],
      [dossier, "Sealed"],
    ]),
  )
  const result = run()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /map-of-aerathon-overview\.webp exceeds/)
  assert.match(result.stderr, /searchTitles\.json must contain unique published titles/)
})

test("rejects divider and underline styles limited to articles with a record details block", async (t) => {
  const { write, run } = await createArtifact(t)
  await write(
    "index-f00.css",
    articleSectionStyles.replaceAll(
      "article > .markdown-preview-view",
      ".markdown-preview-view:has(> .record-details)",
    ),
  )
  const result = run()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /short, centered dividers shared across page types/)
  assert.match(result.stderr, /short underline shared across page types/)
})

test("rejects missing subsection divider spacing and a smaller default heading margin", async (t) => {
  const { write, run } = await createArtifact(t)
  await write(
    "index-f00.css",
    articleSectionStyles
      .replace("var(--lorevault-stack-gap)", "var(--lorevault-section-gap)")
      .replace(
        "article h2 { margin-top: 1.75rem; }",
        "article h2 { margin-top: var(--lorevault-section-gap); } " +
          "@media not (min-width: 1200px) { article h2 { margin-top: 1.75rem; } }",
      ),
  )
  const result = run()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /subsection dividers need compact block spacing/)
  assert.match(result.stderr, /headings need the same top margin across screen sizes/)
})

test("rejects missing core files and HTML referenced by the index", async (t) => {
  const { directory, run } = await createArtifact(t)
  await unlink(path.join(directory, "another-record.html"))
  const missingPage = run()
  assert.equal(missingPage.status, 1)
  assert.match(
    missingPage.stderr,
    /Search index references 1 missing HTML file.*another-record.html/,
  )

  await unlink(path.join(directory, "sitemap.xml"))
  const missingSitemap = run()
  assert.equal(missingSitemap.status, 1)
  assert.match(missingSitemap.stderr, /Missing required output files: sitemap.xml/)
})

test("rejects a short link that leaves the Pages base path", async (t) => {
  const { write, run } = await createArtifact(t)
  await write("hearthward-compact.html", redirect(`/${compact}`))
  const result = run()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Short link \/LoA\/hearthward-compact must redirect/)
})

test("rejects excluded output paths and publication of a dossier in discovery files", async (t) => {
  const { write, index, run } = await createArtifact(t)
  await write("nested/private/attachment.png", "fixture")
  await write(`${dossier}.html`, "<article>Missing reader gate</article>")
  await write(
    "index.xml",
    `<rss><channel><link>${site}</link><item><link>${site}/${dossier}</link></item></channel></rss>`,
  )
  await write(searchIndex, JSON.stringify({ ...index, [dossier]: { content: "" } }))
  const result = run()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Found 1 file\(s\) in excluded publishing paths/)
  assert.match(result.stderr, /missing its reader spoiler gate/)
  assert.match(result.stderr, /appears in the sitemap or RSS feed/)
  assert.match(result.stderr, /appears in the public search index/)
})

test("rejects full text in the Explorer index", async (t) => {
  const { write, index, run } = await createArtifact(t)
  await write(explorerIndex, JSON.stringify(index))
  const result = run()
  assert.equal(result.status, 1)
  assert.match(
    result.stderr,
    /explorerIndex\.json must contain the same public pages with only navigation fields/,
  )
})

test("rejects wrong pre-v5 redirects, missing notices, and stale asset copies", async (t) => {
  const { directory, write, run } = await createArtifact(t)
  const redirectFile = "Aerathon-Eternal-Labyrinths/Explore-Locations.html"
  await write(redirectFile, compatibilityPage({ to: `${vault}/index.html` }))
  const notice = preV5Urls.notices[0].from[0]
  await unlink(path.join(directory, notice))
  const attachment = "Aerathon-Eternal-Labyrinths/Map-of-Aerathon.jpg"
  await write(attachment, "stale bytes")
  const result = run()
  assert.equal(result.status, 1)
  assert.ok(result.stderr.includes(`Invalid compatibility page: ${redirectFile}`), result.stderr)
  assert.ok(result.stderr.includes(`Missing compatibility page: ${notice}`), result.stderr)
  assert.ok(
    result.stderr.includes(`must match ${vault}/map-of-aerathon.jpg: ${attachment}`),
    result.stderr,
  )
})
