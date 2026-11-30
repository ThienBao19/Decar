export type {
  SubscriptionTier,
  FuelType,
  MediaType,
  ColorDTO,
  EngineDTO,
  ExteriorDTO,
  InteriorDTO,
  MediaDTO,
  VehicleListItemDTO,
  VehicleDetailDTO,
  VehicleSearchParams,
  PaginatedResult,
} from './types/vehicle.types'

export type {
  SubscriptionStatus,
  SubscriptionDTO,
  UserDTO,
} from './types/subscription.types'

export type {
  ApiError,
  ApiSuccess,
  ApiResponse,
  SignedMediaResponse,
  CheckoutSessionResponse,
  AuthTokenResponse,
} from './types/api.types'

export type {
  PartCategory,
  PartTier,
  WheelFinish,
  PaintFinish,
  WrapType,
  WindowTint,
  PartDef,
  WheelPartDef,
  PaintConfig,
  BuildConfig,
  VehicleBuildDTO,
  SlotPosition,
  SlotMap,
  CreateBuildRequest,
  UpdateBuildRequest,
} from './types/builder'

export type { VehicleCategory, VehicleCategoryMeta } from './types/vehicle-base.types'
export { VEHICLE_CATEGORIES } from './types/vehicle-base.types'

export type { StudioBuildConfig, StudioPaintFinish, StudioWheelFinish, StudioLightTint } from './types/studio-build'
export {
  STUDIO_BUILD_VERSION, PAINT_FINISHES, WHEEL_FINISHES, LIGHT_TINTS, GLASS_TINT_RANGE, RIDE_HEIGHT_RANGE, TRACK_RANGE,
  HEX_COLOR_PATTERN, BUILD_NAME_MAX, isStudioBuild, defaultStudioBuild,
} from './types/studio-build'
