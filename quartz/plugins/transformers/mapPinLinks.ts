import { posix } from "node:path"
import type { Element, Root } from "hast"
import { visit } from "unist-util-visit"
import type { QuartzTransformerPluginInstance } from "../types"

const mapSource = "Aerathon - Eternal Labyrinths/Explore Locations.md"

export function withMapPinLinks(linkProcessing: QuartzTransformerPluginInstance) {
  const { htmlPlugins } = linkProcessing
  if (!htmlPlugins) throw new Error("Map pin links require Quartz LinkProcessing")

  return {
    ...linkProcessing,
    htmlPlugins(ctx) {
      const pinQueries = new WeakMap<Element, string>()
      return [
        () => (tree: Root, file) => {
          if (!file.data.relativePath) return
          const directory = posix.dirname(file.data.relativePath)
          visit(tree, "element", (link) => {
            const href = link.properties.href
            if (link.tagName !== "a" || typeof href !== "string") return
            const pinLink = href.match(
              /^((?:\.\.\/)+Explore(?:%20| )Locations\.md)(\?pin=malarthain-\d+)$/,
            )
            if (!pinLink || posix.join(directory, pinLink[1].replace(/%20/g, " ")) !== mapSource)
              return

            // Let Quartz resolve the map page and record its backlink before restoring the pin.
            pinQueries.set(link, pinLink[2])
            link.properties.href = mapSource
          })
        },
        ...htmlPlugins(ctx),
        () => (tree: Root) => {
          visit(tree, "element", (link) => {
            const query = pinQueries.get(link)
            if (query) link.properties.href += query
          })
        },
      ]
    },
  } satisfies QuartzTransformerPluginInstance
}
