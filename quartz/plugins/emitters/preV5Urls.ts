import { constants } from "node:fs"
import { copyFile, mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import type { BuildCtx } from "../../util/ctx"
import type { FilePath } from "../../util/path"
import type { QuartzEmitterPluginInstance } from "../types"
import type { ProcessedContent } from "../vfile"
import manifest from "./preV5Urls.json"

const vault = "aerathon---eternal-labyrinths"
type LegacyPage = { from: string[]; to: string; title?: string }
const htmlRoutes: LegacyPage[] = [...manifest.redirects, ...manifest.notices]
const assetRoutes = Object.entries(manifest.assets)

const legacyPrefix = /^(?:Aerathon(?:---|-)Eternal-Labyrinths|tags)\//
const publicPrefix = /^(?:aerathon---eternal-labyrinths|tags)\//
const unsafeSegment = /^(?:\.{1,2}|private|templates|\.obsidian)$/i

function validatePath(file: string, prefix: RegExp) {
  if (
    !prefix.test(file) ||
    /[\\:"<>|?#]/.test(file) ||
    file.split("/").some((segment) => !segment || unsafeSegment.test(segment))
  ) {
    throw new Error(`Invalid compatibility path: ${file}`)
  }
}

function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

function routeHref(from: string, to: string) {
  const folder = to.endsWith("/index.html")
  const route = folder ? path.posix.dirname(to) : to.slice(0, -".html".length)
  const relative = path.posix.relative(path.posix.dirname(from), route)
  const escaped = relative.split("/").map(encodeURIComponent).join("/")
  return `./${escaped}${folder && escaped ? "/" : ""}`
}

function pageHtml(from: string, route: LegacyPage) {
  const notice = route.title
  const heading = notice ? escapeHtml(notice) : "This page has moved"
  const href = escapeHtml(routeHref(from, route.to))
  const redirect = notice
    ? ""
    : `<link rel="canonical" href="${href}">\n<meta http-equiv="refresh" content="0; url=${href}">`
  const explanation = notice
    ? "<p>This address belonged to an earlier version of the Lore Vault. Browse the current archive for related records.</p>"
    : ""
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${heading}</title>
${redirect}
</head>
<body>
<main>
<h1>${heading}</h1>
${explanation}
<p><a href="${href}">Continue to the current archive</a></p>
</main>
</body>
</html>
`
}

async function* emitPages(ctx: BuildCtx, content: ProcessedContent[]): AsyncGenerator<FilePath> {
  // The dispatcher has already built public pages, including generated folder and tag indexes.
  const publicPages = new Set(
    content
      .filter(([, file]) => file.data.unlisted !== true)
      .map(([, file]) => `${file.data.slug}.html`),
  )
  for (const route of htmlRoutes) {
    validatePath(route.to, publicPrefix)
    if (!publicPages.has(route.to)) {
      throw new Error(`Compatibility destination must be a published page: ${route.to}`)
    }
    for (const file of route.from) {
      validatePath(file, legacyPrefix)
      const output = path.join(ctx.argv.output, file) as FilePath
      await mkdir(path.dirname(output), { recursive: true })
      await writeFile(output, pageHtml(file, route), { flag: "wx" })
      yield output
    }
  }
}

async function* emitAssets(
  ctx: BuildCtx,
  _content: ProcessedContent[],
  emitted: Set<string>,
): AsyncGenerator<FilePath> {
  for (const [file, canonical] of assetRoutes) {
    validatePath(file, legacyPrefix)
    validatePath(canonical, publicPrefix)
    if (!emitted.has(canonical)) {
      throw new Error(`Compatibility destination must be a published asset: ${canonical}`)
    }
    const output = path.join(ctx.argv.output, file) as FilePath
    await mkdir(path.dirname(output), { recursive: true })
    await copyFile(path.join(ctx.argv.output, canonical), output, constants.COPYFILE_EXCL)
    yield output
  }
}

function extendEmitter(
  emitter: QuartzEmitterPluginInstance,
  emitCompatibility: typeof emitAssets,
): QuartzEmitterPluginInstance {
  return {
    ...emitter,
    async *emit(ctx, content, resources) {
      const emitted = new Set<string>()
      for await (const file of await emitter.emit(ctx, content, resources)) {
        emitted.add(path.relative(ctx.argv.output, file).split(path.sep).join("/"))
        yield file
      }
      if (content.some(([, file]) => file.data.slug === `${vault}/index`)) {
        yield* emitCompatibility(ctx, content, emitted)
      }
    },
  }
}

export function addPreV5Urls(emitters: QuartzEmitterPluginInstance[]) {
  // Append compatibility output after the corresponding emitter to avoid races with it.
  for (const [name, emitCompatibility] of [
    ["AliasRedirects", emitPages],
    ["Assets", emitAssets],
  ] as const) {
    const index = emitters.findIndex((emitter) => emitter.name === name)
    if (index === -1) throw new Error(`The pre-v5 URLs require the ${name} emitter`)
    emitters[index] = extendEmitter(emitters[index], emitCompatibility)
  }
}
