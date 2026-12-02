import type { StudioBuildConfig } from './studio-build'

// Saved builds. Only Builder 2.0 configs exist: the classic procedural builder was retired.

export interface VehicleBuildDTO {
  id: string
  name: string
  config: StudioBuildConfig
  thumbnail?: string | null
  isPublic: boolean
  isOwner?: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateBuildRequest {
  name: string
  config: StudioBuildConfig
  thumbnail?: string
}

export interface UpdateBuildRequest {
  name?: string
  config?: StudioBuildConfig
  thumbnail?: string
  isPublic?: boolean
}
