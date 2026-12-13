import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import type { QuartzEmitterPluginInstance } from "../types"
import type { ProcessedContent } from "../vfile"
import type { BuildCtx } from "../../util/ctx"
import type { FilePath } from "../../util/path"
import { contentIndexFile, explorerIndexFile, searchTitlesFile } from "../../util/siteIndexes"
import type { SearchTitle } from "../../util/siteIndexes"
import { isSpoilerFrontmatter } from "../../util/spoilers"

type IndexEntry = {
  slug: string
  title: string
  filePath?: string
  preview?: { type?: string; summary?: string }
}

function previewText(value: unknown): string | undefined {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() || undefined : undefined
}

async function* emitWithExplorerIndex(
  ctx: BuildCtx,
  content: ProcessedContent[],
  result: ReturnType<NonNullable<QuartzEmitterPluginInstance["partialEmit"]>>,
): AsyncGenerator<FilePath> {
  const emitted = await result
  if (!emitted) return
  for await (const file of emitted) yield file

  // Extend the emitted public search entries, keeping their compact previews
  // out of the Explorer index that is loaded on every page.
  const searchPath = path.join(ctx.argv.output, contentIndexFile)
  const source = await readFile(searchPath, "utf8")
  const index = JSON.parse(source) as Record<string, IndexEntry>
  const titles: SearchTitle[] = []
  for (const [, { data }] of content) {
    if (!data.slug || data.encrypted || data.unlisted || isSpoilerFrontmatter(data.frontmatter)) {
      continue
    }
    const entry = index[data.slug]
    if (!entry || entry.filePath !== data.relativePath) continue

    const frontmatter = data.frontmatter
    const type = data.slug.endsWith("/explore-locations")
      ? "Interactive map"
      : previewText(frontmatter?.recordType)
    const summary = previewText(frontmatter?.summary) ?? previewText(frontmatter?.description)
    if (type || summary) entry.preview = { type, summary }

    const authoredAliases = Array.isArray(frontmatter?.aliases) ? frontmatter.aliases : []
    const aliases = [...new Set(authoredAliases.map(previewText))].filter(
      (alias): alias is string => Boolean(alias) && alias !== entry.title,
    )
    titles.push(aliases.length ? [data.slug, entry.title, aliases] : [data.slug, entry.title])
  }
  await writeFile(searchPath, JSON.stringify(index))

  const entries = Object.entries(index).map(([key, { slug, title, filePath }]) => [
    key,
    { slug, title, filePath },
  ])
  const destination = path.join(ctx.argv.output, explorerIndexFile) as FilePath
  await writeFile(destination, JSON.stringify(Object.fromEntries(entries)))
  yield destination
  const titlesPath = path.join(ctx.argv.output, searchTitlesFile) as FilePath
  await writeFile(titlesPath, JSON.stringify(titles))
  yield titlesPath
}

export function withExplorerIndex(
  emitter: QuartzEmitterPluginInstance,
): QuartzEmitterPluginInstance {
  const { emit, partialEmit } = emitter
  return {
    ...emitter,
    emit: (ctx, content, resources) =>
      emitWithExplorerIndex(ctx, content, emit(ctx, content, resources)),
    partialEmit:
      partialEmit &&
      ((ctx, content, resources, changeEvents) =>
        emitWithExplorerIndex(ctx, content, partialEmit(ctx, content, resources, changeEvents))),
  }
}
