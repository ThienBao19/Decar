import { create } from 'zustand'
import { defaultStudioBuild, isStudioBuild, type StudioBuildConfig } from '@decar/shared'

import { builderApi } from '@/lib/builder-api'

// Builder 2.0 state: one build on a realistic studio model. The classic builder keeps its
// own store (builder-store.ts) for procedural bodies.

interface StudioBuildState {
  config: StudioBuildConfig
  savedId: string | null
  isDirty: boolean
  isSaving: boolean
  saveError: string | null
  // Shallow-merges into the config; nested objects (paint, wheels) are replaced whole
  update: (patch: Partial<StudioBuildConfig>) => void
  // Merges into paint from the latest state, so quick successive picks don't overwrite each other
  updatePaint: (patch: Partial<StudioBuildConfig['paint']>) => void
  reset: (modelId: string, paintColor: string) => void
  // Another studio car: takes that car's stock paint colour, keeps every other choice
  // (wheels fitted from that same car become its own)
  changeBody: (modelId: string, paintColor: string) => void
  save: () => Promise<string>
  load: (id: string) => Promise<void>
}

export const DEFAULT_MODEL_ID = 'bmw-m4-g82'
export const DEFAULT_PAINT = '#f1f1ef'

export const useStudioBuildStore = create<StudioBuildState>((set, get) => ({
  config: defaultStudioBuild(DEFAULT_MODEL_ID, DEFAULT_PAINT),
  savedId: null,
  isDirty: false,
  isSaving: false,
  saveError: null,

  update: (patch) => set((s) => ({ config: { ...s.config, ...patch }, isDirty: true })),

  updatePaint: (patch) => set((s) => ({ config: { ...s.config, paint: { ...s.config.paint, ...patch } }, isDirty: true })),

  reset: (modelId, paintColor) =>
    set((s) => ({ config: { ...defaultStudioBuild(modelId, paintColor), name: s.config.name }, isDirty: true })),

  changeBody: (modelId, paintColor) =>
    set((s) => {
      // Wheels fitted from the new car are simply its own wheels
      const { source, ...ownWheels } = s.config.wheels
      const wheels = source === modelId ? ownWheels : s.config.wheels
      return { config: { ...s.config, modelId, wheels, paint: { ...s.config.paint, color: paintColor } }, isDirty: true }
    }),

  save: async () => {
    set({ isSaving: true, saveError: null })
    try {
      const { config, savedId } = get()
      const request = { name: config.name, config }
      const dto = savedId ? await builderApi.update(savedId, request) : await builderApi.create(request)
      set({ savedId: dto.id, isDirty: false, isSaving: false })
      return dto.id
    } catch (err) {
      set({ saveError: err instanceof Error ? err.message : 'Save failed', isSaving: false })
      throw err
    }
  },

  load: async (id) => {
    const dto = await builderApi.get(id)
    // A classic build belongs to the procedural builder at /builder/classic
    if (!isStudioBuild(dto.config)) throw new Error('CLASSIC_BUILD')
    // Someone else's shared build: saving makes the viewer's own copy
    set({ config: dto.config, savedId: dto.isOwner ? dto.id : null, isDirty: false })
  },
}))