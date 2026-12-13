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
    return links.length ? [{ title: group.title, description, links }] : []
  })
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
              <h2>{path.title}</h2>
              {path.description && <p>{path.description}</p>}
              <ul>
                {path.links.map((link) => (
                  <li key={link.slug}>
                    <a class="internal" href={resolveRelative(slug, simplifySlug(link.slug))}>
                      {link.label}
                      <span aria-hidden="true">→</span>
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
