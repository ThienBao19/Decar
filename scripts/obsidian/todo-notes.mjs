// Draft notes for catalogue vehicles that have no exterior data yet, so the data can be filled
// in Obsidian. Pure helpers of make-todo.mjs: grouping, ordering and the note text.
const BODY_LABELS = {
  sedan: 'Sedan', suv: 'SUV', coupe: 'Coupe', hatchback: 'Hatchback', wagon: 'Wagon', van: 'Van', pickup: 'Pickup',
}
const FILE_UNSAFE = /[\\/:*?"<>|#^[\]]/g

export const groupKey = (make, model, year) => `${String(make).trim().toLowerCase()}|${String(model).trim().toLowerCase()}|${year}`

// Enrichment saves a body type with all dimensions 0, so a body type alone is not enough
const lacksData = (v) => !v.bodyType || v.hasDimensions === false

// One entry per make + model + year that lacks exterior data and has a passenger body,
// newest years first, then by make and model; groups already in the vault are left out
export function missingGroups(vehicles, classify, existing = new Set()) {
  const groups = new Map()
  for (const v of vehicles) {
    const key = groupKey(v.make, v.model, v.year)
    if (existing.has(key)) continue
    const group = groups.get(key) ?? { make: v.make, model: v.model, year: v.year, missing: false, count: 0 }
    groups.set(key, { ...group, missing: group.missing || lacksData(v), count: group.count + 1 })
  }
  return [...groups.values()]
    .filter((g) => g.missing)
    .map((g) => ({ ...g, style: classify(g.make, g.model) }))
    .filter((g) => g.style in BODY_LABELS)
    .sort((a, b) => b.year - a.year || a.make.localeCompare(b.make) || a.model.localeCompare(b.model))
}

const titleCase = (s) => String(s).toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase())

export const draftFileName = (g) => `${titleCase(g.make)} ${g.model} ${g.year}.md`.replace(FILE_UNSAFE, '-')

const quote = (s) => JSON.stringify(String(s))

export function draftNote(g) {
  return `---
draft: true
make: ${quote(g.make)}
model: ${quote(g.model)}
year: ${g.year}
bodyType: ${BODY_LABELS[g.style]}
lengthMm:
widthMm:
heightMm:
wheelbaseMm:
colors:
source:
---
Bản nháp do \`pnpm obsidian:todo\` tạo: ${g.count} xe trong catalogue (mọi phiên bản và thị trường) chưa có thông số.
Kiểu thân "${BODY_LABELS[g.style]}" là ước đoán, hãy sửa nếu sai.

Điền 4 kích thước (mm), màu (mỗi dòng "Tên màu #rrggbb", màu đầu là màu chính) và nguồn số liệu,
rồi đổi \`draft\` thành false. \`pnpm obsidian:import\` bỏ qua note còn \`draft: true\`.
`
}
