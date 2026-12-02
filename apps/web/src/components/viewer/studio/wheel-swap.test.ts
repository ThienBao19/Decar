import { describe, it, expect } from 'vitest'
import * as THREE from 'three'

import { fitWheels, yawBetween } from './wheel-swap'

const CORNERS = ['FL', 'FR', 'RL', 'RR'] as const

// A car whose wheel_* nodes hold a tyre of the given diameter, placed at the corners for a nose along `forward`
function car(diameter: number, forward: '+z' | '-z', asMesh = false) {
  const root = new THREE.Group()
  const f = forward === '+z' ? 1 : -1
  for (const c of CORNERS) {
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(diameter / 2, diameter / 2, diameter / 3), new THREE.MeshStandardMaterial({ name: 'tyre' }))
    tyre.rotation.z = Math.PI / 2
    const node = asMesh ? tyre : new THREE.Group().add(tyre)
    node.name = `wheel_${c}`
    // left is up x forward: +x for a +z nose
    node.position.set((c[1] === 'L' ? 1 : -1) * f * 0.8, diameter / 2, (c[0] === 'F' ? 1 : -1) * f * 1.3)
    root.add(node)
  }
  return root
}

const heightOf = (obj: THREE.Object3D) => new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()).y

describe('yawBetween', () => {
  it('returns the turn about +y that points one nose direction along another', () => {
    expect(yawBetween('+z', '+z')).toBe(0)
    expect(Math.abs(yawBetween('-z', '+z'))).toBeCloseTo(Math.PI)
    expect(yawBetween('+x', '+z')).toBeCloseTo(-Math.PI / 2)
    const turned = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yawBetween('+x', '+z'))
    expect(turned.z).toBeCloseTo(1)
  })
})

describe('fitWheels', () => {
  it('scales the donor wheels to the target wheel size and hides the target wheels', () => {
    const target = car(0.6, '+z')
    const donor = car(1.8, '+z')
    fitWheels(target, donor, { target: '+z', donor: '+z' })
    const node = target.getObjectByName('wheel_FL')!
    const swap = node.getObjectByName('wheel_swap')!
    expect(heightOf(swap)).toBeCloseTo(0.6, 5)
    const own = node.children.filter((c) => c !== swap)
    expect(own.every((m) => (m as THREE.Mesh).geometry.drawRange.count === 0)).toBe(true)
  })

  it('takes each corner from the same corner of the donor, turned to the target nose', () => {
    const target = car(0.6, '+z')
    const donor = car(0.6, '-z')
    const fitted = fitWheels(target, donor, { target: '+z', donor: '-z' })
    expect(fitted.corners).toEqual(['FL', 'FR', 'RL', 'RR'])
    const swap = target.getObjectByName('wheel_FL')!.getObjectByName('wheel_swap')!
    // The donor's nose (-z) now points along the target's (+z)
    expect(new THREE.Vector3(0, 0, -1).applyQuaternion(swap.quaternion).z).toBeCloseTo(1)
    expect(swap.position.length()).toBe(0)
  })

  it('works when the wheel node is itself the mesh, and undo restores the stock wheels', () => {
    const target = car(0.6, '+z', true)
    const donor = car(0.7, '+z')
    const fitted = fitWheels(target, donor, { target: '+z', donor: '+z' })
    const node = target.getObjectByName('wheel_RR') as THREE.Mesh
    expect(node.visible).toBe(true)
    expect(node.geometry.drawRange.count).toBe(0)
    fitted.undo()
    expect(node.getObjectByName('wheel_swap')).toBeUndefined()
    expect(node.geometry.drawRange.count).toBe(Infinity)
  })

  it('returns the fitted wheel roots so their materials can take a finish', () => {
    const fitted = fitWheels(car(0.6, '+z'), car(0.6, '+z'), { target: '+z', donor: '+z' })
    expect(fitted.roots).toHaveLength(4)
    expect(fitted.roots.every((r) => r.name === 'wheel_swap')).toBe(true)
  })

  it('gives each fit its own materials, so a finish never reaches the donor car', () => {
    const donor = car(0.6, '+z')
    const donorMaterial = (donor.getObjectByName('wheel_FL')!.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial
    const fitted = fitWheels(car(0.6, '+z'), donor, { target: '+z', donor: '+z' })
    const fittedMaterial = (fitted.roots[0]!.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial
    expect(fittedMaterial).not.toBe(donorMaterial)
    expect(fittedMaterial.name).toBe('tyre')
    fittedMaterial.color.set('#8a6a3a')
    expect(donorMaterial.color.getHexString()).toBe('ffffff')
  })

  it('throws when the donor lacks a corner', () => {
    const donor = car(0.6, '+z')
    donor.remove(donor.getObjectByName('wheel_RL')!)
    expect(() => fitWheels(car(0.6, '+z'), donor, { target: '+z', donor: '+z' })).toThrow(/wheel_RL/)
  })
})
