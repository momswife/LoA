import assert from "node:assert/strict"
import { once } from "node:events"
import { createServer } from "node:http"
import path from "node:path"
import { pathToFileURL } from "node:url"
import serve from "serve-handler"

const modulePath = process.env.LOA_PLAYWRIGHT_MODULE
const { chromium } = await import(
  modulePath ? pathToFileURL(path.resolve(modulePath)) : "playwright"
)
const mapPath = "/LoA/aerathon---eternal-labyrinths/explore-locations"
const contentIndex = "**/static/contentIndex.json"
const output = path.resolve(process.argv[2] ?? "public")
const server = createServer((request, response) => {
  if (!request.url.startsWith("/LoA/")) {
    response.writeHead(404).end()
    return
  }
  request.url = request.url.slice(4)
  void serve(request, response, { public: output })
})

await once(server.listen(0, "127.0.0.1"), "listening")
const origin = `http://127.0.0.1:${server.address().port}`
const fullIndexGate = Promise.withResolvers()
let browser

try {
  browser = await chromium.launch({ executablePath: process.env.LOA_CHROME_PATH })
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
    serviceWorkers: "block",
  })
  page.setDefaultTimeout(10_000)
  const pageErrors = []
  page.on("pageerror", (error) => pageErrors.push(error.message))
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  )
  let fullIndexRequested = false
  await page.route(contentIndex, async (route) => {
    fullIndexRequested = true
    await fullIndexGate.promise
    await route.continue()
  })

  await page.goto(`${origin}/LoA/`)
  await page.keyboard.press("Tab")
  assert.equal(await page.locator(":focus").textContent(), "Skip to content")
  await page.keyboard.press("Enter")
  assert.equal(await page.locator(":focus").getAttribute("id"), "vault-content")
  assert.equal(fullIndexRequested, false, "The homepage requested the full search index")

  const input = page.locator(".search-bar")
  const startSearch = performance.now()
  await page.getByRole("button", { name: "Search", exact: true }).click()
  assert.equal(await input.evaluate((element) => element === document.activeElement), true)
  assert.equal(fullIndexRequested, false, "Opening search requested the full index before typing")
  await input.fill("Malarthain Stronghold Map")
  const earlyResult = page.locator(".result-card").filter({ hasText: "Malarthain Stronghold Map" })
  await earlyResult.first().waitFor()
  const firstSearchMs = Math.round(performance.now() - startSearch)
  const fullResponse = page.waitForResponse(
    (response) => response.url().endsWith("/static/contentIndex.json") && response.ok(),
  )
  fullIndexGate.resolve()
  await fullResponse
  await page.locator(".vault-search-status:empty").waitFor({ state: "attached" })
  assert.equal(await earlyResult.count(), 1, "Quick and full search duplicated a record")
  await input.press("Escape")

  const detailRequests = []
  page.on("request", (request) => {
    if (request.url().endsWith("malarthain-stronghold-viewer.webp")) detailRequests.push(request)
  })
  const startMap = performance.now()
  await page.getByRole("link", { name: "Explore Malarthain", exact: true }).click()
  await page.waitForURL(origin + mapPath)
  const map = page.locator(".aerathon-map")
  const image = map.locator(".aerathon-map__image")
  await image.scrollIntoViewIfNeeded()
  await image.evaluate((element) => element.decode())
  assert.match(await image.getAttribute("src"), /-overview\.webp$/u)
  const find = map.getByRole("button", { name: "Find a location" })
  await find.click()
  const locations = map.getByRole("region", { name: "Map locations" })
  await locations.getByRole("searchbox").fill("Cardwell Archive")
  const entry = locations.getByRole("link", { name: "Read entry for Cardwell Archive" })
  await entry.waitFor()
  assert.match(await entry.getAttribute("href"), /#cardwell-archive$/iu)
  assert.equal(
    await locations.evaluate((element) => element.nextElementSibling?.className),
    "aerathon-map__viewport",
  )
  const mapReadyMs = Math.round(performance.now() - startMap)
  assert.equal(detailRequests.length, 0, "Map detail loaded before zooming")

  await locations.getByRole("button", { name: "Close locations" }).click()
  const tabbablePins = map.locator('.aerathon-map__pin[tabindex="0"]:visible')
  assert.equal(await tabbablePins.count(), 1)
  const firstPin = await tabbablePins.getAttribute("data-pin-id")
  await tabbablePins.focus()
  await page.keyboard.press("ArrowRight")
  assert.notEqual(await tabbablePins.getAttribute("data-pin-id"), firstPin)
  assert.equal(await tabbablePins.evaluate((element) => element === document.activeElement), true)
  await map.getByRole("button", { name: "Zoom in" }).click()
  await map.locator('.aerathon-map__image[src$="-viewer.webp"]').waitFor()
  assert.equal(detailRequests.length, 1)
  await page.keyboard.press("Control+k")
  assert.equal(await input.evaluate((element) => element === document.activeElement), true)
  await input.fill("Malarthain Stronghold Map")
  await earlyResult.first().waitFor()
  assert.deepEqual(pageErrors, [])

  console.log(`Mobile first search result: ${firstSearchMs} ms (full-text download held)`)
  console.log(`Mobile map overview and location result: ${mapReadyMs} ms`)
} finally {
  fullIndexGate.resolve()
  await browser?.close()
  server.closeAllConnections()
  server.close()
}
