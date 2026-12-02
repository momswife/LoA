import { joinSegments } from "./path"

export const contentIndexFile = "static/contentIndex.json"
export const explorerIndexFile = "static/explorerIndex.json"

export function siteIndexScript(baseDir: string): string {
  const explorerUrl = JSON.stringify(joinSegments(baseDir, explorerIndexFile))
  const contentUrl = JSON.stringify(joinSegments(baseDir, contentIndexFile))

  // Explorer, 404 redirects, and encrypted-pages share Quartz's fetchData global.
  // encrypted-pages locates its sidecar from the literal contentIndex.json fetch.
  return `const fetchData = fetch(${explorerUrl}).then(response => response.json())
const fetchSearchData = (() => {
  let request
  return async () => {
    request ??= fetch(${contentUrl}).then(response => {
      if (!response.ok) throw new Error("Search index request failed: " + response.status)
      return response.json()
    }).catch(error => {
      request = undefined
      throw error
    })
    const [explorer, search] = await Promise.all([fetchData.catch(() => ({})), request])
    // Unlocked entries are added to fetchData by encrypted-pages. Give Search a
    // snapshot so its late patch handler can detect entries it hasn't indexed.
    return { ...explorer, ...search }
  }
})()`
}
