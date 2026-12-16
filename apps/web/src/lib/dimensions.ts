interface Dimensions {
  lengthMm: number
  widthMm: number
  heightMm: number
  wheelbaseMm: number
}

// Enrichment stores 0 when a source has no figure, so 0 means "unknown" and is left out
export function dimensionRows(exterior: Dimensions | null | undefined): { label: string; value: string }[] {
  if (!exterior) return []
  return [
    { label: 'Length', mm: exterior.lengthMm },
    { label: 'Width', mm: exterior.widthMm },
    { label: 'Height', mm: exterior.heightMm },
    { label: 'Wheelbase', mm: exterior.wheelbaseMm },
  ]
    .filter(({ mm }) => mm > 0)
    .map(({ label, mm }) => ({ label, value: `${mm} mm` }))
}
