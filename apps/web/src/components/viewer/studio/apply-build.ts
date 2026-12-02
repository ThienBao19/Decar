import * as THREE from 'three'
import type { StudioBuildConfig, StudioPaintFinish, StudioWheelFinish, StudioLightTint } from '@decar/shared'

import type { StudioConfig } from '@/lib/model-registry'

import { toPhysical } from './car'

// Applies a Builder 2.0 config to a loaded studio model. Every apply starts from a snapshot
// of the model as loaded, so switching options back and forth never drifts.

type Physical = THREE.MeshPhysicalMaterial
type Corner = 'FL' | 'FR' | 'RL' | 'RR'

const SNAPSHOT_KEYS = [
  'color', 'map', 'metalness', 'roughness', 'clearcoat', 'clearcoatRoughness', 'iridescence', 'iridescenceIOR', 'opacity',
] as const

type Snapshot = Partial<Record<(typeof SNAPSHOT_KEYS)[number], unknown>>

interface PlacedNode {
  node: THREE.Object3D
  base: THREE.Vector3
  side: 1 | -1
}

export interface BuildHandles {
  paint: Physical[]
  livery: Physical[]
  // Rims the wheel finish goes to: the car's own, or a fitted wheel's (withWheelRims)
  rims: Physical[]
  stockRims: Physical[]
  calipers: Physical[]
  glass: Physical[]
  // Body parts that move with ride height: every root node except wheels and brakes
  body: PlacedNode[]
  // Wheels and brakes, moved out along the axle by the track setting
  corners: PlacedNode[]
  axle: THREE.Vector3
  // Model units per metre, since the car is scaled to its real length
  unitsPerMetre: number
  headColor: string
  snapshots: Map<THREE.Material, Snapshot>
}

const PAINT: Record<StudioPaintFinish, Partial<Physical>> = {
  gloss: { metalness: 0.1, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0 },
  metallic: { metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0 },
  pearl: { metalness: 0.25, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0.4, iridescenceIOR: 1.5 },
  satin: { metalness: 0.2, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.5, iridescence: 0 },
  matte: { metalness: 0.05, roughness: 0.85, clearcoat: 0, iridescence: 0 },
  chrome: { metalness: 1, roughness: 0.06, clearcoat: 0, iridescence: 0 },
}

const WHEELS: Record<Exclude<StudioWheelFinish, 'oem'>, { color: string } & Omit<Partial<Physical>, 'color'>> = {
  'gloss-black': { color: '#0b0b0c', metalness: 0.2, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 },
  'satin-black': { color: '#121214', metalness: 0.3, roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.4 },
  silver: { color: '#c8cacd', metalness: 1, roughness: 0.25, clearcoat: 0 },
  gunmetal: { color: '#4a4d52', metalness: 1, roughness: 0.35, clearcoat: 0 },
  bronze: { color: '#8a6a3a', metalness: 1, roughness: 0.3, clearcoat: 0 },
  chrome: { color: '#f2f2f2', metalness: 1, roughness: 0.05, clearcoat: 0 },
}

export const HEAD_LIGHT_COLORS: Record<StudioLightTint, string> = {
  oem: '#f4f8ff', warm: '#ffd9a0', cool: '#cfe0ff', yellow: '#ffd24a',
}

const matches = (m: THREE.Material, keys: string[] = []) => keys.some((k) => m.name.toLowerCase().includes(k.toLowerCase()))

function meshMaterials(root: THREE.Object3D): THREE.Material[] {
  const out = new Set<THREE.Material>()
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) out.add(m)
  })
  return [...out]
}

// Builder settings need clearcoat and iridescence; swap any standard material for a physical one
function physicalIn(root: THREE.Object3D, pick: (m: THREE.Material) => boolean): Physical[] {
  const swapped = new Map<THREE.Material, Physical>()
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    const upgrade = (m: THREE.Material): THREE.Material => {
      if (!pick(m)) return m
      if (m instanceof THREE.MeshPhysicalMaterial) return m
      if (!(m instanceof THREE.MeshStandardMaterial)) return m
      const phys = swapped.get(m) ?? toPhysical(m, {})
      swapped.set(m, phys)
      return phys
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(upgrade) : upgrade(mesh.material)
  })
  return meshMaterials(root).filter((m): m is Physical => m instanceof THREE.MeshPhysicalMaterial && pick(m))
}

function snapshot(m: THREE.Material): Snapshot {
  const record = m as unknown as Record<string, unknown>
  return Object.fromEntries(SNAPSHOT_KEYS.map((k) => {
    const v = record[k]
    return [k, v instanceof THREE.Color ? v.clone() : v]
  }))
}

