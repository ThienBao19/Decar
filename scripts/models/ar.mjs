// AR copy of a studio model: phones place a glTF in metres with +y up and +z toward the
// viewer, so the copy is scaled to the car's real length, turned to face +z and stood on
// the ground at the origin. The studio file keeps the source's units; viewers fit it.
import { getBounds } from '@gltf-transform/core'

const YAW = { '+z': 0, '-z': Math.PI, '+x': -Math.PI / 2, '-x': Math.PI / 2 }

// Rotation, scale and translation that put the model's footprint centre at the origin
export function arTransform(bounds, forward, lengthM) {
  const yaw = YAW[forward]
  const size = bounds.max.map((v, k) => v - bounds.min[k])
  const scale = lengthM / Math.max(size[0], size[2])
  const center = bounds.min.map((v, k) => (v + bounds.max[k]) / 2)
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)]
  // Rotation about y applied to the centre, so the turned model is still centred
  const turned = [center[0] * cos + center[2] * sin, center[1], -center[0] * sin + center[2] * cos]
  return {
    rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
    scale,
    translation: [-turned[0] * scale, -bounds.min[1] * scale, -turned[2] * scale],
  }
}

export function toArSpace(doc, studio) {
  const root = doc.getRoot()
  const scene = root.getDefaultScene() ?? root.listScenes()[0]
  const t = arTransform(getBounds(scene), studio.forward, studio.lengthM)
  const holder = doc.createNode('ar_root').setRotation(t.rotation).setScale([t.scale, t.scale, t.scale]).setTranslation(t.translation)
  for (const child of scene.listChildren()) {
    scene.removeChild(child)
    holder.addChild(child)
  }
  scene.addChild(holder)
}