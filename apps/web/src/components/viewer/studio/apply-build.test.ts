import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { defaultStudioBuild, type StudioBuildConfig } from '@decar/shared'

import type { StudioConfig } from '@/lib/model-registry'

import { applyBuild, collectBuildHandles, HEAD_LIGHT_COLORS, withWheelRims } from './apply-build'

const STUDIO: StudioConfig = {
  lengthM: 4.8, forward: '+z', paint: { materials: ['body'], presets: [] }, builder: { rims: ['rim'], livery: ['livery'] },
}
const TEXTURE = new THREE.Texture()

function mat(name: string, physical = true) {
  const m = physical ? new THREE.MeshPhysicalMaterial({ map: TEXTURE }) : new THREE.MeshStandardMaterial({ map: TEXTURE })
  m.name = name
  return m
}

// A model scaled to half size (2 units per metre), nose +z, left +x
function model() {
  const root = new THREE.Group()
  root.scale.setScalar(0.5)
  const body = new THREE.Mesh(new THREE.BoxGeometry(), [mat('Meshesbody1'), mat('Mesheslivery1')])
  body.name = 'Body'
  body.position.set(0, 1, 0)
  const wheel = new THREE.Mesh(new THREE.BoxGeometry(), mat('rim1', false))
  wheel.name = 'wheel_FL'
  wheel.position.set(2, 0.7, 3)
  const brake = new THREE.Mesh(new THREE.BoxGeometry(), mat('Caliper1'))
  brake.name = 'brake_FR'
  brake.position.set(-2, 0.7, 3)
  const glass = new THREE.Mesh(new THREE.BoxGeometry(), mat('windows1'))
  glass.name = 'glass'
  root.add(body, wheel, brake, glass)
  return root
}

const setup = () => {
  const root = model()
  return { root, handles: collectBuildHandles(root, STUDIO, new THREE.Vector3(1, 0, 0)) }
}
const stock = defaultStudioBuild('bmw-m4-g82', '#f1f1ef')
const build = (patch: Partial<StudioBuildConfig>): StudioBuildConfig => ({ ...stock, ...patch })

describe('collectBuildHandles', () => {
  it('finds paint, livery, rims (upgraded to physical), calipers and glass', () => {
    const { root, handles } = setup()
    expect(handles.paint.map((m) => m.name)).toEqual(['Meshesbody1'])
    expect(handles.livery.map((m) => m.name)).toEqual(['Mesheslivery1'])
    expect(handles.rims[0]).toBeInstanceOf(THREE.MeshPhysicalMaterial)
    expect((root.getObjectByName('wheel_FL') as THREE.Mesh).material).toBe(handles.rims[0])
    expect(handles.calipers.map((m) => m.name)).toEqual(['Caliper1'])
    expect(handles.glass.map((m) => m.name)).toEqual(['windows1'])
    expect(handles.unitsPerMetre).toBe(2)
  })
})

describe('applyBuild', () => {
  it('returns paint colour and finish on the body', () => {
    const { handles } = setup()
    applyBuild(handles, build({ paint: { color: '#8a0d17', finish: 'matte', livery: true } }))
    expect(`#${handles.paint[0]!.color.getHexString()}`).toBe('#8a0d17')
    expect(handles.paint[0]!.roughness).toBeCloseTo(0.85)
    expect(handles.livery[0]!.map).toBe(TEXTURE)
  })

  it('returns the livery painted over when switched off, and back when on', () => {
    const { handles } = setup()
    applyBuild(handles, build({ paint: { color: '#1e4f9e', finish: 'gloss', livery: false } }))
    expect(handles.livery[0]!.map).toBeNull()
    expect(`#${handles.livery[0]!.color.getHexString()}`).toBe('#1e4f9e')
    applyBuild(handles, stock)
    expect(handles.livery[0]!.map).toBe(TEXTURE)
  })

  it('returns refinished rims, and the original texture again for oem', () => {
    const { handles } = setup()
    applyBuild(handles, build({ wheels: { finish: 'bronze' } }))
    expect(handles.rims[0]!.map).toBeNull()
    expect(handles.rims[0]!.metalness).toBe(1)
    applyBuild(handles, stock)
    expect(handles.rims[0]!.map).toBe(TEXTURE)
  })

  it('returns caliper colour, glass opacity from the tint, and the head light colour', () => {
    const { handles } = setup()
    const next = applyBuild(handles, build({ calipers: '#f0c000', glassTint: 60, lights: 'yellow' }))
    expect(`#${handles.calipers[0]!.color.getHexString()}`).toBe('#f0c000')
    expect(handles.glass[0]!.opacity).toBeCloseTo(0.6)
    expect(next.headColor).toBe(HEAD_LIGHT_COLORS.yellow)
    applyBuild(handles, build({ glassTint: 0 }))
    expect(handles.glass[0]!.opacity).toBeCloseTo(0.08)
  })

  it('returns the body lowered and the wheels pushed out, in metres at real size', () => {
    const { root, handles } = setup()
    applyBuild(handles, build({ rideHeightMm: -40, trackMm: 20 }))
    // 2 units per metre: -40 mm is -0.08 units, 20 mm is 0.04 units
    expect(root.getObjectByName('Body')!.position.y).toBeCloseTo(1 - 0.08)
    expect(root.getObjectByName('glass')!.position.y).toBeCloseTo(-0.08)
    expect(root.getObjectByName('wheel_FL')!.position.toArray()).toEqual([2.04, 0.7, 3])
    expect(root.getObjectByName('brake_FR')!.position.x).toBeCloseTo(-2.04)
    applyBuild(handles, stock)
    expect(root.getObjectByName('wheel_FL')!.position.x).toBe(2)
    expect(root.getObjectByName('Body')!.position.y).toBe(1)
  })
})

describe('withWheelRims', () => {
  const donorWheel = () => {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(), mat('BBS_rim', false))
    rim.name = 'wheel_swap'
    return rim
  }

  it('returns handles whose finish goes to the fitted rims, and back to the stock rims for null', () => {
    const { handles } = setup()
    const fitted = withWheelRims(handles, [donorWheel()], ['bbs'])
    expect(fitted.rims.map((m) => m.name)).toEqual(['BBS_rim'])
    applyBuild(fitted, build({ wheels: { finish: 'bronze', source: 'other-car' } }))
    expect(fitted.rims[0]!.color.getHexString()).toBe('8a6a3a')
    expect(withWheelRims(fitted, null).rims.map((m) => m.name)).toEqual(['rim1'])
  })

  it('returns fitted rims restored to their loaded look on every apply', () => {
    const { handles } = setup()
    const fitted = withWheelRims(handles, [donorWheel()], ['bbs'])
    const rim = fitted.rims[0]!
    const original = rim.color.getHexString()
    applyBuild(fitted, build({ wheels: { finish: 'chrome' } }))
    applyBuild(fitted, stock)
    expect(rim.color.getHexString()).toBe(original)
    expect(rim.map).toBe(TEXTURE)
  })
})
