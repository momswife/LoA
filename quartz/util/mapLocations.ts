export function matchesLocationFilters(
  pin: { type?: string; hasQuest?: boolean },
  category: string,
  questsOnly: boolean,
): boolean {
  return (!category || pin.type === category) && (!questsOnly || pin.hasQuest === true)
}

export function mapPinShareUrl(pageUrl: string, pinId: string): string {
  const url = new URL(pageUrl)
  url.hash = ""
  url.search = new URLSearchParams({ pin: pinId }).toString()
  return url.href
}

export function sharedMapPinId(search: string): string | null {
  return new URLSearchParams(search).get("pin") || null
}
