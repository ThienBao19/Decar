# Period details for cabin_detail.py's "classic" layout, for cars older than centre screens: round dials with
# needles, a radio, a steering wheel with metal spokes and a gear lever. Same frame as cabin_detail.py.
import math

import bmesh
from mathutils import Matrix

import car
from cabin_detail import M, annulus, cylinder, part, torus

M.update({
    'dial': car.material('cabin_dial', (0.7, 0.68, 0.62), 0.0, 0.6, emit=(0.25, 0.24, 0.2)),
    'needle': car.material('cabin_needle', (0.8, 0.12, 0.03), 0.0, 0.5, emit=(0.5, 0.06, 0.01)),
})
DIAL_X = 0.612  # the faces, just ahead of their housing
SWEEP = (math.radians(-40), math.radians(220))
# (y, z, radius, needle as a fraction of the sweep): speed and revs, two small ones between, three on the centre
DIALS = (
    (0.46, 1.068, 0.044, 0.97), (0.30, 1.068, 0.044, 0.9), (0.38, 1.087, 0.018, 0.5), (0.38, 1.043, 0.018, 0.6),
    (0.09, 1.062, 0.032, 0.5), (0.0, 1.062, 0.032, 0.65), (-0.09, 1.062, 0.032, 0.4),
)


def mark(bm, y, z, angle, r0, r1, width, x):
    """A thin radial bar on a dial, from radius r0 to r1."""
    r = car.box(bm, (x, (r0 + r1) / 2, 0), (0.0015, r1 - r0, width))
    bmesh.ops.rotate(bm, verts=r['verts'], cent=(0, 0, 0), matrix=Matrix.Rotation(angle, 3, 'X'))
    bmesh.ops.translate(bm, verts=r['verts'], vec=(0, y, z))


def on_dials(draw, widen):
    """Runs draw(bm, y, z, radius, needle) for every dial, stretched sideways to stay round once the cabin is narrowed."""
    def build(bm):
        for y, z, r, at in DIALS:
            before = set(bm.verts)
            draw(bm, y, z, r, at)
            for v in set(bm.verts) - before:
                v.co.y = y + (v.co.y - y) * widen
    return build


def gauges(widen):
    def housings(bm):
        car.box(bm, (0.665, 0.38, 1.065), (0.09, 0.36, 0.125))
        car.box(bm, (0.665, 0, 1.055), (0.09, 0.30, 0.095))

    def face(bm, y, z, r, _):
        cylinder(bm, (DIAL_X + 0.006, y, z), r, 0.01, segments=36)

    def bezel(bm, y, z, r, _):
        annulus(bm, DIAL_X - 0.0005, y, z, r * 0.95, r * 1.05, 0, 2 * math.pi)

    def scale(bm, y, z, r, _):
        count = 13 if r > 0.04 else 5
        for k in range(count):
            angle = SWEEP[0] + (SWEEP[1] - SWEEP[0]) * k / (count - 1)
            mark(bm, y, z, angle, r * 0.72, r * 0.9, r * 0.05, DIAL_X)

    def needle(bm, y, z, r, at):
        mark(bm, y, z, SWEEP[0] + (SWEEP[1] - SWEEP[0]) * at, -r * 0.15, r * 0.75, r * 0.06, DIAL_X - 0.001)

    part('gauge_housings', 'soft', housings, bevel=0.012, subdiv=1)
    part('gauge_faces', 'piano', on_dials(face, widen))
    part('gauge_bezels', 'satin', on_dials(bezel, widen))
    part('gauge_scales', 'dial', on_dials(scale, widen))
    part('gauge_needles', 'needle', on_dials(needle, widen))


def radio():
    part('radio_face', 'piano', lambda bm: car.box(bm, (0.521, 0, 0.72), (0.012, 0.18, 0.05)), bevel=0.003)
    part('radio_scale', 'dial', lambda bm: car.box(bm, (0.514, 0, 0.732), (0.002, 0.10, 0.003)))

    def knobs(bm):
        for y in (-0.075, 0.075):
            cylinder(bm, (0.508, y, 0.72), 0.012, 0.02)
        for k in range(5):
            car.box(bm, (0.513, -0.044 + 0.022 * k, 0.71), (0.006, 0.016, 0.008))
    part('radio_knobs', 'satin', knobs, bevel=0.001)


def steering_wheel():
    """A thin rim on three drilled metal spokes with a round horn pad."""
    def rim(bm):
        torus(bm, 0.182, 0.014, 0.015)

    def spokes(bm):
        for angle in (0.0, math.pi, -math.pi / 2):
            r = car.box(bm, (0.012, 0.112, 0), (0.004, 0.15, 0.03))
            bmesh.ops.rotate(bm, verts=r['verts'], cent=(0, 0, 0), matrix=Matrix.Rotation(angle, 3, 'X'))

    def holes(bm):
        for angle in (0.0, math.pi, -math.pi / 2):
            for radius in (0.082, 0.112, 0.142):
                y, z = radius * math.cos(angle), radius * math.sin(angle)
                cylinder(bm, (0.0095, y, z), 0.008, 0.001, segments=20)

    def hub(bm):
        cylinder(bm, (0.004, 0, 0), 0.05, 0.03, segments=40)
        cylinder(bm, (0.12, 0, 0), 0.032, 0.22)

    for name, key, build, bevel in (('steering_rim', 'leather', rim, 0.0), ('steering_spokes', 'satin', spokes, 0.0015),
                                    ('steering_holes', 'piano', holes, 0.0), ('steering_hub', 'soft', hub, 0.004)):
        obj = part(name, key, build, bevel)
        obj.location = (0.20, 0.38, 1.00)
        obj.rotation_euler = (0, math.radians(22), 0)


def gear_lever():
    def boot(bm):
        bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.055, radius2=0.018, depth=0.07)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0.30, 0, 0.64))

    def knob(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=0.024)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0.30, 0, 0.79))

    part('gear_boot', 'insert', boot)
    part('gear_stick', 'satin', lambda bm: cylinder(bm, (0.30, 0, 0.73), 0.007, 0.13, axis='Z', segments=12))
    part('gear_knob', 'leather', knob)


def build(widen):
    gauges(widen)
    radio()
    steering_wheel()
    gear_lever()
