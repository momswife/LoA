import type { QuartzComponent, QuartzComponentProps } from "./types"
import { resolveRelative, simplifySlug, type FullSlug } from "../util/path"
import { selectRelatedRecords } from "./RelatedRecords"
import { mapSlug } from "./SiteNav"
import { isSpoilerFrontmatter } from "../util/spoilers"
import { deskData, isPublicPage, isPublicRecord } from "./vaultSidebarData"
import style from "./styles/vaultSidebar.scss"
// @ts-expect-error -- Quartz loads inline scripts as raw source text.
import script from "./scripts/vault-sidebar.inline"

function CampaignDesk({ fileData, allFiles }: QuartzComponentProps) {
  const desk = fileData.frontmatter?.campaignDesk as Record<string, unknown> | undefined
  const location = allFiles.find(
    (file) =>
      isPublicRecord(file) &&
      typeof desk?.location === "string" &&
      file.frontmatter?.permalink === desk.location,
  )
  const facts = location?.frontmatter?.facts as Record<string, unknown> | undefined
  const region = [facts?.Subregion, facts?.Region]
    .filter((value) => typeof value === "string")
    .join(", ")
  const { updated, counts } = deskData(allFiles)
  const href = (slug: FullSlug) => resolveRelative(fileData.slug!, simplifySlug(slug))

  return (
    <>
      <section class="campaign-desk">
        <h2>Campaign Desk</h2>
        {location?.slug && (
          <div>
            <a class="internal campaign-desk__location" href={href(location.slug)}>
              {location.frontmatter?.title}
            </a>
            {region && <p>{region}</p>}
          </div>
        )}
        {typeof desk?.date === "string" && <p class="campaign-desk__date">{desk.date}</p>}
        {allFiles.some(
          (file) =>
            file.slug === mapSlug &&
            !file.unlisted &&
            !file.encrypted &&
            !isSpoilerFrontmatter(file.frontmatter),
        ) && (
          <a class="internal campaign-desk__map" href={href(mapSlug)}>
            Explore Map <span aria-hidden="true">→</span>
          </a>
        )}
      </section>
      {updated.length > 0 && (
        <section>
          <h2>Recently Updated</h2>
          <ul>
            {updated.map((file) => (
              <li key={file.slug}>
                <a class="internal" href={href(file.slug)}>
                  {file.frontmatter?.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2>Vault Statistics</h2>
        <dl>
          {Object.entries(counts).map(([label, count]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{count}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  )
}

const VaultSidebar: QuartzComponent = (props) => {
  const { fileData, allFiles } = props
  const slug = fileData.slug
  if (!slug || (slug !== "index" && !isPublicPage(fileData))) return null
  const home = slug === "index"
  // Folder layouts don't render the TOC even when their Markdown has headings.
  const related =
    home || (fileData.toc?.length && !slug.endsWith("/index"))
      ? []
      : selectRelatedRecords(fileData, allFiles.filter(isPublicRecord))
  return (
    <div class="vault-sidebar">
      {home && <CampaignDesk {...props} />}
      {related.length > 0 && (
        <section>
          <h2>Related Records</h2>
          <ul>
            {related.map((record) => (
              <li key={record.slug}>
                <a class="internal" href={resolveRelative(slug, simplifySlug(record.slug))}>
                  {record.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section data-recent-records={isPublicRecord(fileData) ? slug : ""} hidden>
        <header>
          <h2>Recently Viewed</h2>
          <button type="button" aria-label="Clear recently viewed records">
            Clear
          </button>
        </header>
        <ul />
      </section>
    </div>
  )
}

VaultSidebar.css = style
VaultSidebar.afterDOMLoaded = script
export default VaultSidebar
