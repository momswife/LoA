import { publicDivisions } from "../../util/archiveDivisions"

export type SearchPreviewIndex = Record<string, { preview?: { type?: string; summary?: string } }>

function installDivisionFilter(results: HTMLElement): () => void {
  const layout = results.closest(".search-layout")
  const space = layout?.closest(".search-space")
  const input = space?.querySelector<HTMLInputElement>(".search-bar")
  if (!layout || !space || !input) return () => {}

  const label = document.createElement("label")
  label.className = "vault-search-filter"
  const title = document.createElement("span")
  title.textContent = "Division"
  const select = document.createElement("select")
  select.setAttribute("data-search-division", "")
  select.add(new Option("All divisions", ""))
  for (const division of publicDivisions) select.add(new Option(division.label, division.folder))
  label.append(title, select)
  layout.before(label)

  const listeners = new AbortController()
  const signal = listeners.signal
  select.addEventListener("change", () => input.dispatchEvent(new Event("input")), { signal })
  input.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Tab" || event.shiftKey) return
      const suggestions = space.querySelector<HTMLElement>(".tag-suggestions")
      if (suggestions?.style.display === "block") return
      // Quartz uses Tab to move its virtual selection. Let the browser reach
      // the filter by Tab while Quartz continues to handle the arrow keys.
      event.stopImmediatePropagation()
    },
    { capture: true, signal },
  )

  return () => {
    listeners.abort()
    label.remove()
  }
}

export function installSearchPreviews(getIndex: () => SearchPreviewIndex): () => void {
  const cleanups: (() => void)[] = []

  for (const results of document.querySelectorAll<HTMLElement>(
    '.search-layout[data-preview="false"] > .results-container',
  )) {
    const removeDivisionFilter = installDivisionFilter(results)
    const search = results.closest(".search")
    const status = document.createElement("p")
    status.className = "vault-search-status"
    status.setAttribute("role", "status")
    results.closest(".search-layout")?.before(status)
    const button = search?.querySelector(".search-button")
    const clearStatus = new MutationObserver(() => {
      if (button?.getAttribute("aria-expanded") === "false") status.textContent = ""
    })
    if (button) clearStatus.observe(button, { attributeFilter: ["aria-expanded"] })
    const preview = document.createElement("div")
    preview.className = "vault-search-preview"
    preview.setAttribute("aria-hidden", "true")
    const previewType = document.createElement("span")
    previewType.className = "vault-search-type"
    const previewTitle = document.createElement("p")
    previewTitle.className = "vault-search-preview__title"
    const previewSummary = document.createElement("p")
    previewSummary.className = "vault-search-preview__summary"
    preview.append(previewType, previewTitle, previewSummary)
    results.after(preview)

    const update = () => {
      const index = getIndex()
      for (const result of results.querySelectorAll<HTMLAnchorElement>("a.result-card[id]")) {
        if (result.querySelector(".vault-search-type")) continue
        const title = result.querySelector(".card-title")
        if (!title?.textContent) continue

        const details = index[result.id]?.preview
        const snippet = result.querySelector(".card-description")
        const type = document.createElement("span")
        type.className = "vault-search-type"
        type.textContent = details?.type ?? (result.id.endsWith("/index") ? "Category" : "Record")
        title.after(type)
        if (
          snippet &&
          details?.summary &&
          (title.querySelector(".highlight") || !snippet.querySelector(".highlight"))
        ) {
          snippet.textContent = details.summary
        }
        result.setAttribute("aria-label", title.textContent)
        result.setAttribute(
          "aria-description",
          [type.textContent, snippet?.textContent].filter(Boolean).join(". "),
        )
      }

      const focused = document.activeElement?.closest(".result-card[id]")
      const current =
        focused && results.contains(focused)
          ? focused
          : results.querySelector(".result-card.focus[id]")
      preview.hidden = !current
      if (!current) return
      previewType.textContent = current.querySelector(".vault-search-type")?.textContent ?? ""
      previewTitle.textContent = current.querySelector(".card-title")?.textContent ?? ""
      const summary = index[current.id]?.preview?.summary
      previewSummary.textContent =
        summary ?? current.querySelector(".card-description")?.textContent ?? ""
      previewSummary.hidden = !previewSummary.textContent.trim()
    }

    // Quartz marks the selected card for both arrow keys and pointer hover.
    const observer = new MutationObserver(update)
    observer.observe(results, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    })
    results.addEventListener("focusin", update)
    update()
    cleanups.push(() => {
      observer.disconnect()
      clearStatus.disconnect()
      status.remove()
      results.removeEventListener("focusin", update)
      removeDivisionFilter()
      preview.remove()
    })
  }

  return () => cleanups.forEach((cleanup) => cleanup())
}
