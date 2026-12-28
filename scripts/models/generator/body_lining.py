# Clean-up of a third-party body seen from its own cabin, for graft_cabin.py. Coordinates are the cabin's:
# metres, x forward, y left, z up, from the body's plan centre on the ground.
import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import car

INSET = 0.006  # metres between the body's surface and its lining
VISIBLE_SLACK = 0.002  # metres; a hit this close to the sampled point is the point itself
SAMPLE_STEP = 0.015  # metres between visibility samples on a face
MAX_STEPS = 12
FIREWALL_DEPTH = 0.01  # metres
UPPER = car.material('cabin_lining_upper', (0.2, 0.195, 0.19), 0.0, 0.95)
LOWER = car.material('cabin_lining_lower', (0.03, 0.03, 0.032), 0.0, 0.85)


def body_matrix(nose, origin, units):
    """Cabin frame -> Blender world."""
    left = nose.cross((0, 0, 1)) * -1
    axes = Matrix((nose, left, (0, 0, 1))).transposed().to_4x4()
    return Matrix.Translation(origin) @ axes @ Matrix.Scale(units, 4)


def material_name(obj, face):
    slot = obj.material_slots[face.material_index] if obj.material_slots else None
    return slot.material.name if slot and slot.material else ''


def cut(frame, box):
    """Deletes the faces lying wholly inside a box: leftovers merged into objects that must stay."""
    ranges = [box['x'], box['y'], box['z']]
    removed = 0
    for name in box['objects']:
        obj = bpy.data.objects[name]
        to_cabin = frame.inverted() @ obj.matrix_world
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        inside = {v for v in bm.verts if all(lo < c < hi for c, (lo, hi) in zip(to_cabin @ v.co, ranges))}
        faces = [f for f in bm.faces if all(v in inside for v in f.verts)]
        removed += len(faces)
        bmesh.ops.delete(bm, geom=faces, context='FACES')
        bm.to_mesh(obj.data)
        bm.free()
    if not removed:
        raise SystemExit(f'cut box matched no faces: {box}')
    return removed


def driver_eye(frame, studio):
    """The interior view's camera; the defaults are EYE in apps/web/src/components/viewer/studio/views.ts."""
    at = {'back': 0.06, 'left': 0.2, 'height': 0.8, **studio.get('eye', {})}
    to_cabin = frame.inverted()
    points = [to_cabin @ o.matrix_world @ Vector(c) for o in bpy.data.objects if o.type == 'MESH' for c in o.bound_box]
    length, width, height = (max(p[i] for p in points) - min(p[i] for p in points) for i in range(3))
    return Vector((-length * at['back'], width * at['left'], height * at['height']))


def firewall(frame, spec):
    """A dark bulkhead behind the dash: gaps around it would show the inside of the painted front fenders."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        end = int(v.co.z > 0)  # 0 at the bottom, 1 at the top: the body narrows upwards
        v.co = Vector((spec['x'] + v.co.x * FIREWALL_DEPTH, 2 * v.co.y * spec['halfWidth'][end], spec['z'][end]))
    mesh = bpy.data.meshes.new('decar_firewall')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(LOWER)
    car.add_object('decar_firewall', mesh).matrix_world = frame


def is_skipped(c, boxes):
    """Parts that share the body's paint but must keep it, on either side of the car: mirror housings, creases."""
    point = (c.x, abs(c.y), c.z)
    return any(all(lo < p < hi for p, (lo, hi) in zip(point, (b['x'], b['y'], b['z']))) for b in boxes)


def collect(frame, spec):
    """The painted faces around the passenger cell, in the cabin frame."""
    out = bmesh.new()
    for obj in [o for o in bpy.data.objects if o.type == 'MESH']:
        if not any(s.material and s.material.name in spec['materials'] for s in obj.material_slots):
            continue
        part = bmesh.new()
        part.from_mesh(obj.data)
        part.transform(frame.inverted() @ obj.matrix_world)

        def is_outside(face):
            c = face.calc_center_median()
            return (material_name(obj, face) not in spec['materials'] or not spec['x'][0] < c.x < spec['x'][1]
                    or abs(c.y) > spec['halfWidth'] or c.z < spec['floor'] or is_skipped(c, spec.get('skip', [])))
        bmesh.ops.delete(part, geom=[f for f in part.faces if is_outside(f)], context='FACES')
        mesh = bpy.data.meshes.new('lining_part')
        part.to_mesh(mesh)
        part.free()
        out.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)
    return out


def occluders(frame, shell):
    """Everything opaque that can hide the shell from the driver: the shell itself and the grafted cabin."""
    bm = shell.copy()
    for obj in [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('decar_')]:
        mesh = obj.data.copy()
        mesh.transform(frame.inverted() @ obj.matrix_world)
        bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)
    bm.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    return tree


def samples(face):
    """Points spread over a face about SAMPLE_STEP apart, pulled slightly in from its outline."""
    centre = face.calc_center_median()
    corners = [v.co.lerp(centre, 0.03) for v in face.verts]
    yield centre
    for p, q in zip(corners, corners[1:] + corners[:1]):
        steps = min(MAX_STEPS, max(1, round(max((p - q).length, (p - centre).length) / SAMPLE_STEP)))
        for i in range(1, steps + 1):
            for j in range(i + 1):
                yield centre.lerp(p.lerp(q, j / i), i / steps)


def is_visible(tree, eye, face):
    """Whether any sample of the face is the first thing a ray from the eye meets."""
    for point in samples(face):
        ray = point - eye
        hit = tree.ray_cast(eye, ray.normalized())
        if hit[0] is None or hit[3] > ray.length - VISIBLE_SLACK:
            return True
    return False


def visible_faces(tree, eye, bm):
    """The faces seen from the eye and their neighbours, which may show in a gap narrower than the samples."""
    seen = {f for f in bm.faces if is_visible(tree, eye, f)}
    return seen | {near for f in seen for v in f.verts for near in v.link_faces}


def lining(frame, spec, eye):
    """Trim over the painted shell as the driver sees it. The interior view only rotates about the eye, so the
    faces visible from there are copied, turned to it and moved straight towards it: they cover the paint's
    exact outline. Their material is single-sided, so from outside the paint still shows."""
    bm = collect(frame, spec)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    seen = visible_faces(occluders(frame, bm), eye, bm)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in seen], context='FACES')
    turned = [f for f in bm.faces if f.normal.dot(eye - f.calc_center_median()) < 0]
    bmesh.ops.reverse_faces(bm, faces=turned)
    for v in bm.verts:
        v.co += (eye - v.co).normalized() * INSET
    bm.normal_update()
    geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=(0, 0, spec['belt']), plane_no=(0, 0, 1))
    for f in bm.faces:
        f.material_index = 0 if f.calc_center_median().z > spec['belt'] else 1
    for layer in list(bm.loops.layers.uv.values()):
        bm.loops.layers.uv.remove(layer)
    mesh = bpy.data.meshes.new('decar_lining')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(LOWER if spec.get('dark') else UPPER)
    mesh.materials.append(LOWER)
    car.smooth(mesh)
    obj = car.add_object('decar_lining', mesh)
    obj.matrix_world = frame
    return len(mesh.polygons)
