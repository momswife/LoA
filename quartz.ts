import { loadQuartzConfig, loadQuartzLayout } from "./quartz/plugins/loader/config-loader"
import { ShareLinks } from "./quartz/plugins/emitters/shareLinks"
import { addPreV5Urls } from "./quartz/plugins/emitters/preV5Urls"
import { withExplorerIndex } from "./quartz/plugins/emitters/explorerIndex"
import { deferSearchResources } from "./quartz/components/deferredSearch"
import { withMapPinLinks } from "./quartz/plugins/transformers/mapPinLinks"
import { Search } from "./.quartz/plugins/search/dist/index.js"
// @ts-expect-error -- The Quartz loader imports this module as raw source text.
import searchActivation from "./quartz/components/scripts/deferred-search.inline"

// The YAML plugin registry owns component loading, while this project-level
// layout supplies the final arrangement and local components.
const authoredLayout = await import("./quartz.layout")
const contentPageLayout = {
  ...authoredLayout.sharedPageComponents,
  ...authoredLayout.defaultContentPageLayout,
}
const listPageLayout = {
  ...authoredLayout.sharedPageComponents,
  ...authoredLayout.defaultListPageLayout,
}
const layoutOverrides = {
  defaults: contentPageLayout,
  byPageType: {
    content: contentPageLayout,
    folder: listPageLayout,
    tag: listPageLayout,
  },
}

const config = await loadQuartzConfig(undefined, layoutOverrides)
const linkProcessing = config.plugins.transformers.findIndex(
  (plugin) => plugin.name === "LinkProcessing",
)
if (linkProcessing === -1) throw new Error("Map pin links require Quartz LinkProcessing")
config.plugins.transformers[linkProcessing] = withMapPinLinks(
  config.plugins.transformers[linkProcessing],
)
const contentIndex = config.plugins.emitters.findIndex((emitter) => emitter.name === "ContentIndex")
if (contentIndex === -1) throw new Error("Explorer requires the Quartz ContentIndex emitter")
config.plugins.emitters[contentIndex] = withExplorerIndex(config.plugins.emitters[contentIndex])
const dispatcher = config.plugins.emitters.find((emitter) => emitter.name === "PageTypeDispatcher")
if (!dispatcher) throw new Error("Deferred Search requires the Quartz PageTypeDispatcher")
deferSearchResources(dispatcher, Search().afterDOMLoaded, searchActivation)
addPreV5Urls(config.plugins.emitters)
config.plugins.emitters.push(ShareLinks())
export default config

export const layout = await loadQuartzLayout(layoutOverrides)
