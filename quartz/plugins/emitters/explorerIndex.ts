import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import type { QuartzEmitterPluginInstance } from "../types"
import type { BuildCtx } from "../../util/ctx"
import type { FilePath } from "../../util/path"
import { contentIndexFile, explorerIndexFile } from "../../util/siteIndexes"

type IndexEntry = { slug: string; title: string; filePath?: string }

async function* emitWithExplorerIndex(
  ctx: BuildCtx,
  result: ReturnType<NonNullable<QuartzEmitterPluginInstance["partialEmit"]>>,
): AsyncGenerator<FilePath> {
  const emitted = await result
  if (!emitted) return
  for await (const file of emitted) yield file

  // Project the community emitter's finished public index so folder pages,
  // duplicate slugs, and publishing exclusions follow the same rules.
  const source = await readFile(path.join(ctx.argv.output, contentIndexFile), "utf8")
  const index = JSON.parse(source) as Record<string, IndexEntry>
  const entries = Object.entries(index).map(([key, { slug, title, filePath }]) => [
    key,
    { slug, title, filePath },
  ])
  const destination = path.join(ctx.argv.output, explorerIndexFile) as FilePath
  await writeFile(destination, JSON.stringify(Object.fromEntries(entries)))
  yield destination
}

export function withExplorerIndex(
  emitter: QuartzEmitterPluginInstance,
): QuartzEmitterPluginInstance {
  const { emit, partialEmit } = emitter
  return {
    ...emitter,
    emit: (ctx, ...args) => emitWithExplorerIndex(ctx, emit(ctx, ...args)),
    partialEmit:
      partialEmit && ((ctx, ...args) => emitWithExplorerIndex(ctx, partialEmit(ctx, ...args))),
  }
}
