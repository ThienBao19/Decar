import { describe, it, expect } from 'vitest'
import * as THREE from 'three'

import { INTERIOR_LOOK_M, VIEWS, poseFor, viewsFor } from './views'

// M4-sized body: 1.89 m wide, 1.39 m tall, 4.79 m long, nose toward +z (left is +x)
const SIZE = new THREE.Vector3(1.89, 1.39, 4.79)

describe('poseFor interior', () => {
  it('returns an eye inside the body, on the left half, below the roof', () => {
    const { position } = poseFor('interior', SIZE, '+z')
    expect(position.x).toBeGreaterThan(0)
    expect(position.x).toBeLessThan(SIZE.x / 2)
    expect(Math.abs(position.z)).toBeLessThan(SIZE.z / 2)
    expect(position.y).toBeGreaterThan(SIZE.y / 2)
    expect(position.y).toBeLessThan(SIZE.y)
  })

  it('returns a target just ahead of the eye and slightly down', () => {
    const { position, target } = poseFor('interior', SIZE, '+z')
    const look = target.clone().sub(position)
    expect(look.length()).toBeCloseTo(INTERIOR_LOOK_M)
    expect(look.z).toBeGreaterThan(0)
    expect(look.y).toBeLessThan(0)
  })

  it('returns the left seat for any nose direction', () => {
    // Nose toward +x: the car's left is -z
    const turned = new THREE.Vector3(SIZE.z, SIZE.y, SIZE.x)
    const { position, target } = poseFor('interior', turned, '+x')
    expect(position.z).toBeLessThan(0)
    expect(target.x).toBeGreaterThan(position.x)
  })

  it('uses a per-model eye override and keeps defaults for omitted keys', () => {
    const base = poseFor('interior', SIZE, '+z').position
    const moved = poseFor('interior', SIZE, '+z', { back: -0.02, height: 0.7 }).position
    expect(moved.z).toBeCloseTo(SIZE.z * 0.02)
    expect(moved.y).toBeCloseTo(SIZE.y * 0.7)
    expect(moved.x).toBeCloseTo(base.x)
  })
})
describe('viewsFor', () => {
  it('returns every view, interior included, by default', () => {
    expect(viewsFor(null).map((v) => v.name)).toContain('interior')
    expect(viewsFor({}).length).toBe(VIEWS.length)
  })

  it('drops only the interior view when studio.noInterior is set', () => {
    const names = viewsFor({ noInterior: true }).map((v) => v.name)
    expect(names).not.toContain('interior')
    expect(names.length).toBe(VIEWS.length - 1)
  })
})
