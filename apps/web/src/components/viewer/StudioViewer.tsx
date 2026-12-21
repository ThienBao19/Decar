'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import type { StudioBuildConfig } from '@decar/shared'
import { STUDIO_ENVIRONMENT, type ModelEntry, type StudioConfig } from '@/lib/model-registry'

import { axleFor } from './drive-map/wheel-rig'
import { applyBuild, collectBuildHandles, withWheelRims, type BuildHandles } from './studio/apply-build'
import { loadWheelDonor, wheelDonor } from './studio/donor-wheels'
import { fitWheels, type FittedWheels } from './studio/wheel-swap'

import { fitCar, prepareCar, setLights, setPaint, type CarHandles } from './studio/car'
import {
  buildStage, createComposer, createRenderer, degradeQuality, detectQuality, disposeScene, loadEnvironment,
} from './studio/stage'
import { StudioControls } from './studio/StudioControls'
import { INTERIOR_LOOK_M, poseFor, stepToward, viewsFor, type CameraPose, type ViewName } from './studio/views'

declare global {
  interface Window {
    __studioReady?: boolean
    // Snapshot mode: jump to another camera preset without reloading the car
    __studioShowView?: (view: ViewName) => void
    // Snapshot mode: the current frame as a PNG data URL, straight from the canvas
    __studioCapture?: () => string
  }
}

const DRACO_CDN = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/'
// Frames rendered before snapshot mode reports ready. A software GPU (CI) only queues them and
// pays when pixels are read, so every frame here is paid again by the capture: keep it at one
const SNAPSHOT_SETTLE_FRAMES = 1
// Frames averaged before deciding whether to lower quality
const PERF_SAMPLE_FRAMES = 10
// The first seconds pay for shader compilation and texture uploads, and stepping down is permanent
const PERF_WARMUP_SECONDS = 2.5
// Frames land on display refreshes, so 17-33 ms of work shows as 33 ms; only slower than that counts
const MAX_FRAME_SECONDS = 1 / 24
// One frame drawing while the next is queued keeps the GPU fed; more would pile up and freeze the page
const MAX_FRAMES_IN_FLIGHT = 2

interface Rig {
  renderer: THREE.WebGLRenderer
  // Builder 2.0 only
  build: BuildHandles | null
  car: THREE.Object3D
  // Wheel library: the fitted wheels and the model they came from (null: the car's own)
  wheels: { source: string | null; fitted: FittedWheels | null }
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  handles: CarHandles
  studio: StudioConfig
  goal: CameraPose | null
  view: ViewName
}

interface Props {
  model: ModelEntry
  title: string
  // Fixed camera, no UI or auto-rotate; sets window.__studioReady for screenshots
  isSnapshot?: boolean
  initialView?: ViewName
  // Builder 2.0: applied live; the studio's own paint presets and AR are hidden
  build?: StudioBuildConfig
  // Paint applied when the car loads, e.g. a stand-in body in the real car's factory colour
  initialPaint?: string | null
}

async function loadCar(path: string): Promise<THREE.Group> {
  const draco = new DRACOLoader()
  draco.setDecoderPath(DRACO_CDN)
  const loader = new GLTFLoader()
  loader.setDRACOLoader(draco)
  try {
    return (await loader.loadAsync(path)).scene
  } finally {
    draco.dispose()
  }
}

// A long lens flatters the body from outside; inside, a person's view is much wider
const FOV = { exterior: 30, interior: 60 }
const fovFor = (view: ViewName) => (view === 'interior' ? FOV.interior : FOV.exterior)

const EXTERIOR_LIMITS = { minDistance: 3.5, maxDistance: 13, minPolarAngle: 0.2, maxPolarAngle: Math.PI / 2 - 0.05, enableZoom: true }
// Look around from the seat: fixed distance to a point just ahead, most of the sphere
const INTERIOR_LIMITS = {
  minDistance: INTERIOR_LOOK_M, maxDistance: INTERIOR_LOOK_M, minPolarAngle: 0.35, maxPolarAngle: Math.PI - 0.35, enableZoom: false,
}
// While the camera eases between views nothing may clamp it, or it would jump
const MOVING_LIMITS = { minDistance: 0, maxDistance: Infinity, minPolarAngle: 0, maxPolarAngle: Math.PI, enableZoom: false }

