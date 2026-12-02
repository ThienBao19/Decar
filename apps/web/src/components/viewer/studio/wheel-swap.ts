import * as THREE from 'three'

import type { StudioConfig } from '@/lib/model-registry'

// The wheel library: fits another studio model's wheels onto a car. Each fitted wheel goes
// inside the car's own wheel_* node (see "Parts contract" in docs/models.md), so it spins,
// steers and moves with ride height and spacers exactly like the stock wheel it replaces.

type Forward = StudioConfig['forward']
type Corner = 'FL' | 'FR' | 'RL' | 'RR'

const CORNERS: readonly Corner[] = ['FL', 'FR', 'RL', 'RR']
const SWAP_NAME = 'wheel_swap'
const UP = new THREE.Vector3(0, 1, 0)

const yawOf = (forward: Forward) => ({ '+z': 0, '+x': Math.PI / 2, '-z': Math.PI, '-x': -Math.PI / 2 })[forward]

/** Turn about +y that points a nose along `from` along `to`, in (-π, π] */
export function yawBetween(from: Forward, to: Forward): number {
  const turn = yawOf(to) - yawOf(from)
  return Math.atan2(Math.sin(turn), Math.cos(turn)) || 0
}

export interface FittedWheels {
  corners: Corner[]
  // The fitted copies, one per corner, for material finishes
  roots: THREE.Object3D[]
  undo: () => void
}

function meshesIn(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = []
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) out.push(obj as THREE.Mesh)
  })
  return out
}

// Height of everything under a node, in the node's own frame (wheel nodes carry no rotation)
function localHeight(node: THREE.Object3D): number {
  node.updateWorldMatrix(true, true)
  const toLocal = node.matrixWorld.clone().invert()
  const box = new THREE.Box3()
  for (const mesh of meshesIn(node)) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(toLocal.clone().multiply(mesh.matrixWorld)))
  }
  return box.isEmpty() ? 0 : box.max.y - box.min.y
}

function wheelNode(car: THREE.Object3D, corner: Corner, which: string): THREE.Object3D {
  const node = car.getObjectByName(`wheel_${corner}`)
  if (!node) throw new Error(`${which} car has no wheel_${corner} node`)
  return node
}

// The donor is cached for the whole page, so a fit works on copies of its materials: a
// finish applied to fitted rims must never reach the donor and come back as its stock look
function ownMaterials(roots: THREE.Object3D[]) {
  const copies = new Map<THREE.Material, THREE.Material>()
  const copy = (m: THREE.Material) => {
    const existing = copies.get(m)
    if (existing) return existing
    const made = m.clone()
    copies.set(m, made)
    return made
  }
  for (const mesh of roots.flatMap(meshesIn)) {
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copy) : copy(mesh.material)
  }
  return [...copies.values()]
}

// Hidden by drawing nothing rather than visible=false: a wheel node can itself be the mesh,
// and hiding it would hide the fitted wheel inside it too
const hide = (mesh: THREE.Mesh) => mesh.geometry.setDrawRange(0, 0)
const show = (mesh: THREE.Mesh) => mesh.geometry.setDrawRange(0, Infinity)

/** Puts a copy of each donor wheel inside the target's wheel node, sized to the target's tyre */
export function fitWheels(target: THREE.Object3D, donor: THREE.Object3D, forward: { target: Forward; donor: Forward }): FittedWheels {
  const pairs = CORNERS.map((c) => ({ corner: c, own: wheelNode(target, c, 'target'), from: wheelNode(donor, c, 'donor') }))
  const yaw = yawBetween(forward.donor, forward.target)
  const hidden: THREE.Mesh[] = []
  const roots = pairs.map(({ own, from }) => {
    const ratio = localHeight(own) / (localHeight(from) || 1)
    const copy = from.clone(true)
    copy.name = SWAP_NAME
    copy.position.set(0, 0, 0)
    copy.quaternion.setFromAxisAngle(UP, yaw)
    copy.scale.setScalar(ratio)
    const stock = meshesIn(own)
    stock.forEach(hide)
    hidden.push(...stock)
    own.add(copy)
    return copy
  })
  const materials = ownMaterials(roots)
  return {
    corners: [...CORNERS],
    roots,
    undo: () => {
      roots.forEach((r) => r.removeFromParent())
      materials.forEach((m) => m.dispose())
      hidden.forEach(show)
    },
  }
}
