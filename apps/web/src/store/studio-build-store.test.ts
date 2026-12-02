import { describe, it, expect, vi, beforeEach } from 'vitest'

const get = vi.fn()
vi.mock('@/lib/builder-api', () => ({ builderApi: { get, create: vi.fn(), update: vi.fn() } }))

const { useStudioBuildStore, DEFAULT_MODEL_ID, DEFAULT_PAINT } = await import('./studio-build-store')
const { defaultStudioBuild } = await import('@decar/shared')

describe('useStudioBuildStore', () => {
  beforeEach(() => {
    useStudioBuildStore.setState({ config: defaultStudioBuild(DEFAULT_MODEL_ID, DEFAULT_PAINT), savedId: null, isDirty: false })
    vi.clearAllMocks()
  })

  it('keeps both paint picks made in quick succession', () => {
    const { updatePaint } = useStudioBuildStore.getState()
    updatePaint({ color: '#1e4f9e' })
    updatePaint({ finish: 'pearl' })
    expect(useStudioBuildStore.getState().config.paint).toEqual({ color: '#1e4f9e', finish: 'pearl', livery: true })
    expect(useStudioBuildStore.getState().isDirty).toBe(true)
  })

  it('resets to the stock build but keeps the name', () => {
    const { update, reset } = useStudioBuildStore.getState()
    update({ name: 'Track toy', rideHeightMm: -40 })
    reset(DEFAULT_MODEL_ID, '#f1f1ef')
    const { config } = useStudioBuildStore.getState()
    expect(config.name).toBe('Track toy')
    expect(config.rideHeightMm).toBe(0)
  })

  it('changes the body and its stock paint but keeps the rest of the build', () => {
    const { update, updatePaint, changeBody } = useStudioBuildStore.getState()
    update({ name: 'Weekend', rideHeightMm: -30, glassTint: 40, calipers: '#c8102e' })
    updatePaint({ finish: 'matte' })
    useStudioBuildStore.setState({ isDirty: false })
    changeBody('bmw-m3-e30', '#efeee8')
    const { config, isDirty } = useStudioBuildStore.getState()
    expect(config).toMatchObject({
      modelId: 'bmw-m3-e30', name: 'Weekend', rideHeightMm: -30, glassTint: 40, calipers: '#c8102e',
      paint: { color: '#efeee8', finish: 'matte', livery: true },
    })
    expect(isDirty).toBe(true)
  })

  it('keeps fitted wheels from another car, but drops them on the car they came from', () => {
    const { update, changeBody } = useStudioBuildStore.getState()
    update({ wheels: { finish: 'bronze', source: 'bmw-m3-e30' } })
    changeBody('nissan-skyline-c110', '#b3b5b7')
    expect(useStudioBuildStore.getState().config.wheels).toEqual({ finish: 'bronze', source: 'bmw-m3-e30' })
    changeBody('bmw-m3-e30', '#efeee8')
    expect(useStudioBuildStore.getState().config.wheels).toEqual({ finish: 'bronze' })
  })

  it('throws CLASSIC_BUILD for a classic build and keeps the current one', async () => {
    get.mockResolvedValue({ id: 'b_1', isOwner: true, config: { name: 'old', baseBodyCategory: 'sedan', parts: {}, paint: {} } })
    await expect(useStudioBuildStore.getState().load('b_1')).rejects.toThrow('CLASSIC_BUILD')
    expect(useStudioBuildStore.getState().config.modelId).toBe(DEFAULT_MODEL_ID)
  })

  it('opens someone else shared build as a copy to save under the viewer', async () => {
    get.mockResolvedValue({ id: 'b_2', isOwner: false, config: { ...defaultStudioBuild(DEFAULT_MODEL_ID, '#8a0d17'), name: 'Shared' } })
    await useStudioBuildStore.getState().load('b_2')
    expect(useStudioBuildStore.getState().savedId).toBeNull()
    expect(useStudioBuildStore.getState().config.name).toBe('Shared')
  })
})