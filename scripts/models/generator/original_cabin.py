# The cabin of a Decar original: the shell's inner trim, cabin_detail.py's cabin fitted to the body, and
# trim along the A pillars. Called by car.py's main(), in its frame (x forward, y left, z up).
import bmesh
import bpy
from mathutils import Vector

import cabin_detail
import car
from car import CABIN_DX, CZ, D, FRONT_WIN, HL, L, RG0, ROOF_EDGE, BELT_I, TOP, WS0, WS1, u_to_x

TRIM_INSET = 0.015  # the lining's depth under the shell: any deeper and the paint frames the windows
PILLAR_R = 0.03
HEADROOM, REAR_HEADROOM = 0.07, 0.02
# cabin_detail.py layout per cabin style, with its shift forward and up (m) to sit under the windshield
CABIN_FIT = {
    'suv': ({}, 0.0, 0.0),
    'sedan': ({'seatDown': 0.02, 'rearForward': 0.1}, -0.02, -0.04),
    'coupe': ({'seatDown': 0.04, 'bucket': True, 'rear': 'buckets'}, -0.06, -0.05),
}
# Where cabin_detail.py's headrests end, as (x, z) in its own frame
FRONT_TOP, BUCKET_TOP, REAR_TOP = (-0.62, 1.43), (-0.62, 1.47), (-1.47, 1.32)
BENCH_TOP = (-1.46, 1.15)  # the bench itself, without headrests
CARGO_END = -2.15


def interior(body):
    cabin_trim(body)
    layout, dx, dz = CABIN_FIT[D['cabin']]
    dx, dz = CABIN_DX + dx, CZ + dz
    fit = fit_seats(layout, dx, dz)
    cabin_detail.shift(cabin_detail.new_objects(lambda: cabin_detail.cabin(fit)), dx, dz)
    front_pillars()


def cabin_trim(body):
    """The opaque shell offset inward and flipped, so the cabin is not see-through."""
    src = body.data
    bm = bmesh.new()
    bm.from_mesh(src)
    skip = [i for i, m in enumerate(src.materials) if m and m.name in ('glass', 'wheel_liner')]
    # Only the passenger cell needs lining; the nose and tail caps have no clean inward normal
    x0, x1 = u_to_x(max(RG0 - 0.06, 0.06)), u_to_x(WS0 + 0.06)
    if D.get('bed'):
        x0 = max(x0, u_to_x(D['bed'][1]) + 0.05)
    outside = [f for f in bm.faces if f.material_index in skip or not x0 < f.calc_center_median().x < x1]
    bmesh.ops.delete(bm, geom=outside, context='FACES')
    bm.normal_update()
    for v in bm.verts:
        v.co -= v.normal * TRIM_INSET
    # Light trim above the belt line, dark below, as on the grafted cabins
    for f in bm.faces:
        c = f.calc_center_median()
        f.material_index = 1 if c.z > car.interp(car.BELT, (c.x + HL) / L) + 0.02 else 0
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    trim = bpy.data.meshes.new('cabin_trim')
    bm.to_mesh(trim)
    bm.free()
    trim.materials.clear()
    car.use_materials(trim, ['interior'])
    trim.materials.append(cabin_detail.M['lining'])
    car.add_object('cabin_trim', trim)


def fit_seats(layout, dx, dz):
    """Keeps the seats inside this body: shorter front backs under a low roof, the rear seats clear of a
    pickup's cab wall, and no rear headrests under a fastback's window. The load floor ends inside the tail."""
    def roof_at(x):
        return car.interp(TOP, (x + dx + HL) / L) - dz

    down, forward = layout.get('seatDown', 0.0), layout.get('rearForward', 0.0)
    top_x, top_z = BUCKET_TOP if layout.get('bucket') else FRONT_TOP
    floor = cabin_detail.FLOOR_Z
    height = min(1.0, (roof_at(top_x) - HEADROOM + down - floor) / (top_z - floor))
    if D.get('bed'):
        forward = max(forward, u_to_x(D['bed'][1]) + 0.12 - (dx + REAR_TOP[0]))
    # Clear of a fastback's rear window, as long as the front seats leave the room
    while forward < 0.3 and roof_at(BENCH_TOP[0] + forward) < BENCH_TOP[1] - down + REAR_HEADROOM:
        forward += 0.02
    has_headroom = roof_at(REAR_TOP[0] + forward) > REAR_TOP[1] - down + REAR_HEADROOM
    return {**layout, 'seatHeight': height, 'rearForward': forward, 'rearHeadrests': has_headroom,
            'cargo': D.get('cargo', True) and max(CARGO_END, 0.15 - HL - dx)}


def front_pillars():
    """Trim along the A pillars. Where the side glass runs into the windshield they are only a strip on the
    outside, so from the driver's seat they need a body of their own, just under the shell's roof edge;
    otherwise the trim covers the painted window frame."""
    if FRONT_WIN[1] > WS1:
        edge = [(WS1 + (WS0 - WS1) * k / 12, ROOF_EDGE) for k in range(13)]
    else:
        # Set back, as the driver looks forward past the trim to the frame
        edge = [((FRONT_WIN[1] + WS1) / 2 - 0.08 / L, row) for row in range(BELT_I, ROOF_EDGE + 1)]
    for side in (1, -1):
        points = [Vector((u_to_x(u), *car.cage_section(u)[0][row])) for u, row in edge]
        inside = [Vector((p.x, side * (p.y - PILLAR_R), p.z - PILLAR_R)) for p in points]
        car.tube('pillar_trim', 'interior', inside, PILLAR_R)
