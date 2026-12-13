import fs from "fs"
import path from "path"
import { Root, Code, Html } from "mdast"
import YAML from "yaml"
import { SKIP, visit } from "unist-util-visit"
import { QuartzTransformerPlugin } from "../types"
import {
  FilePath,
  FullSlug,
  RelativeURL,
  resolveRelative,
  slugifyFilePath,
  transformLink,
} from "../../util/path"
import { JSResource, CSSResource } from "../../util/resources"
// @ts-expect-error -- The Quartz loader imports this module as raw source text.
import script from "../../components/scripts/aerathon-map.inline"
import style from "../../components/styles/aerathon-map.scss"
import { normalizeMapQuests, type MapQuest } from "../../util/mapQuests"

type RawMapPin = {
  id?: unknown
  number?: unknown
  title?: unknown
  type?: unknown
  category?: unknown
  status?: unknown
  summary?: unknown
  description?: unknown
  link?: unknown
  x?: unknown
  y?: unknown
  position?: unknown
  incomplete?: unknown
  quest?: unknown
  quests?: unknown
}

type RawMapConfig = {
  label?: unknown
  image?: unknown
  height?: unknown
  locations?: unknown
  pins?: unknown
}

type RawLocationDataset = {
  schemaVersion?: unknown
  map?: unknown
  categories?: unknown
  locations?: unknown
}

type MapPin = {
  id?: string
  number?: number
  title?: string
  type?: string
  typeLabel?: string
  status?: string
  summary?: string
  description?: string
  link?: RelativeURL
  sourceLink?: string
  x?: number
  y?: number
  incomplete?: boolean
  hasQuest?: boolean
  quests?: MapQuest[]
}

type MapDatasetMeta = {
  schemaVersion: number
  source: string
  map: {
    id: string
    label: string
    image: string
    expectedLocationCount: number
    suppliedLocationCount: number
    incompleteLocationNumbers: number[]
  }
  categories: Record<string, string>
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const isString = (value: unknown): value is string => typeof value === "string" && value.length > 0
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const markerTypes = [
  { id: "country", label: "Countries" },
  { id: "city", label: "Cities" },
  { id: "town", label: "Towns" },
  { id: "isle", label: "Isles" },
  { id: "geographic-region", label: "Geographic Regions" },
  { id: "geographic-landmark", label: "Geographic Landmarks" },
  { id: "notable-location", label: "Notable Locations" },
  { id: "labyrinth", label: "Labyrinths" },
] as const

const markerTypeAliases = new Map<string, (typeof markerTypes)[number]>([
  ["country", markerTypes[0]],
  ["countries", markerTypes[0]],
  ["city", markerTypes[1]],
  ["cities", markerTypes[1]],
  ["town", markerTypes[2]],
  ["towns", markerTypes[2]],
  ["isle", markerTypes[3]],
  ["isles", markerTypes[3]],
  ["island", markerTypes[3]],
  ["islands", markerTypes[3]],
  ["geographic region", markerTypes[4]],
  ["geographic-region", markerTypes[4]],
  ["region", markerTypes[4]],
  ["regions", markerTypes[4]],
  ["geographic landmark", markerTypes[5]],
  ["geographic-landmark", markerTypes[5]],
  ["landmark", markerTypes[5]],
  ["landmarks", markerTypes[5]],
  ["notable location", markerTypes[6]],
  ["notable-location", markerTypes[6]],
  ["location", markerTypes[6]],
  ["locations", markerTypes[6]],
  ["labyrinth", markerTypes[7]],
  ["labyrinths", markerTypes[7]],
])

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function escapeAttribute(value: string): string {
  return escapeHtml(value).replace(/'/g, "&#39;")
}

function toNumber(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN
  return Number.isFinite(parsed) ? parsed : undefined
}

function normalizeMarkerType(value: unknown) {
  if (!isString(value)) return markerTypeAliases.get("location")!
  return markerTypeAliases.get(value.trim().toLowerCase()) ?? markerTypeAliases.get("location")!
}

function normalizeCategories(value: unknown): Record<string, string> {
  if (!isRecord(value)) {
    return Object.fromEntries(markerTypes.map((type) => [type.id, type.label]))
  }

  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => isString(entry[1])),
  )
}

