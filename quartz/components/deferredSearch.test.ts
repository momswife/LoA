import assert from "node:assert/strict"
import { test } from "node:test"
import { runInNewContext } from "node:vm"
import type { BuildCtx } from "../util/ctx"
import type { QuartzEmitterPluginInstance } from "../plugins/types"
import { deferredSearchScript, deferSearchResources } from "./deferredSearch"
import { archiveRoot, publicDivisions } from "../util/archiveDivisions"

const plugin = `async function prepare(){ return await fetchData; }
async function render(){cleanup(),await prepare(),await bind()}
const maxResults=2;
const search=async event=>{let value=event.target.value;
  const parsed={query:value,tags:event.tags};
  let candidates;parsed.query?candidates=await lookup({query:value,limit:parsed.tags.length>0?1e4:maxResults,index:["title","content"]}):candidates=[];
  const matches=candidates.filter(id=>{if(parsed.tags.length===0)return!0;let slug=slugs[id];
    return slugTags[slug]?.includes(parsed.tags[0]);
  }).map(id=>({slug:slugs[id]}));
  await show(matches.slice(0,maxResults));let cards=results();select(cards[0]??null);
};
document.addEventListener("nav", render);
document.addEventListener("render", render);`

test("the Search dialog binds without loading the full index", async () => {
  let activate: (() => Promise<void>) | undefined
  let requests = 0
  let bound = false
  const script = deferredSearchScript(plugin, "register(renderSearch);")
  runInNewContext(script, {
    register: (render: () => Promise<void>) => {
      activate = render
    },
    cleanup: () => {},
    bind: () => {
      bound = true
    },
    fetchSearchData: async () => {
      requests++
      return "full index"
    },
  })
  assert.equal(requests, 0)
  assert.ok(activate)
  await activate()
  assert.equal(bound, true)
  assert.equal(requests, 0)
})

test("a plugin lifecycle change fails the build instead of restoring eager search", () => {
  assert.throws(() => deferredSearchScript('document.addEventListener("nav", a);', ""), /lifecycle/)
})

test("a plugin query change fails the build instead of silently dropping the filter", () => {
  assert.throws(
    () => deferredSearchScript(plugin.replace("return!0", "return true"), ""),
    /query changed/,
  )
})

test("division filtering precedes the result cap, combines with tags, and discards stale results", async () => {
  const [annals, atlas, ledger] = publicDivisions.map(({ folder }) => folder)
  const slugs = [
    `${archiveRoot}/${atlas}/first`,
    `${archiveRoot}/${atlas}/second`,
    `${archiveRoot}/${annals}-appendix/first`,
    `${archiveRoot}/${annals}/first`,
    `${archiveRoot}/${annals}/index`,
    `${archiveRoot}/${ledger}/notice`,
  ]
  const select = { value: "" }
  const input = {
    isConnected: true,
    value: "delving",
    closest: () => ({
      querySelector: (selector: string) => (selector === "[data-search-division]" ? select : null),
    }),
  }
  const rendered: string[][] = []
  let search!: (event: { target: typeof input; tags: string[] }) => Promise<void>
  let onLookup: (() => void) | undefined

  runInNewContext(deferredSearchScript(plugin, "vaultMatchTitles = () => []; register(search);"), {
    register: (run: typeof search) => {
      search = run
    },
    lookup: async ({ limit }: { limit: number }) => {
      onLookup?.()
      return slugs.map((_, id) => id).slice(0, limit)
    },
    fetchSearchData: async () => ({}),
    fetchSearchTitles: async () => [],
    show: (results: { slug: string }[]) =>
      rendered.push(Array.from(results, (result) => result.slug)),
    results: () => [],
    select: () => {},
    slugs,
    slugTags: { [slugs[0]]: ["history"], [slugs[4]]: ["history"] },
  })

  await search({ target: input, tags: [] })
  select.value = annals
  await search({ target: input, tags: [] })
  await search({ target: input, tags: ["history"] })
  onLookup = () => {
    select.value = ledger
  }
  await search({ target: input, tags: [] })
  assert.deepEqual(rendered, [[slugs[0], slugs[1]], [slugs[3], slugs[4]], [slugs[4]]])
})

test("quick results are usable while full-text indexing waits, then merge without duplicates", async () => {
  let search!: (event: unknown) => Promise<void>
  const input = { value: "city", isConnected: true, closest: () => null }
  const rendered: string[][] = []
  const full = Promise.withResolvers<Record<string, never>>()
  const first = Promise.withResolvers<void>()
  runInNewContext(
    deferredSearchScript(plugin, "vaultMatchTitles = titles => titles; register(search);"),
    {
      register: (run: typeof search) => {
        search = run
      },
      fetchSearchData: () => full.promise,
      fetchSearchTitles: async () => [{ slug: "vault/city" }],
      lookup: async () => [0, 1],
      show: (results: { slug: string }[]) => {
        rendered.push(Array.from(results, (result) => result.slug))
        first.resolve()
      },
      results: () => [],
      select: () => {},
      slugs: ["vault/city", "vault/another"],
      slugTags: {},
    },
  )
  const pending = search({ target: input, tags: [] })
  await first.promise
  assert.deepEqual(rendered, [["vault/city"]])
  full.resolve({})
  await pending
  assert.deepEqual(rendered, [["vault/city"], ["vault/city", "vault/another"]])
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
