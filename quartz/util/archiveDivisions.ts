export const archiveRoot = "aerathon---eternal-labyrinths"

export const publicDivisions = [
  { numeral: "I", label: "Annals & Antiquities", folder: "i.-annals--and--antiquities" },
  { numeral: "II", label: "The Living Atlas", folder: "ii.-the-living-atlas" },
  { numeral: "III", label: "Monthly Ledger", folder: "iii.-monthly-ledger" },
] as const

export function publicDivisionSlug(slug: string) {
  return publicDivisions.some(({ folder }) => slug.startsWith(`${archiveRoot}/${folder}/`))
}
