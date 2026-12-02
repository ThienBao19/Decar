import type * as THREE from 'three'

import { getModel, type ModelEntry } from '@/lib/model-registry'

import { prepareCar } from './car'

// Donor cars for the wheel library, loaded once per page and shared by every fit

export type LoadScene = (path: string) => Promise<THREE.Object3D>

const donors = new Map<string, Promise<THREE.Object3D>>()

/** The studio model whose wheels a build fits, or null when the car keeps its own */
export function wheelDonor(source: string | undefined, carId: string): ModelEntry | null {
  if (!source || source === carId) return null
  const entry = getModel(source)
  return entry?.studio ? entry : null
}

/** The donor scene with its studio materials applied; a failed load is retried next call */
export function loadWheelDonor(entry: ModelEntry, load: LoadScene): Promise<THREE.Object3D> {
  const cached = donors.get(entry.id)
  if (cached) return cached
  const studio = entry.studio
  if (!studio) return Promise.reject(new Error(`${entry.id} has no studio config`))
  const loading = load(entry.path).then((scene) => {
    prepareCar(scene, studio)
    return scene
  })
  loading.catch(() => donors.delete(entry.id))
  donors.set(entry.id, loading)
  return loading
}