function restore(m: THREE.Material, snap: Snapshot) {
  const record = m as unknown as Record<string, unknown>
  for (const [k, v] of Object.entries(snap)) {
    if (v instanceof THREE.Color) (record[k] as THREE.Color).copy(v)
    else if (v !== undefined) record[k] = v
  }
  m.needsUpdate = true
}

const cornerOf = (name: string): Corner | null => (/^(wheel|brake)_(FL|FR|RL|RR)$/.exec(name)?.[2] as Corner) ?? null

export function collectBuildHandles(model: THREE.Object3D, studio: StudioConfig, axle: THREE.Vector3): BuildHandles {
  const named = (name: string) => model.getObjectByName(name)
  const inNodes = (names: string[], pick: (m: THREE.Material) => boolean = () => true) =>
    names.map(named).filter((n): n is THREE.Object3D => Boolean(n)).flatMap((n) => physicalIn(n, pick))
  const corners = ['FL', 'FR', 'RL', 'RR'] as const

  const paint = physicalIn(model, (m) => matches(m, studio.paint?.materials))
  const livery = physicalIn(model, (m) => matches(m, studio.builder?.livery))
  const rims = physicalIn(model, (m) => matches(m, studio.builder?.rims))
  const calipers = [...new Set(inNodes(corners.map((c) => `brake_${c}`)))]
  const glass = [...new Set(inNodes(['glass']))]

  const place = (node: THREE.Object3D, side: 1 | -1): PlacedNode => ({ node, base: node.position.clone(), side })
  const body: PlacedNode[] = []
  const placed: PlacedNode[] = []
  for (const child of model.children) {
    const corner = cornerOf(child.name)
    if (corner) placed.push(place(child, corner[1] === 'L' ? 1 : -1))
    else body.push(place(child, 1))
  }

  const all = [...paint, ...livery, ...rims, ...calipers, ...glass]
  return {
    paint, livery, rims, stockRims: rims, calipers, glass, body, corners: placed,
    axle: axle.clone().normalize(),
    unitsPerMetre: 1 / model.scale.x,
    headColor: HEAD_LIGHT_COLORS.oem,
    snapshots: new Map(all.map((m) => [m, snapshot(m)])),
  }
}

/**
 * Points the wheel finish at fitted wheels (the wheel library), or back at the car's own rims
 * for null. Fitted wheels have materials of their own (wheel-swap.ts), so nothing to undo here.
 */
export function withWheelRims(h: BuildHandles, roots: THREE.Object3D[] | null, rimKeys: string[] = []): BuildHandles {
  if (!roots) return { ...h, rims: h.stockRims }
  const rims = [...new Set(roots.flatMap((r) => physicalIn(r, (m) => matches(m, rimKeys))))]
  const snapshots = new Map(h.snapshots)
  for (const m of rims) if (!snapshots.has(m)) snapshots.set(m, snapshot(m))
  return { ...h, rims, snapshots }
}

function setPaint(m: Physical, color: string, finish: StudioPaintFinish) {
  m.color.set(color)
  Object.assign(m, PAINT[finish])
}

export function applyBuild(h: BuildHandles, config: StudioBuildConfig): BuildHandles {
  for (const [m, snap] of h.snapshots) restore(m, snap)

  for (const m of h.paint) setPaint(m, config.paint.color, config.paint.finish)
  // Without the livery the decal panels take the body paint, decal texture removed
  if (!config.paint.livery) {
    for (const m of h.livery) {
      m.map = null
      setPaint(m, config.paint.color, config.paint.finish)
    }
  }
  if (config.wheels.finish !== 'oem') {
    const { color, ...rest } = WHEELS[config.wheels.finish]
    for (const m of h.rims) {
      m.map = null
      m.color.set(color)
      Object.assign(m, rest)
    }
  }
  for (const m of h.calipers) {
    m.color.set(config.calipers)
    m.roughness = 0.4
  }
  // Tint is the share of light blocked; keep a trace of glass even when clear
  for (const m of h.glass) {
    m.color.set('#000000')
    m.opacity = Math.max(0.08, config.glassTint / 100)
    m.transparent = true
  }
  for (const m of h.snapshots.keys()) m.needsUpdate = true

  const lower = (config.rideHeightMm / 1000) * h.unitsPerMetre
  for (const { node, base } of h.body) node.position.set(base.x, base.y + lower, base.z)
  const out = (config.trackMm / 1000) * h.unitsPerMetre
  for (const { node, base, side } of h.corners) node.position.copy(base).addScaledVector(h.axle, side * out)

  return { ...h, headColor: HEAD_LIGHT_COLORS[config.lights] }
}