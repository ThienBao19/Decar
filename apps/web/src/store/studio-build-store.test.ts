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