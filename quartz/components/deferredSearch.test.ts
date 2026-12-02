import assert from "node:assert/strict"
import { test } from "node:test"
import { runInNewContext } from "node:vm"
import type { BuildCtx } from "../util/ctx"
import type { QuartzEmitterPluginInstance } from "../plugins/types"
import { deferredSearchScript, deferSearchResources } from "./deferredSearch"

const plugin = `async function render() { return await fetchData; }
document.addEventListener("nav", render);
document.addEventListener("render", render);`

test("the Search lifecycle waits for activation and receives the full index", async () => {
  let activate: (() => Promise<string>) | undefined
  let requests = 0
  const script = deferredSearchScript(plugin, "register(renderSearch);")
  runInNewContext(script, {
    register: (render: () => Promise<string>) => {
      activate = render
    },
    fetchSearchData: async () => {
      requests++
      return "full index"
    },
  })
  assert.equal(requests, 0)
  assert.ok(activate)
  assert.equal(await activate(), "full index")
  assert.equal(requests, 1)
})

test("a plugin lifecycle change fails the build instead of restoring eager search", () => {
  assert.throws(() => deferredSearchScript('document.addEventListener("nav", a);', ""), /lifecycle/)
})

test("all layouts using the installed Search script share the deferred resource", () => {
  const headerSearch = Object.assign(() => null, { afterDOMLoaded: plugin })
  const sidebarSearch = Object.assign(() => null, { afterDOMLoaded: [plugin, "toolbar script"] })
  const unrelated = Object.assign(() => null, { afterDOMLoaded: "other script" })
  const getQuartzComponents = () => [headerSearch, sidebarSearch, unrelated]
  const dispatcher: QuartzEmitterPluginInstance = {
    name: "PageTypeDispatcher",
    emit: async () => [],
    getQuartzComponents,
  }
  deferSearchResources(dispatcher, plugin, "register(renderSearch);")
  dispatcher.getQuartzComponents?.({} as BuildCtx)
  assert.notEqual(headerSearch.afterDOMLoaded, plugin)
  assert.deepEqual(sidebarSearch.afterDOMLoaded, [headerSearch.afterDOMLoaded, "toolbar script"])
  assert.equal(unrelated.afterDOMLoaded, "other script")
})
