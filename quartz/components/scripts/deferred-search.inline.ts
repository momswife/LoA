// The Search adapter supplies the installed plugin's lifecycle handler.
declare const renderSearch: () => Promise<void>
;(() => {
  const listeners = new AbortController()
  let loading = false

  function openSearch(event: Event) {
    const shortcut =
      event instanceof KeyboardEvent &&
      (event.ctrlKey || event.metaKey) &&
      (event.shiftKey ? event.key.toLowerCase() : event.key) === "k"
        ? event
        : undefined
    const button = shortcut
      ? document.querySelector<HTMLButtonElement>(".search-button")
      : event.type === "click" && event.target instanceof Element
        ? event.target.closest<HTMLButtonElement>(".search-button")
        : null
    if (!button) return

    event.preventDefault()
    event.stopImmediatePropagation()
    if (loading) return

    loading = true
    const label = button.querySelector("p")
    const originalLabel = button.getAttribute("aria-label")
    const initialUrl = location.href
    if (label) label.textContent = "Loading search…"
    button.setAttribute("aria-busy", "true")

    void renderSearch()
      .then(() => {
        listeners.abort()
        if (label && originalLabel) label.textContent = originalLabel
        button.removeAttribute("title")

        // Once hydrated, reuse Search's own lifecycle on the current document.
        let rendering = Promise.resolve()
        const refresh = () => {
          rendering = rendering.then(renderSearch).catch((error) => {
            console.error("Could not refresh search", error)
          })
        }
        document.addEventListener("nav", refresh)
        document.addEventListener("render", refresh)
        if (!button.isConnected || location.href !== initialUrl) return
        if (shortcut) {
          document.dispatchEvent(new KeyboardEvent("keydown", shortcut))
        } else {
          button.click()
        }
      })
      .catch((error) => {
        console.error("Could not load search", error)
        if (label) label.textContent = "Retry search"
        button.title = "Search could not load. Try again."
      })
      .finally(() => {
        button.removeAttribute("aria-busy")
        loading = false
      })
  }

  const options = { capture: true, signal: listeners.signal }
  document.addEventListener("click", openSearch, options)
  document.addEventListener("keydown", openSearch, options)
})()