function normalizeLink(
  value: unknown,
  currentSlug: FullSlug,
  allSlugs: FullSlug[],
): Pick<MapPin, "link" | "sourceLink"> {
  if (!isString(value)) return {}
  return {
    link: transformLink(currentSlug, value, { strategy: "shortest", allSlugs }),
    sourceLink: value,
  }
}

function normalizeInlinePin(
  pin: RawMapPin,
  currentSlug: FullSlug,
  allSlugs: FullSlug[],
): MapPin | null {
  const x = toNumber(pin.x)
  const y = toNumber(pin.y)
  if (!isString(pin.title) || x === undefined || y === undefined) return null
  const markerType = normalizeMarkerType(pin.type)
  const rawSummary = isString(pin.summary) ? pin.summary : undefined
  const hasQuest =
    normalizeMapQuests(pin.quests).length > 0 ||
    pin.quest === true ||
    rawSummary?.includes("(!)") === true

  return {
    id: isString(pin.id) ? pin.id : undefined,
    number: toNumber(pin.number),
    title: pin.title,
    type: markerType.id,
    typeLabel: markerType.label,
    status: isString(pin.status) ? pin.status : undefined,
    summary: rawSummary?.replace(/\s*\(!\)/g, "").trim() || undefined,
    quests: normalizeMapQuests(pin.quests),
    hasQuest,
    ...normalizeLink(pin.link, currentSlug, allSlugs),
    x: clamp(x, 0, 100),
    y: clamp(y, 0, 100),
  }
}

function normalizeDatasetLocation(
  location: RawMapPin,
  categories: Record<string, string>,
  currentSlug: FullSlug,
  allSlugs: FullSlug[],
): MapPin | null {
  const number = toNumber(location.number)
  const id = isString(location.id)
    ? location.id
    : number !== undefined
      ? `location-${String(number).padStart(3, "0")}`
      : undefined
  if (!id) return null

  const category = isString(location.category) ? location.category : "unassigned"
  const position = isRecord(location.position) ? location.position : undefined
  const x = toNumber(position?.x)
  const y = toNumber(position?.y)
  const hasPosition = x !== undefined && y !== undefined
  const rawSummary = isString(location.summary) ? location.summary : undefined
  const rawDescription = isString(location.description) ? location.description : undefined
  const hasQuest =
    normalizeMapQuests(location.quests).length > 0 ||
    location.quest === true ||
    rawSummary?.includes("(!)") === true ||
    rawDescription?.includes("(!)") === true
  const withoutQuestFlag = (value: string | undefined) =>
    value?.replace(/\s*\(!\)/g, "").trim() || undefined

  return {
    id,
    number,
    title: isString(location.title) ? location.title : undefined,
    type: category,
    typeLabel: categories[category] ?? category,
    status: isString(location.status) ? location.status : undefined,
    summary: withoutQuestFlag(rawSummary),
    description: withoutQuestFlag(rawDescription),
    quests: normalizeMapQuests(location.quests),
    hasQuest,
    ...normalizeLink(location.link, currentSlug, allSlugs),
    x: hasPosition ? clamp(x, 0, 100) : undefined,
    y: hasPosition ? clamp(y, 0, 100) : undefined,
    incomplete:
      location.incomplete === true || !isString(location.title) || !isString(location.summary),
  }
}

function readLocationDataset(source: string, contentDirectory: string): RawLocationDataset {
  const contentRoot = path.resolve(contentDirectory)
  const absolutePath = path.resolve(contentRoot, source)
  const relativePath = path.relative(contentRoot, absolutePath)
  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    throw new Error("locations file must be inside the content directory")
  }

  const parsed = YAML.parse(fs.readFileSync(absolutePath, "utf8"))
  if (!isRecord(parsed)) throw new Error("locations file must contain a YAML object")
  return parsed as RawLocationDataset
}

