import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"
import { parse as parseYaml } from "yaml"
import { mapPinShareUrl, matchesLocationFilters, sharedMapPinId } from "./mapLocations"

test("category and quest filters combine without treating missing tags as quests", () => {
  const quest = { type: "trade", hasQuest: true }
  const ordinary = { type: "trade" }
  assert.equal(matchesLocationFilters(quest, "trade", true), true)
  assert.equal(matchesLocationFilters(quest, "faith", true), false)
  assert.equal(matchesLocationFilters(ordinary, "trade", false), true)
  assert.equal(matchesLocationFilters(ordinary, "", true), false)
  assert.equal(matchesLocationFilters({}, "", false), true)
})

test("shared pin URLs preserve the page route and encode only the stable pin ID", () => {
  const page = "https://example.test/LoA/map?editPins=1&pin=old#legacy"
  const share = new URL(mapPinShareUrl(page, "malarthain-003"))
  assert.equal(share.href, "https://example.test/LoA/map?pin=malarthain-003")
  assert.equal(sharedMapPinId(share.search), "malarthain-003")
  const escaped = new URL(mapPinShareUrl(page, "a & b"))
  assert.equal(sharedMapPinId(escaped.search), "a & b")
  assert.equal(sharedMapPinId("?pin="), null)
  assert.equal(sharedMapPinId("?editPins"), null)
})

test("Malarthain pins point to their exact guide headings or dedicated article", () => {
  const content = new URL("../../content/", import.meta.url)
  const vault = "Aerathon - Eternal Labyrinths"
  const { locations } = parseYaml(
    readFileSync(new URL(`${vault}/Malarthain Stronghold.locations.yaml`, content), "utf8"),
  ) as { locations: { id: string; title: string; link?: string }[] }
  const byId = new Map(locations.map((pin) => [pin.id, pin]))
  const brassPinId = "malarthain-051"
  const brassLink = byId.get(brassPinId)?.link
  assert.ok(brassLink)
  assert.match(brassLink, /\/01a\. The Brass Burrow$/u)
  const brassArticle = new URL(`${brassLink}.md`, content)
  assert.ok(readFileSync(brassArticle, "utf8").includes("?pin=malarthain-051>"))

  const directory = brassLink.slice(0, brassLink.lastIndexOf("/"))
  const guides = readdirSync(new URL(`${directory}/`, content)).filter((name) =>
    /^01[b-g]\. Malarthain - .*\.md$/.test(name),
  )
  assert.ok(guides.length > 0)
  for (const guide of guides) {
    const article = readFileSync(new URL(`${directory}/${guide}`, content), "utf8")
    for (const entry of article.split(/^### /m).slice(1)) {
      const heading = entry.split(/\r?\n/, 1)[0]
      const id = entry.match(/\?pin=(malarthain-\d+)>/)?.[1]
      assert.ok(id, `Missing pin for ${heading}`)
      const pin = byId.get(id)
      assert.equal(pin?.title, heading)
      if (id !== brassPinId) {
        assert.equal(pin?.link, `${directory}/${guide.slice(0, -3)}#${heading}`)
      }
    }
  }
})