function applyLimits(controls: OrbitControls, view: ViewName, isMoving: boolean) {
  Object.assign(controls, isMoving ? MOVING_LIMITS : view === 'interior' ? INTERIOR_LIMITS : EXTERIOR_LIMITS)
}

function createControls(camera: THREE.PerspectiveCamera, dom: HTMLElement, isSnapshot: boolean): OrbitControls {
  const controls = new OrbitControls(camera, dom)
  Object.assign(controls, {
    enableDamping: true, dampingFactor: 0.06, enablePan: false, autoRotate: !isSnapshot, autoRotateSpeed: 0.5, ...EXTERIOR_LIMITS,
  })
  return controls
}

export function StudioViewer({ model, title, isSnapshot = false, initialView: requestedView = 'front34', build, initialPaint = null }: Props) {
  const isBuilder = build !== undefined
  const views = viewsFor(model.studio)
  // A ?view=interior link to a model without an interior view opens on the default view
  const initialView = views.some((v) => v.name === requestedView) ? requestedView : 'front34'
  const mountRef = useRef<HTMLDivElement>(null)
  const rigRef = useRef<Rig | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [view, setView] = useState<ViewName>(initialView)
  const [paint, setPaintState] = useState<string | null>(initialPaint)
  const [isLightsOn, setLightsOn] = useState(false)
  // Bumped when fitted wheels change, so the build is applied to them
  const [wheelsVersion, setWheelsVersion] = useState(0)
  const studio = model.studio

  useEffect(() => {
    const el = mountRef.current
    if (!el || !studio) return
    // A new car (the builder's body picker) loads from scratch; going back through 'loading'
    // makes the build effect run again once it is 'ready'
    setStatus('loading')
    let isDisposed = false
    let isVisible = true
    let frame = 0
    const quality = detectQuality()
    const renderer = createRenderer(el, quality)
    const scene = new THREE.Scene()
    const parts = buildStage(scene, el, quality)
    // Near plane close enough for the steering wheel in the interior view
    const camera = new THREE.PerspectiveCamera(fovFor(initialView), el.clientWidth / el.clientHeight, 0.03, 100)
    const controls = createControls(camera, renderer.domElement, isSnapshot)
    controls.addEventListener('start', () => { controls.autoRotate = false })
    const { composer, ao } = createComposer(renderer, scene, camera, el, quality)
    window.__studioReady = false

    const setup = async () => {
      const [env, car] = await Promise.all([loadEnvironment(renderer, STUDIO_ENVIRONMENT?.path ?? null), loadCar(model.path)])
      if (isDisposed) return
      scene.environment = env
      scene.environmentIntensity = 0.85
      const handles = prepareCar(car, studio)
      if (initialPaint) setPaint(handles, initialPaint)
      const size = fitCar(car, studio.lengthM)
      parts.contact.scale.set(size.x * 1.2, size.z * 1.2, 1)
      scene.add(car)
      // The car and key light never move, so one shadow map serves every frame
      renderer.shadowMap.autoUpdate = false
      renderer.shadowMap.needsUpdate = true
      // Compile off the render path so the car's first frames don't hitch
      await renderer.compileAsync(scene, camera)
      if (isDisposed) return
      const pose = poseFor(initialView, size, studio.forward, studio.eye)
      camera.position.copy(pose.position)
      controls.target.copy(pose.target)
      applyLimits(controls, initialView, false)
      if (initialView === 'interior') controls.autoRotate = false
      const buildHandles = isBuilder ? collectBuildHandles(car, studio, axleFor(studio.forward)) : null
      rigRef.current = {
        renderer, build: buildHandles, car, wheels: { source: null, fitted: null },
        camera, controls, handles: { ...handles, size }, studio, goal: null, view: initialView,
      }
      setStatus('ready')
    }
    setup().catch(() => !isDisposed && setStatus('error'))

    const timer = new THREE.Timer()
    let settled = 0
    let warmup = PERF_WARMUP_SECONDS
    let sampled = 0
    let sampledTime = 0
    let skipped = 0
    let fences: WebGLSync[] = []
    const gl = renderer.getContext() as WebGL2RenderingContext
    const isGpuBusy = () => {
      fences = fences.filter((fence) => {
        const isPending = gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED
        if (!isPending) gl.deleteSync(fence)
        return isPending
      })
      return fences.length >= MAX_FRAMES_IN_FLIGHT
    }
    // Snapshots keep fixed quality so review images are comparable across machines
    const adaptQuality = (dt: number) => {
      // A long frame without GPU waits is a throttled tab or a main-thread stall, not a slow GPU
      const isThrottled = document.hidden || (dt > 0.2 && skipped === 0)
      skipped = 0
      if (isSnapshot || isThrottled) return
      warmup -= dt
      if (warmup > 0) return
      sampled++
      sampledTime += dt
      if (sampled < PERF_SAMPLE_FRAMES) return
      const isSlow = sampledTime / sampled > MAX_FRAME_SECONDS
      sampled = 0
      sampledTime = 0
      if (isSlow) degradeQuality(parts, ao, renderer, composer)
    }
    const tick = (time?: number) => {
      frame = requestAnimationFrame(tick)
      if (!isVisible) return
      if (isGpuBusy()) {
        skipped++
        return
      }
      timer.update(time)
      const dt = timer.getDelta()
      const rig = rigRef.current
      const fovGoal = rig ? fovFor(rig.view) : camera.fov
      if (Math.abs(camera.fov - fovGoal) > 0.05) {
        camera.fov += (fovGoal - camera.fov) * (1 - Math.exp(-dt * 5))
        camera.updateProjectionMatrix()
      }
      if (rig?.goal && stepToward(camera, controls.target, rig.goal, dt)) {
        rig.goal = null
        applyLimits(controls, rig.view, false)
      }
      controls.update()
      composer.render()
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      if (fence) fences = [...fences, fence]
      gl.flush()
      if (!rig) return
      adaptQuality(dt)
      if (isSnapshot && ++settled === SNAPSHOT_SETTLE_FRAMES) {
        // Stop rendering so the page goes idle and screenshots don't wait on slow frames
        cancelAnimationFrame(frame)
        window.__studioReady = true
      }
    }
    tick()

    // One page load serves every view: the snapshot script switches views here instead of
    // reloading, which would download the car and compile its shaders again for each image
    if (isSnapshot) {
      // The car is loaded and compiled by now, so the camera just jumps; __studioCapture renders
      window.__studioShowView = (next) => {
        const rig = rigRef.current
        if (!rig) return
        const pose = poseFor(next, rig.handles.size, rig.studio.forward, rig.studio.eye)
        camera.position.copy(pose.position)
        controls.target.copy(pose.target)
        camera.fov = fovFor(next)
        camera.updateProjectionMatrix()
        applyLimits(controls, next, false)
        controls.update()
        rig.view = next
        rig.goal = null
      }
      // Reading the canvas in the same task as a render needs no preserveDrawingBuffer, and is
      // several seconds faster than a page screenshot under a software GPU
      window.__studioCapture = () => {
        composer.render()
        return renderer.domElement.toDataURL('image/png')
      }
    }

    const io = new IntersectionObserver(([entry]) => { isVisible = entry?.isIntersecting ?? true })
    io.observe(el)
    const ro = new ResizeObserver(() => {
      camera.aspect = el.clientWidth / el.clientHeight
      camera.updateProjectionMatrix()
      renderer.setSize(el.clientWidth, el.clientHeight)
      composer.setSize(el.clientWidth, el.clientHeight)
    })
    ro.observe(el)

    return () => {
      isDisposed = true
      rigRef.current = null
      delete window.__studioShowView
      delete window.__studioCapture
      cancelAnimationFrame(frame)
      io.disconnect()
      ro.disconnect()
      controls.dispose()
      composer.dispose()
      scene.environment?.dispose()
      disposeScene(scene)
      renderer.dispose()
      el.removeChild(renderer.domElement)
    }
    // isBuilder only decides whether handles are collected; changing it remounts the viewer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.path, studio, isSnapshot, initialView, initialPaint])

  // Wheel library: fit another model's wheels, or put the car's own back
  const donor = wheelDonor(build?.wheels.source, model.id)
  const donorId = donor?.id ?? null
  useEffect(() => {
    const rig = rigRef.current
    if (!rig?.build || status !== 'ready' || rig.wheels.source === donorId) return
    let isStale = false
    const loading = donor ? loadWheelDonor(donor, loadCar) : Promise.resolve(null)
    loading
      .then((scene) => {
        if (isStale || !rig.build || !studio) return
        rig.wheels.fitted?.undo()
        const fitted = scene && donor?.studio ? fitWheels(rig.car, scene, { target: studio.forward, donor: donor.studio.forward }) : null
        rig.build = withWheelRims(rig.build, fitted?.roots ?? null, donor?.studio?.builder?.rims)
        rig.wheels = { source: donorId, fitted }
        setWheelsVersion((v) => v + 1)
      })
      // A donor that fails to load leaves the car on its own wheels
      .catch(() => undefined)
    return () => { isStale = true }
  }, [donor, donorId, status, studio])

  // Re-apply the whole build on every change; applyBuild starts from the loaded state
  useEffect(() => {
    const rig = rigRef.current
    if (!rig?.build || !build || status !== 'ready') return
    rig.build = applyBuild(rig.build, build)
    if (isLightsOn) setLights(rig.handles, true, rig.build.headColor)
    // The body may have moved, so the one-off shadow map is stale
    rig.renderer.shadowMap.needsUpdate = true
  }, [build, status, isLightsOn, wheelsVersion])

  const handleView = useCallback((next: ViewName) => {
    const rig = rigRef.current
    if (!rig) return
    rig.controls.autoRotate = false
    applyLimits(rig.controls, next, true)
    rig.goal = poseFor(next, rig.handles.size, rig.studio.forward, rig.studio.eye)
    rig.view = next
    setView(next)
  }, [])

  const handlePaint = useCallback((hex: string | null) => {
    if (rigRef.current) setPaint(rigRef.current.handles, hex)
    setPaintState(hex)
  }, [])

  const handleLights = useCallback(() => {
    const next = !isLightsOn
    if (rigRef.current) setLights(rigRef.current.handles, next, rigRef.current.build?.headColor)
    setLightsOn(next)
  }, [isLightsOn])

  const hasLights = Boolean(studio?.lights?.head?.length || studio?.lights?.tail?.length)

  return (
    <div className="relative h-full w-full bg-[#1d1f23]">
      <div ref={mountRef} className="h-full w-full" aria-label={`${title} 3D studio view`} />
      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[12px] text-[#898989]">
          Loading studio…
        </div>
      )}
      {status === 'error' && (
        <div className="absolute inset-0 flex items-center justify-center text-[13px] text-[#898989]">
          The 3D model could not be loaded.
        </div>
      )}
      {status === 'ready' && !isSnapshot && (
        <StudioControls
          views={views}
          view={view}
          onView={handleView}
          presets={isBuilder ? [] : studio?.paint?.presets ?? []}
          paint={paint}
          onPaint={handlePaint}
          hasLights={hasLights}
          isLightsOn={isLightsOn}
          onLights={handleLights}
          ar={model.arPath && !isBuilder ? { path: model.arPath, title } : null}
        />
      )}
    </div>
  )
}