import * as THREE from 'three'

import type { StudioConfig } from '@/lib/model-registry'

export type ViewName = 'front34' | 'side' | 'rear34' | 'front' | 'interior'

export const VIEWS: { name: ViewName; label: string }[] = [
  { name: 'front34', label: 'Front 3/4' },
  { name: 'side', label: 'Side' },
  { name: 'rear34', label: 'Rear 3/4' },
  { name: 'front', label: 'Front' },
  { name: 'interior', label: 'Interior' },
]

// Views offered for a model: studio.noInterior drops the driver's-seat view
export function viewsFor(studio: Pick<StudioConfig, 'noInterior'> | null) {
  return studio?.noInterior ? VIEWS.filter((v) => v.name !== 'interior') : VIEWS
}

// Driver's eye in a left-hand-drive car, as fractions of the body: a little behind the
// middle, a fifth of the width left of centre, at four fifths of the roof height
const EYE = { back: 0.06, left: 0.2, height: 0.8 }
// The camera orbits a point this close in front of the eye, so dragging looks around
// from the seat instead of swinging the camera through the cabin
export const INTERIOR_LOOK_M = 0.05

const FORWARD: Record<StudioConfig['forward'], THREE.Vector3> = {
  '+x': new THREE.Vector3(1, 0, 0),
  '-x': new THREE.Vector3(-1, 0, 0),
  '+z': new THREE.Vector3(0, 0, 1),
  '-z': new THREE.Vector3(0, 0, -1),
}

export interface CameraPose {
  position: THREE.Vector3
  target: THREE.Vector3
}

// Poses scale with the car so every model is framed the same way
export function poseFor(
  view: ViewName,
  size: THREE.Vector3,
  forward: StudioConfig['forward'],
  eyeOverride: StudioConfig['eye'] = {},
): CameraPose {
  const f = FORWARD[forward]
  const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize()
  const length = Math.max(size.x, size.z)
  const d = length * 1.6
  const target = new THREE.Vector3(0, size.y * 0.42, 0)
  const at = (fw: number, side: number, height: number) =>
    new THREE.Vector3().addScaledVector(f, d * fw).addScaledVector(r, d * side).setY(height)
  if (view === 'interior') {
    const width = Math.abs(f.x) > 0 ? size.z : size.x
    const e = { ...EYE, ...eyeOverride }
    // Left is up x forward, the opposite of r
    const eye = new THREE.Vector3().addScaledVector(f, -length * e.back).addScaledVector(r, -width * e.left).setY(size.y * e.height)
    // Slightly down, toward the dashboard and the road ahead
    const look = f.clone().setY(-0.15).normalize().multiplyScalar(INTERIOR_LOOK_M)
    return { position: eye, target: eye.clone().add(look) }
  }
  const positions: Record<Exclude<ViewName, 'interior'>, THREE.Vector3> = {
    front34: at(0.78, -0.68, size.y * 1.05),
    side: at(0, -1.05, size.y * 0.85),
    rear34: at(-0.78, -0.68, size.y * 1.2),
    front: at(1.05, 0, size.y * 0.8),
  }
  return { position: positions[view], target }
}

// Eases the camera toward a pose; returns true once it has arrived
export function stepToward(camera: THREE.Camera, controlsTarget: THREE.Vector3, pose: CameraPose, dt: number): boolean {
  const k = 1 - Math.exp(-dt * 5)
  camera.position.lerp(pose.position, k)
  controlsTarget.lerp(pose.target, k)
  return camera.position.distanceTo(pose.position) < 0.01
}