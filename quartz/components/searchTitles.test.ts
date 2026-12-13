import assert from "node:assert/strict"
import { test } from "node:test"
import { matchSearchTitles } from "./searchTitles"
import type { SearchTitle } from "../util/siteIndexes"

test("title search normalizes diacritics and punctuation, ranks aliases, and scopes results", () => {
  const records: SearchTitle[] = [
    ["atlas/gates", "The Saint’s Gate <East>"],
    ["atlas/port", "Café Port", ["Saint's Gate"]],
    ["atlas-extra/gate", "Saint's Gate"],
  ]
  const matches = matchSearchTitles(records, "saint's gate", "atlas/")
  assert.deepEqual(
    matches.map(({ slug }) => slug),
    ["atlas/port", "atlas/gates"],
  )
  assert.equal(matches[1].title, "The Saint’s Gate &lt;East&gt;")
  assert.equal(matchSearchTitles(records, "cafe port")[0].slug, "atlas/port")
  assert.deepEqual(matchSearchTitles(records, "…"), [])
})
