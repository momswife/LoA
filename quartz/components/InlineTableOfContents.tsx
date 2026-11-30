import { i18n } from "../i18n"
import type { QuartzComponent } from "./types"

const InlineTableOfContents: QuartzComponent = ({ cfg, fileData }) => {
  if (!fileData.toc?.length) return null

  return (
    <details class="inline-toc">
      <summary>{i18n(cfg.locale).components.tableOfContents.title}</summary>
      <ul>
        {fileData.toc.map(({ slug, depth, text }) => (
          <li key={slug} data-depth={depth}>
            <a href={`#${slug}`}>{text}</a>
          </li>
        ))}
      </ul>
    </details>
  )
}

export default InlineTableOfContents
