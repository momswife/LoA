import { readFile } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"
import preV5Urls from "../quartz/plugins/emitters/preV5Urls.json" with { type: "json" }

const site = new URL("https://momswife.github.io/LoA/")

function pageRoute(file) {
  const route = file.endsWith("/index.html")
    ? file.slice(0, -"index.html".length)
    : file.slice(0, -5)
  return route.split("/").map(encodeURIComponent).join("/")
}

export async function checkPreV5Urls(directory, manifest = preV5Urls) {
  const [index, sitemap, rss] = await Promise.all(
    ["static/contentIndex.json", "sitemap.xml", "index.xml"].map((file) =>
      readFile(path.join(directory, file), "utf8"),
    ),
  )
  const publicIndex = JSON.parse(index)
  const checkedTargets = new Set()
  const errors = []
  const read = async (file) => {
    try {
      return await readFile(path.join(directory, file))
    } catch (error) {
      if (error.code === "ENOENT") return
      throw error
    }
  }
  for (const route of [...manifest.redirects, ...manifest.notices]) {
    if (
      !checkedTargets.has(route.to) &&
      (!Object.hasOwn(publicIndex, route.to.slice(0, -5)) || !(await read(route.to))?.length)
    ) {
      errors.push(`Compatibility destination is not indexed: ${route.to}`)
    }
    checkedTargets.add(route.to)
    const expected = new URL(pageRoute(route.to), site).href
    for (const file of route.from) {
      const html = (await read(file))?.toString()
      if (!html) {
        errors.push(`Missing compatibility page: ${file}`)
        continue
      }
      const source = new URL(pageRoute(file), site)
      const isTarget = (href) =>
        href && URL.canParse(href, source) && new URL(href, source).href === expected
      const link = html.match(/<a href="([^"]+)"/i)?.[1]
      const refresh = html.match(/<meta http-equiv="refresh" content="0;\s*url=([^"]+)"/i)?.[1]
      const canonical = html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1]
      const routeMatches =
        "title" in route ? !refresh && !canonical : isTarget(refresh) && isTarget(canonical)
      if (
        !routeMatches ||
        !isTarget(link) ||
        !html.includes('<meta name="robots" content="noindex">') ||
        Object.hasOwn(publicIndex, file.slice(0, -5)) ||
        sitemap.includes(`<loc>${source.href}</loc>`) ||
        rss.includes(`<link>${source.href}</link>`)
      ) {
        errors.push(`Invalid compatibility page: ${file} (expected ${route.to})`)
      }
    }
  }
  for (const [file, target] of Object.entries(manifest.assets)) {
    const [alias, asset] = await Promise.all([read(file), read(target)])
    if (!alias?.length || !asset || !alias.equals(asset)) {
      errors.push(`Compatibility asset must match ${target}: ${file}`)
    }
  }
  return errors
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const errors = await checkPreV5Urls(path.resolve(process.argv[2] ?? "public"))
    if (errors.length) {
      console.error(errors.length + " pre-v5 publishing issue(s)\n" + errors.slice(0, 8).join("\n"))
      process.exitCode = 1
    } else {
      console.log("Pre-v5 publishing URL check passed.")
    }
  } catch (error) {
    console.error("Could not verify pre-v5 publishing URLs", error.message)
    process.exitCode = 1
  }
}
