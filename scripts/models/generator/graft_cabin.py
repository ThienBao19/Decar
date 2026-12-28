# Grafts a Decar cabin into a third-party CC-BY body whose cabin is empty, so its interior view can be
# shown: cabin_detail.py's ("detail"), shaped by graft.json's layout.
# Only our own geometry is added: the body stays as authored, apart from the stray objects graft.json removes.
# blender --background --python scripts/models/generator/graft_cabin.py -- assets/models/<id>
#   reads <id>/graft.json and <id>/upstream.glb (the untouched download), writes <id>/source.glb
import importlib
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

FOLDER = sys.argv[sys.argv.index('--') + 1]
with open(os.path.join(FOLDER, 'graft.json'), encoding='utf-8') as f:
    G = json.load(f)

# car.py reads its design from argv and empties the scene when imported; main() only runs as a script
sys.argv = [sys.argv[0], '--', G['design'], 'unused.glb']
sys.dont_write_bytecode = True  # no __pycache__ beside the generator
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
car = importlib.import_module('car')
cabin_detail = importlib.import_module('cabin_detail')
body_lining = importlib.import_module('body_lining')

# glTF nose direction in Blender axes (the importer turns glTF +z into Blender -y)
FORWARD = {'+z': Vector((0, -1, 0)), '-z': Vector((0, 1, 0)), '+x': Vector((1, 0, 0)), '-x': Vector((-1, 0, 0))}
CABINS = {
    'detail': lambda: cabin_detail.cabin(G.get('layout'), G.get('headliner'), G['offset'].get('lateralScale', 1)),
}


def body_frame(nose):
    """Plan centre of the imported body at ground level, in Blender coordinates, and its units per metre:
    downloads come in any scale, while the cabin is built in metres; the manifest's lengthM is the truth."""
    pts = [o.matrix_world @ Vector(c) for o in bpy.data.objects if o.type == 'MESH' for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    with open(os.path.join(FOLDER, 'model.json'), encoding='utf-8') as f:
        length_m = json.load(f)['studio']['lengthM']
    return Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)), abs((hi - lo).dot(nose)) / length_m


def remove_objects(names):
    """Each entry is a name prefix, or an exact name after '=' (as in a manifest's parts keys)."""
    def hit(name, entry):
        return name == entry[1:] if entry.startswith('=') else name.startswith(entry)
    for obj in [o for o in bpy.data.objects if any(hit(o.name, e) for e in names)]:
        bpy.data.objects.remove(obj, do_unlink=True)


def mirror_cabin(objects):
    """Right-hand drive: the cabin mirrored in its own meshes, as a negative scale would turn them inside out."""
    for obj in objects:
        obj.data.transform(Matrix.Diagonal((1, -1, 1, 1)) @ obj.matrix_world)
        obj.data.flip_normals()
        obj.matrix_world = Matrix.Identity(4)


def place_cabin(nose, origin, units, offset):
    """Builds a cabin in metres (x forward, y left, z up, origin at the car's centre on the ground) and moves
    it into the body: narrowed to its width, scaled to its units, turned to its nose, then shifted."""
    before = set(bpy.data.objects)
    CABINS[G['cabin']]()
    # car.py sets location and rotation; matrix_world only follows after a view layer update
    bpy.context.view_layer.update()
    if G.get('rightHandDrive'):
        mirror_cabin(set(bpy.data.objects) - before)
    turn = Matrix.Rotation(math.atan2(nose.y, nose.x), 4, 'Z')
    narrow = Matrix.Diagonal((1, offset.get('lateralScale', 1), 1, 1))
    scale = Matrix.Scale(units, 4)
    shift = Matrix.Translation(origin + (nose * offset['forward'] + Vector((0, 0, offset['up']))) * units)
    for obj in set(bpy.data.objects) - before:
        obj.name = 'decar_' + obj.name
        obj.matrix_world = shift @ turn @ scale @ narrow @ obj.matrix_world


def reserve_names():
    """Our materials exist before the body is imported; a shared name such as 'glass' would make Blender
    rename the body's to 'glass.001', which its manifest's keys no longer match."""
    for mat in bpy.data.materials:
        if not mat.name.startswith('cabin_'):
            mat.name = 'decar_' + mat.name


def main():
    reserve_names()
    bpy.ops.import_scene.gltf(filepath=os.path.join(FOLDER, G['upstream']))
    nose = FORWARD[G['forward']]
    remove_objects(G.get('remove', []))  # first: a shadow plane would count as part of the body
    origin, units = body_frame(nose)
    frame = body_lining.body_matrix(nose, origin, units)
    for box in G.get('cut', []):
        print(f'[graft] cut {body_lining.cut(frame, box)} faces')
    place_cabin(nose, origin, units, G['offset'])
    if G.get('firewall'):
        body_lining.firewall(frame, G['firewall'])
    if G.get('lining'):  # after the cabin, which hides part of the shell
        bpy.context.view_layer.update()
        with open(os.path.join(FOLDER, 'model.json'), encoding='utf-8') as f:
            eye = body_lining.driver_eye(frame, json.load(f)['studio'])
        print(f"[graft] lining {body_lining.lining(frame, G['lining'], eye)} faces")
    print(f'[graft] {units:.4f} body units per metre')
    out = os.path.join(FOLDER, 'source.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True, export_yup=True)
    print(f'[OK] {out}')


main()
