import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"
import { checkPreV5Urls } from "./check-pre-v5-urls.mjs"

test("checks compatibility destinations, discovery exclusions, notices, and asset bytes", async (t) => {
  const temp = path.resolve(tmpdir())
  const directory = await mkdtemp(path.join(temp, "loa-pre-v5-check-"))
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(directory)), temp)
    assert.ok(path.basename(directory).startsWith("loa-pre-v5-check-"))
    await rm(directory, { recursive: true, force: true })
  })
  const write = async (file, content) => {
    const destination = path.join(directory, file)
    await mkdir(path.dirname(destination), { recursive: true })
    await writeFile(destination, content)
  }
  const manifest = {
    redirects: [{ from: ["Old/Route.html"], to: "new/index.html" }],
    notices: [{ from: ["Old/Notice.html"], to: "new/index.html", title: "Earlier record" }],
    assets: { "Old/Map.jpg": "new/map.jpg" },
  }
  const target = "../new/"
  const notice =
    '<meta name="robots" content="noindex"><a href="' + target + '">Current archive</a>'
  const redirect =
    notice +
    '<link rel="canonical" href="' +
    target +
    '"><meta http-equiv="refresh" content="0; url=' +
    target +
    '">'
  for (const [file, content] of Object.entries({
    "Old/Route.html": redirect,
    "Old/Notice.html": notice,
    "Old/Map.jpg": "map bytes",
    "new/map.jpg": "map bytes",
    "new/index.html": "<article>Current archive</article>",
    "sitemap.xml": "<urlset/>",
    "index.xml": "<rss/>",
    "static/contentIndex.json": '{"new/index":{"title":"Current archive"}}',
  }))
    await write(file, content)
  assert.deepEqual(await checkPreV5Urls(directory, manifest), [])

  await write("Old/Route.html", redirect.replace("../new/", "../other/"))
  await write("Old/Map.jpg", "different map bytes")
  await write("sitemap.xml", "<loc>https://momswife.github.io/LoA/Old/Notice</loc>")
  const errors = await checkPreV5Urls(directory, manifest)
  assert.equal(errors.length, 3)
  assert.ok(errors.some((error) => error.includes("Old/Route.html")))
  assert.ok(errors.some((error) => error.includes("Old/Notice.html")))
  assert.ok(errors.some((error) => error.includes("Old/Map.jpg")))
})
