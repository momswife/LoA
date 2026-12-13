import { matchSearchTitles } from "../searchTitles"
import { installSearchPreviews, type SearchPreviewIndex } from "./search-previews"

// The Search adapter supplies the installed plugin's lifecycle and lazy index.
declare const renderSearch: () => Promise<void>
declare const vaultSearchIndex: SearchPreviewIndex
declare let vaultMatchTitles: typeof matchSearchTitles

vaultMatchTitles = matchSearchTitles
let cleanupPreviews = () => {}
let rendering = Promise.resolve()

function refreshSearch() {
  rendering = rendering
    .then(async () => {
      cleanupPreviews()
      await renderSearch()
      cleanupPreviews = installSearchPreviews(() => vaultSearchIndex)
    })
    .catch((error) => console.error("Could not refresh search", error))
}

document.addEventListener("nav", refreshSearch)
document.addEventListener("render", refreshSearch)
