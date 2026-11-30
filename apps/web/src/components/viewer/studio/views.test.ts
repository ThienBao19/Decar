import { describe, it, expect } from 'vitest'
import * as THREE from 'three'

import { INTERIOR_LOOK_M, poseFor } from './views'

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
})