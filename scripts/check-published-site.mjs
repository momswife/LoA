import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { isDeepStrictEqual } from "node:util"
import { checkPreV5Urls } from "./check-pre-v5-urls.mjs"

const site = new URL("https://momswife.github.io/LoA/")
const vault = "aerathon---eternal-labyrinths"
const shortLinks = {
  "hearthward-compact": `${vault}/ii.-the-living-atlas/09.-organizations,-companies--and--associations/i.-civic-defense--and--emergency-service/01.-the-hearthward-compact`,
  "malarthain-stronghold-map": `${vault}/explore-locations`,
}
const dossier = `${vault}/iv.-forbidden-archives/01.-the-black-writ`
const publicIndex = "static/contentIndex.json"
const explorerIndex = "static/explorerIndex.json"
const excludedPath =
  /(?:^|\/)(?:private|templates|\.obsidian)(?:\/|$)|(?:^|\/)agents\.(?:md|html)$/i

function checkArticleSectionStyles(css) {
  // The emitted stylesheet is minified. Ignore whitespace and declaration order.
  const rules = css.replace(/\s+/gu, "")
  const errors = []
  const divider =
    /article>\.markdown-preview-view>hr:not\(\.record-header-divider,\.record-footer-divider\)\{([^{}]*)\}/u
  const dividerStyle = rules.match(divider)?.[1] ?? ""
  if (
    !/\bwidth:3\.25rem(?:;|$)/u.test(dividerStyle) ||
    !/\bmargin-inline:auto(?:;|$)/u.test(dividerStyle)
  ) {
    errors.push("Article sections need short, centered dividers shared across page types.")
  }
  if (
    !/articlehr:has\(\+:is\(h3,h4,h5,h6\)\)\{[^{}]*margin-block:var\(--lorevault-stack-gap\)(?:;|\})/u.test(
      rules,
    )
  ) {
    errors.push("Article subsection dividers need compact block spacing.")
  }
  if (
    !/article>\.markdown-preview-view>h2\{[^{}]*border-bottom:0(?:;|\})/u.test(rules) ||
    !/article>\.markdown-preview-view>h2::?after\{[^{}]*width:3rem(?:;|\})/u.test(rules)
  ) {
    errors.push("Major article headings need a short underline shared across page types.")
  }
  if (
    !/@media(?:(?:alland)?not\(min-width:1200px\)|\(width<1200px\))\{(?:[^{}]*\{[^{}]*\})*?articleh2\{[^{}]*margin-top:1\.75rem(?:;|\})/u.test(
      rules,
    )
  ) {
    errors.push("Major article headings need extra top spacing on phones and tablets.")
  }
  return errors
}

async function checkArtifact(directory) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true })
  const files = new Set(
    entries
      .filter((entry) => entry.isFile())
      .map((entry) => path.relative(directory, path.join(entry.parentPath, entry.name)))
      .map((relativePath) => relativePath.split(path.sep).join("/")),
  )
  const errors = []
  const excludedCount = [...files].filter((file) => excludedPath.test(file)).length
  if (excludedCount) {
    errors.push(`Found ${excludedCount} file(s) in excluded publishing paths.`)
  }

  const required = [
    "index.html",
    "sitemap.xml",
    "index.xml",
    publicIndex,
    explorerIndex,
    `${dossier}.html`,
    `${vault}/malarthain-stronghold.png`,
    ...Object.entries(shortLinks).flatMap(([alias, slug]) => [`${alias}.html`, `${slug}.html`]),
  ]
  const missing = required.filter((file) => !files.has(file))
  if (missing.length) {
    errors.push(`Missing required output files: ${missing.join(", ")}`)
    return errors
  }

  const read = (file) => readFile(path.join(directory, file), "utf8")
  const [home, sitemap, rss, dossierHtml, indexText, explorerText] = await Promise.all(
    ["index.html", "sitemap.xml", "index.xml", `${dossier}.html`, publicIndex, explorerIndex].map(
      read,
    ),
  )
  if (!home.includes(`data-basepath="${site.pathname.slice(0, -1)}"`)) {
    errors.push(`Homepage is missing the ${site.pathname} base path.`)
  }
  const stylesheet = home.match(/(index-[\w-]+\.css)"/u)?.[1]
  const script = home.match(/(postscript-[\w-]+\.js)"/u)?.[1]
  if (!files.has(stylesheet) || !files.has(script)) {
    errors.push("Homepage is missing a generated stylesheet or script.")
  }
  if (files.has(stylesheet)) errors.push(...checkArticleSectionStyles(await read(stylesheet)))

  const publishedSlugs = Object.values(shortLinks)
  if (!publishedSlugs.every((slug) => sitemap.includes(`<loc>${new URL(slug, site).href}</loc>`))) {
    errors.push("Sitemap is missing known published pages.")
  }
  if (!rss.includes(`<link>${site.href.slice(0, -1)}</link>`) || !rss.includes("<item>")) {
    errors.push("RSS is missing the Lore Vault channel or its items.")
  }

  for (const [alias, slug] of Object.entries(shortLinks)) {
    const redirect = await read(`${alias}.html`)
    const target = redirect.match(/<meta http-equiv="refresh" content="0;\s*url=([^"]+)"/i)?.[1]
    const sourceUrl = new URL(alias, site)
    if (
      !target ||
      !URL.canParse(target, sourceUrl) ||
      new URL(target, sourceUrl).href !== new URL(slug, site).href
    ) {
      errors.push(`Short link ${site.pathname}${alias} must redirect to ${slug}.`)
    }
  }

  if (!dossierHtml.includes('<section class="spoiler-gate"')) {
    errors.push("The unlisted dossier is missing its reader spoiler gate.")
  }
  const dossierUrl = new URL(dossier, site).href
  if (sitemap.includes(dossierUrl) || rss.includes(dossierUrl)) {
    errors.push("The unlisted dossier appears in the sitemap or RSS feed.")
  }

  let index
  try {
    index = JSON.parse(indexText)
  } catch {
    errors.push(`${publicIndex} is not valid JSON.`)
    return errors
  }
  if (!index || typeof index !== "object" || Array.isArray(index)) {
    errors.push(`${publicIndex} must be an object keyed by page slug.`)
    return errors
  }
  if (
    !Object.hasOwn(index, "index") ||
    !publishedSlugs.every((slug) => {
      const content = index[slug]?.content
      return typeof content === "string" && content.trim()
    })
  ) {
    errors.push(`${publicIndex} is missing the homepage or known searchable text.`)
  }
  if (Object.hasOwn(index, dossier)) {
    errors.push("The unlisted dossier appears in the public search index.")
  }
  try {
    const explorer = JSON.parse(explorerText)
    const expected = Object.fromEntries(
      Object.entries(index).map(([key, entry]) => [
        key,
        {
          slug: entry?.slug,
          title: entry?.title,
          ...(entry?.filePath !== undefined && { filePath: entry.filePath }),
        },
      ]),
    )
    if (
      !Object.values(expected).every(
        (entry) => typeof entry.slug === "string" && typeof entry.title === "string",
      ) ||
      !isDeepStrictEqual(explorer, expected)
    ) {
      errors.push(
        `${explorerIndex} must contain the same public pages with only navigation fields.`,
      )
    }
  } catch {
    errors.push(`${explorerIndex} is not valid JSON.`)
  }
  const missingPages = Object.keys(index)
    .map((slug) => `${slug}.html`)
    .filter((file) => !files.has(file))
  if (missingPages.length) {
    errors.push(
      `Search index references ${missingPages.length} missing HTML file(s): ${missingPages.slice(0, 5).join(", ")}`,
    )
  }
  const compatibilityErrors = await checkPreV5Urls(directory)
  if (compatibilityErrors.length) {
    errors.push(
      `Pre-v5 compatibility check failed (${compatibilityErrors.length} issue(s)):\n${compatibilityErrors.slice(0, 8).join("\n")}`,
    )
  }
  return errors
}

try {
  const errors = await checkArtifact(path.resolve(process.argv[2] ?? "public"))
  if (errors.length) {
    console.error(errors.join("\n"))
    process.exitCode = 1
  } else {
    console.log("Publishing artifact check passed.")
  }
} catch (error) {
  console.error(`Could not verify publishing artifact: ${error.message}`)
  process.exitCode = 1
}
