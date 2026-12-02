import assert from "node:assert/strict"
import { test } from "node:test"
import { createContext, runInContext } from "node:vm"
import { siteIndexScript } from "./siteIndexes"

test("Explorer loads immediately and Search loads its full index once on demand", async () => {
  const navigation: Record<string, { title: string; content?: string }> = {
    public: { title: "Published" },
  }
  const search = { public: { title: "Published", content: "Full searchable text" } }
  const requests: string[] = []
  const context = createContext({
    fetch: async (url: string) => {
      requests.push(url)
      return {
        ok: true,
        json: async () => (url.endsWith("explorerIndex.json") ? navigation : search),
      }
    },
  })
  runInContext(siteIndexScript("/LoA"), context)
  assert.deepEqual(requests, ["/LoA/static/explorerIndex.json"])
  const openSearch = runInContext("fetchSearchData", context) as () => Promise<typeof navigation>
  const [first, second] = await Promise.all([openSearch(), openSearch()])
  assert.deepEqual(requests, ["/LoA/static/explorerIndex.json", "/LoA/static/contentIndex.json"])
  assert.equal(first.public.content, "Full searchable text")
  assert.notEqual(first, second)
  assert.equal(navigation.public.content, undefined)

  navigation.unlocked = { title: "Unlocked", content: "Unlocked shadow entry" }
  const refreshed = await openSearch()
  assert.equal(refreshed.unlocked.content, "Unlocked shadow entry")
  assert.equal(first.unlocked, undefined)
  assert.equal(requests.length, 2)
})

test("a failed full-index download can be retried", async () => {
  let attempts = 0
  const context = createContext({
    fetch: async (url: string) => {
      if (url.endsWith("contentIndex.json") && ++attempts === 1) {
        return { ok: false, status: 503 }
      }
      return { ok: true, json: async () => ({}) }
    },
  })
  runInContext(siteIndexScript("/"), context)
  const openSearch = runInContext("fetchSearchData", context) as () => Promise<unknown>
  await assert.rejects(openSearch, /503/)
  await openSearch()
  assert.equal(attempts, 2)
})
