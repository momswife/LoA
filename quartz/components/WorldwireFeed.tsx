import { QuartzComponent, QuartzComponentConstructor } from "./types"
import {
  initialThreadlinePostIds,
  markerLabels,
  markerText,
  randomThreadlineTags,
  ThreadlinePost,
  threadlinePosts,
} from "./data/threadlinePosts"
import style from "./styles/worldwireFeed.scss"

// @ts-expect-error -- The Quartz loader imports this module as raw source text.
import script from "./scripts/threadline.inline"

function ThreadlineCard({ post }: { post: ThreadlinePost }) {
  return (
    <article
      class="worldwire-post"
      data-threadline-card
      data-threadline-post-id={post.id}
      data-threadline-handle-value={post.handle}
      data-threadline-marker-value={post.marker}
    >
      <header class="worldwire-post__identity">
        <span class="worldwire-post__avatar" data-threadline-avatar aria-hidden="true">
          {post.avatar}
        </span>
        <span class="worldwire-post__byline">
          <span class="worldwire-post__name-line">
            <strong data-threadline-source>{post.source}</strong>
            <span
              class="worldwire-post__marker"
              data-threadline-marker
              data-marker={post.marker}
              hidden={post.marker === "field"}
              aria-label={markerLabels[post.marker]}
            >
              {markerText[post.marker]}
            </span>
          </span>
          <span>
            <span data-threadline-handle>{post.handle}</span>
            <span aria-hidden="true"> · </span>
            <span data-threadline-age aria-label="Loading post age">
              …
            </span>
          </span>
        </span>
      </header>
      <p class="worldwire-post__text" data-threadline-text>
        {post.text}
      </p>
      <p class="worldwire-post__tags" data-threadline-tags>
        {randomThreadlineTags(post).map((tag) => (
          <span>{tag}</span>
        ))}
      </p>
    </article>
  )
}

const WorldwireFeed: QuartzComponent = () => {
  const initialPosts = initialThreadlinePostIds.flatMap((id) => {
    const post = threadlinePosts.find((candidate) => candidate.id === id)
    return post ? [post] : []
  })

  return (
    <section class="worldwire" aria-labelledby="worldwire-title">
      <p class="worldwire__network">Threadline</p>
      <header class="worldwire__header">
        <div>
          <h2 id="worldwire-title">
            <svg
              viewBox="0 0 40 40"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M9 3a16 16 0 0 0 0 23M31 3a16 16 0 0 1 0 23M13 7a10 10 0 0 0 0 15M27 7a10 10 0 0 1 0 15" />
              <circle cx="20" cy="14.5" r="2.5" fill="currentColor" />
              <path d="m13 37 7-20 7 20M11 37h18M17 26l9 9m-3-9-9 9" />
            </svg>
            Live Across Aerathon
          </h2>
          <p class="worldwire__dek">Public signals, field reports, and developing stories</p>
        </div>
        <div class="worldwire__controls">
          <div class="worldwire__live" aria-label="Live transmission">
            <span aria-hidden="true"></span>
            Live
          </div>
          <button
            class="worldwire__toggle"
            type="button"
            data-threadline-toggle
            aria-pressed="false"
            aria-label="Pause Threadline updates"
          >
            <span aria-hidden="true" data-threadline-toggle-icon>
              Ⅱ
            </span>
            <span data-threadline-toggle-label>Pause</span>
          </button>
        </div>
      </header>

      <div class="worldwire__feed" aria-label="Latest Threadline posts">
        {initialPosts.map((post) => (
          <ThreadlineCard post={post} />
        ))}
        <aside class="worldwire__notice" role="note">
          Worldwire broadcasts are fleeting and provisional. Reports may be corrected, contradicted,
          or lost before they ever enter the permanent archive.
        </aside>
      </div>
      <p
        class="worldwire__announcer"
        data-threadline-announcer
        aria-live="polite"
        aria-atomic="true"
      ></p>
    </section>
  )
}

WorldwireFeed.css = style
WorldwireFeed.afterDOMLoaded = script

export default (() => WorldwireFeed) satisfies QuartzComponentConstructor
