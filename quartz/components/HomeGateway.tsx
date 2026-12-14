import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { archiveRoot, publicDivisions } from "../util/archiveDivisions"
import { FilePath, FullSlug, resolveRelative, simplifySlug, slugifyFilePath } from "../util/path"
import { isSpoilerFrontmatter } from "../util/spoilers"

const descriptions = {
  I: "Foundational histories, vanished civilizations, relics, and disputed chronologies.",
  II: "The present-day world: its peoples, powers, settlements, and institutions.",
  III: "Developing events, field intelligence, notices, rumors, and active threats.",
}

type HomePath = {
  title: string
  icon?: "compass" | "stronghold"
  description: string
  links: { label: string; slug: FullSlug }[]
}

function homePaths({ fileData, allFiles }: QuartzComponentProps): HomePath[] {
  const paths: unknown = fileData.frontmatter?.homePaths
  if (!Array.isArray(paths)) return []

  const publicSlugs = new Set(
    allFiles
      .filter(
        (file) => !file.unlisted && !file.encrypted && !isSpoilerFrontmatter(file.frontmatter),
      )
      .map((file) => file.slug),
  )

  return paths.flatMap((group) => {
    if (typeof group?.title !== "string" || !Array.isArray(group.links)) return []
    const links = group.links.flatMap((link: unknown) => {
      if (typeof link !== "object" || !link || !("label" in link) || !("path" in link)) return []
      if (typeof link.label !== "string" || typeof link.path !== "string") return []
      const slug = slugifyFilePath(link.path as FilePath)
      return publicSlugs.has(slug) ? [{ label: link.label, slug }] : []
    })
    const description = typeof group.description === "string" ? group.description : ""
    const icon = group.icon === "compass" || group.icon === "stronghold" ? group.icon : undefined
    return links.length ? [{ title: group.title, icon, description, links }] : []
  })
}

function PathIcon({ icon }: Pick<HomePath, "icon">) {
  if (!icon) return null
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      aria-hidden="true"
    >
      {icon === "compass" ? (
        <>
          <circle cx="20" cy="20" r="14.5" />
          <path d="m20 1 4 15 15 4-15 4-4 15-4-15-15-4 15-4Z" fill="var(--light)" />
          <path
            d="M20 2v18l4-4Zm18 18H20l4 4ZM20 38V20l-4 4ZM2 20h18l-4-4Z"
            fill="currentColor"
            stroke="none"
          />
        </>
      ) : (
        <>
          <path d="M20 12V2l10 3-10 3M13 21V12h14v9M18 16v3m4-3v3" />
          <path d="M5 35V23l-2-3v-6h3v3h3v-3h4v7h14v-7h4v3h3v-3h3v6l-2 3v12ZM2 35h36M9 24v4m22-4v4" />
          <path d="M16 35v-5a4 4 0 0 1 8 0v5" />
        </>
      )}
    </svg>
  )
}

const HomeGateway: QuartzComponent = (props: QuartzComponentProps) => {
  const { slug } = props.fileData
  if (!slug) return null
  const paths = homePaths(props)

  return (
    <nav class="home-gateway" aria-label="Explore the Lore Vault">
      {paths.length > 0 && (
        <div class="home-gateway__paths">
          {paths.map((path) => (
            <section class="home-gateway__path" key={path.title}>
              <h2>
                <PathIcon icon={path.icon} />
                {path.title}
              </h2>
              {path.description && <p>{path.description}</p>}
              <ul>
                {path.links.map((link) => (
                  <li key={link.slug}>
                    <a class="internal" href={resolveRelative(slug, simplifySlug(link.slug))}>
                      {link.label}
                      <svg
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.5"
                        aria-hidden="true"
                      >
                        <path d="M2 10h15m-6-6 6 6-6 6" />
                      </svg>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <section class="home-gateway__archive" aria-labelledby="home-gateway-title">
        <h2 id="home-gateway-title">Browse the archive</h2>
        <div class="home-gateway__grid">
          {publicDivisions.map(({ numeral, label, folder }) => (
            <a
              key={folder}
              class="home-gateway__card internal"
              href={resolveRelative(slug, `${archiveRoot}/${folder}/overview` as FullSlug)}
            >
              <span class="home-gateway__numeral" aria-hidden="true">
                {numeral}
              </span>
              <span class="home-gateway__card-copy">
                <strong>{label}</strong>
                <span>{descriptions[numeral]}</span>
              </span>
            </a>
          ))}
        </div>
      </section>
    </nav>
  )
}

export default (() => HomeGateway) satisfies QuartzComponentConstructor
