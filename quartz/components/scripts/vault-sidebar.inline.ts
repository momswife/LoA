import { recentRecords, visibleHistory } from "../recentRecords"
import { resolveRelative, simplifySlug, type FullSlug } from "../../util/path"
import type { SearchTitle } from "../../util/siteIndexes"

declare const fetchSearchTitles: () => Promise<SearchTitle[]>

function setupHistory(panel: HTMLElement) {
  panel.dataset.ready = "true"
  const list = panel.querySelector("ul")!
  const button = panel.querySelector("button")!
  const current = panel.dataset.recentRecords
  const page = document.body.dataset.slug as FullSlug
  const key = "lorevault:recent:" + document.body.dataset.basepath
  let active = true

  function clear() {
    try {
      localStorage.removeItem(key)
    } catch {
      // Storage permissions can change while a page is open.
    }
    list.replaceChildren()
    panel.hidden = true
  }
  button.addEventListener("click", clear)
  window.addCleanup(() => {
    active = false
    delete panel.dataset.ready
    button.removeEventListener("click", clear)
  })

  async function refresh() {
    try {
      let saved: unknown
      try {
        saved = JSON.parse(localStorage.getItem(key) ?? "[]")
      } catch {
        saved = []
      }
      if (!Array.isArray(saved) || !saved.length) {
        if (current) localStorage.setItem(key, JSON.stringify([current]))
        return
      }
      const titles = await fetchSearchTitles()
      if (!active) return
      const history = recentRecords(saved, titles, current)
      localStorage.setItem(key, JSON.stringify(history.map(({ slug }) => slug)))
      const items = visibleHistory(history, current).map(({ slug, title }) => {
        const item = document.createElement("li")
        const link = document.createElement("a")
        link.className = "internal"
        link.href = resolveRelative(page, simplifySlug(slug))
        link.textContent = title
        item.append(link)
        return item
      })
      list.replaceChildren(...items)
      panel.hidden = !items.length
    } catch {
      // Browsing still works without local storage or the optional title index.
    }
  }
  void refresh()
}

function syncReaderMode() {
  const reading = document.documentElement.getAttribute("reader-mode") === "on"
  document.querySelector(".readermode")?.setAttribute("aria-pressed", String(reading))
  for (const rail of document.querySelectorAll<HTMLElement>("#quartz-body > .sidebar")) {
    rail.inert = reading
  }
}

function setupSidebar() {
  syncReaderMode()
  const panel = document.querySelector<HTMLElement>("[data-recent-records]")
  if (panel && !panel.dataset.ready) setupHistory(panel)
}

document.addEventListener("readermodechange", syncReaderMode)
document.addEventListener("nav", setupSidebar)
document.addEventListener("render", setupSidebar)