function renderMap(
  config: RawMapConfig,
  currentSlug: FullSlug,
  allSlugs: FullSlug[],
  contentDirectory: string,
) {
  let rawDataset: RawLocationDataset | undefined
  const locationsSource = isString(config.locations) ? config.locations : undefined
  if (locationsSource) {
    try {
      rawDataset = readLocationDataset(locationsSource, contentDirectory)
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown locations error"
      return `<p><strong>Map error:</strong> ${escapeHtml(message)}.</p>`
    }
  }

  const rawDatasetMap = isRecord(rawDataset?.map) ? rawDataset.map : {}
  const image = isString(config.image)
    ? config.image
    : isString(rawDatasetMap.image)
      ? rawDatasetMap.image
      : undefined
  if (!image) return `<p><strong>Map error:</strong> missing image.</p>`

  const imageSlug = slugifyFilePath(image as FilePath)
  // Sibling WebPs let the viewer start with an overview and load detail on demand.
  const viewerImageSlug = imageSlug.replace(/\.(?:jpe?g|png)$/i, "-viewer.webp") as FullSlug
  const overviewImageSlug = imageSlug.replace(/\.(?:jpe?g|png)$/i, "-overview.webp") as FullSlug
  const detailImage = allSlugs.includes(viewerImageSlug) ? viewerImageSlug : imageSlug
  const hasOverview = overviewImageSlug !== imageSlug && allSlugs.includes(overviewImageSlug)
  const imageUrl = resolveRelative(currentSlug, hasOverview ? overviewImageSlug : detailImage)
  const detailSource = hasOverview
    ? ` data-map-detail-src="${escapeAttribute(resolveRelative(currentSlug, detailImage))}"`
    : ""
  const label = isString(config.label)
    ? config.label
    : isString(rawDatasetMap.label)
      ? rawDatasetMap.label
      : "Map"
  const categories = normalizeCategories(rawDataset?.categories)

  const pins = rawDataset
    ? Array.isArray(rawDataset.locations)
      ? rawDataset.locations
          .map((location) =>
            normalizeDatasetLocation(location as RawMapPin, categories, currentSlug, allSlugs),
          )
          .filter((pin): pin is MapPin => pin !== null)
      : []
    : Array.isArray(config.pins)
      ? config.pins
          .map((pin) => normalizeInlinePin(pin as RawMapPin, currentSlug, allSlugs))
          .filter((pin): pin is MapPin => pin !== null)
      : []

  const dataset: MapDatasetMeta | undefined = rawDataset
    ? {
        schemaVersion: toNumber(rawDataset.schemaVersion) ?? 1,
        source: locationsSource!,
        map: {
          id: isString(rawDatasetMap.id) ? rawDatasetMap.id : imageSlug,
          label,
          image,
          expectedLocationCount: toNumber(rawDatasetMap.expectedLocationCount) ?? pins.length,
          suppliedLocationCount:
            toNumber(rawDatasetMap.suppliedLocationCount) ??
            pins.filter((pin) => !pin.incomplete).length,
          incompleteLocationNumbers: Array.isArray(rawDatasetMap.incompleteLocationNumbers)
            ? rawDatasetMap.incompleteLocationNumbers
                .map(toNumber)
                .filter((number): number is number => number !== undefined)
            : pins
                .filter((pin) => pin.incomplete && pin.number !== undefined)
                .map((pin) => pin.number!),
        },
        categories,
      }
    : undefined

  const height = isString(config.height) ? config.height : "min(78vh, 760px)"
  const mapData = escapeAttribute(JSON.stringify({ pins, dataset }))
  const mapId = dataset?.map.id ?? imageSlug
  const legend = Object.entries(categories)
    .map(
      ([id, categoryLabel]) =>
        `<li><span class="aerathon-map__legend-dot" data-type="${escapeAttribute(id)}"></span>${escapeHtml(categoryLabel)}</li>`,
    )
    .join("")
  const categoryOptions = Object.entries(categories)
    .map(
      ([id, categoryLabel]) =>
        `<option value="${escapeAttribute(id)}">${escapeHtml(categoryLabel)}</option>`,
    )
    .join("")
  const exportLabel = dataset ? "Export full YAML" : "Export pins"

  return `<div class="aerathon-map" style="--aerathon-map-height: ${escapeAttribute(
    height,
  )}" data-map='${mapData}' data-map-id="${escapeAttribute(mapId)}">
  <div class="aerathon-map__toolbar" role="group" aria-label="Map controls">
    <div class="aerathon-map__controls">
      <button class="aerathon-map__control aerathon-map__locations-toggle" type="button" data-map-locations="toggle" aria-expanded="false">Find a location</button>
      <button class="aerathon-map__control" type="button" data-map-zoom="in" aria-label="Zoom in">+</button>
      <button class="aerathon-map__control" type="button" data-map-zoom="out" aria-label="Zoom out">-</button>
      <button class="aerathon-map__control" type="button" data-map-zoom="reset" aria-label="Reset map view">Reset</button>
      <button class="aerathon-map__control aerathon-map__fullscreen-toggle" type="button" data-map-fullscreen aria-label="Expand map to fullscreen">Expand</button>
      <button class="aerathon-map__control aerathon-map__pins-toggle" type="button" data-map-export="copy">${exportLabel}</button>
      <span class="aerathon-map__export-status" data-map-export="status" role="status" aria-live="polite"></span>
    </div>
    <details class="aerathon-map__legend">
      <summary>Map Key</summary>
      <ul>${legend}</ul>
    </details>
  </div>
  <div class="aerathon-map__viewport" role="region" aria-label="Interactive map of ${escapeAttribute(label)}">
    <div class="aerathon-map__canvas">
      <div class="aerathon-map__stage">
        <img class="aerathon-map__image" src="${escapeAttribute(
          imageUrl,
        )}" alt="${escapeAttribute(label)}" loading="lazy" decoding="async" draggable="false"${detailSource} />
        <div class="aerathon-map__pins" role="group" aria-label="Map pins" aria-description="Use the arrow keys to move between pins."></div>
      </div>
    </div>
    <section class="aerathon-map__locations-panel" hidden aria-label="Map locations">
      <button class="aerathon-map__locations-close" type="button" data-map-locations="close" aria-label="Close locations">&times;</button>
      <div class="aerathon-map__locations-header">
        <h3>Locations</h3>
        <div class="aerathon-map__locations-meta">
          <span class="aerathon-map__locations-progress" role="status"></span>
          <span class="aerathon-map__locations-save-state" data-state="ready">Ready to export</span>
        </div>
      </div>
      <input class="aerathon-map__locations-search" type="search" placeholder="Search locations" aria-label="Search locations" />
      <div class="aerathon-map__locations-view-filters">
        <label>Category
          <select data-map-category-filter><option value="">All categories</option>${categoryOptions}</select>
        </label>
        <label class="aerathon-map__locations-quests"><input type="checkbox" data-map-quest-filter /> Quest locations only</label>
      </div>
      <div class="aerathon-map__locations-filters" aria-label="Filter locations">
        <button type="button" data-map-location-filter="all" aria-pressed="true">All</button>
        <button type="button" data-map-location-filter="unplaced" aria-pressed="false">Unplaced</button>
        <button type="button" data-map-location-filter="placed" aria-pressed="false">Placed</button>
      </div>
      <p class="aerathon-map__locations-hint">Select an unplaced location, then click the map to position it.</p>
      <ol class="aerathon-map__locations-list"></ol>
    </section>
    <section class="aerathon-map__popup" hidden aria-label="Map location details">
      <button class="aerathon-map__popup-close" type="button" aria-label="Close map pin details">&times;</button>
      <span class="aerathon-map__popup-quest" hidden>! Possible quest</span>
      <h3 class="aerathon-map__popup-title" tabindex="-1"></h3>
      <div class="aerathon-map__popup-meta">
        <span class="aerathon-map__popup-number"></span>
        <span class="aerathon-map__popup-category"></span>
        <span class="aerathon-map__popup-status"></span>
      </div>
      <p class="aerathon-map__popup-summary"></p>
      <div class="aerathon-map__popup-actions">
        <a class="aerathon-map__popup-link aerathon-map__control"${
          dataset ? "" : ' target="_blank" rel="noopener noreferrer"'
        } hidden>${dataset ? "Read entry" : "Open record"}</a>
        <div class="aerathon-map__pin-share" hidden>
          <button type="button" class="aerathon-map__control" data-map-pin-share>Copy pin link</button>
          <span role="status"></span>
          <input type="text" aria-label="Pin link" readonly hidden />
        </div>
      </div>
      <ul class="aerathon-map__popup-quests" hidden aria-label="Quest hooks"></ul>
      <details class="aerathon-map__popup-more" hidden>
        <summary>More details</summary>
        <p class="aerathon-map__popup-description"></p>
      </details>
    </section>
    <section class="aerathon-map__editor" hidden aria-label="Map location editor">
      <button class="aerathon-map__editor-close" type="button" data-map-editor="cancel" aria-label="Cancel editing location">&times;</button>
      <h3>Location Editor</h3>
      <label>Title <input data-map-field="title" /></label>
      <div class="aerathon-map__editor-grid">
        <label>Category
          <select data-map-field="type">${categoryOptions}</select>
        </label>
        <label>Status <input data-map-field="status" /></label>
      </div>
      <label>Summary <textarea data-map-field="summary"></textarea></label>
      <label class="aerathon-map__editor-check"><input type="checkbox" data-map-field="quest" /> Possible quest at this location</label>
      <details class="aerathon-map__editor-more">
        <summary>Description, link &amp; position</summary>
        <label>Description <textarea data-map-field="description"></textarea></label>
        <label>Link <input data-map-field="sourceLink" /></label>
        <div class="aerathon-map__editor-grid">
          <label>Number <input data-map-field="number" inputmode="numeric" readonly /></label>
          <label>X <input data-map-field="x" inputmode="decimal" /></label>
          <label>Y <input data-map-field="y" inputmode="decimal" /></label>
        </div>
      </details>
      <div class="aerathon-map__editor-actions">
        <button type="button" data-map-editor="save">Save location</button>
        <button type="button" data-map-editor="delete">${dataset ? "Unplace" : "Delete"}</button>
      </div>
    </section>
  </div>
</div>`
}

export const AerathonMap: QuartzTransformerPlugin = () => {
  return {
    name: "AerathonMap",
    markdownPlugins(ctx) {
      return [
        () => {
          return (tree: Root, file) => {
            visit(tree, "code", (node: Code, index, parent) => {
              if (node.lang !== "aerathon-map" || !parent || index === undefined) return

              let config: RawMapConfig
              try {
                config = (YAML.parse(node.value) ?? {}) as RawMapConfig
              } catch {
                config = { image: undefined }
              }

              const htmlNode: Html = {
                type: "html",
                value: renderMap(
                  config,
                  file.data.slug!,
                  ctx.allSlugs ?? [],
                  String(ctx.argv.directory),
                ),
              }

              parent.children.splice(index, 1, htmlNode)
              return SKIP
            })
          }
        },
      ]
    },
    externalResources() {
      const js: JSResource[] = [
        {
          script,
          loadTime: "afterDOMReady",
          contentType: "inline",
        },
      ]
      const css: CSSResource[] = [
        {
          content: style,
          inline: true,
        },
      ]

      return { js, css }
    },
  }
}
