# The detailed cabin of the Decar originals (car.py) and of the grafted bodies (graft_cabin.py): soft rounded seats with stitched inserts, a layered dashboard
# with vents, a drawn instrument cluster and centre screen, a three-spoke steering wheel, a bridge console,
# door cards and a headliner. Built only from primitives (no external meshes or textures), in car.py's
# frame: x forward, y left, z up, origin at the car's centre on the ground, driver on the left.
import importlib
import math

import bmesh
import bpy
from mathutils import Matrix

import car

M = {
    'leather': car.material('cabin_leather', (0.05, 0.045, 0.042), 0.0, 0.55),
    'insert': car.material('cabin_leather_insert', (0.032, 0.030, 0.029), 0.0, 0.78),
    'stitch': car.material('cabin_stitch', (0.22, 0.21, 0.2), 0.0, 0.8),
    'soft': car.material('cabin_soft_touch', (0.028, 0.028, 0.03), 0.0, 0.85),
    'piano': car.material('cabin_piano_black', (0.004, 0.004, 0.005), 0.0, 0.08, 1.0),
    'satin': car.material('cabin_satin_metal', (0.55, 0.55, 0.57), 1.0, 0.35),
    'carpet': car.material('cabin_carpet', (0.018, 0.018, 0.02), 0.0, 1.0),
    'headliner': car.material('cabin_headliner', (0.26, 0.25, 0.24), 0.0, 0.95, double=True),
    'lining': car.material('cabin_lining', (0.2, 0.195, 0.19), 0.0, 0.95),
    'display': car.material('cabin_display', (0.004, 0.006, 0.012), 0.0, 0.15, emit=(0.0, 0.004, 0.01)),
    'ui': car.material('cabin_ui', (0.4, 0.65, 0.9), 0.0, 0.3, emit=(0.45, 0.75, 1.0)),
    'ui_dim': car.material('cabin_ui_dim', (0.05, 0.1, 0.16), 0.0, 0.3, emit=(0.06, 0.12, 0.2)),
}
SEAT_TILT = math.radians(-10)
FLOOR_Z = 0.29


def part(name, key, build, bevel=0.0, subdiv=0):
    """One object from a bmesh builder; bevel rounds the edges and a subdivision modifier (applied on
    export) softens them into upholstery."""
    bm = bmesh.new()
    build(bm)
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES', profile=0.5)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(M[key])
    car.smooth(mesh)
    obj = car.add_object(name, mesh)
    if subdiv:
        obj.modifiers.new('soft', 'SUBSURF').levels = subdiv
    return obj


def tilted(bm, pivot, local, size, angle=SEAT_TILT):
    """A box placed relative to pivot, then leaned back about pivot like a seat back."""
    r = car.box(bm, (pivot[0] + local[0], pivot[1] + local[1], pivot[2] + local[2]), size)
    bmesh.ops.rotate(bm, verts=r['verts'], cent=pivot, matrix=Matrix.Rotation(angle, 3, 'Y'))


def cylinder(bm, center, radius, depth, axis='X', segments=24):
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius, depth=depth)
    if axis != 'Z':
        turn = Matrix.Rotation(math.pi / 2, 3, 'Y' if axis == 'X' else 'X')
        bmesh.ops.rotate(bm, verts=r['verts'], cent=(0, 0, 0), matrix=turn)
    bmesh.ops.translate(bm, vec=center, verts=r['verts'])


def annulus(bm, x, cy, cz, r0, r1, a0, a1, n=40):
    """A flat ring arc facing -x (toward the driver), for gauge graphics."""
    pts = [a0 + (a1 - a0) * k / n for k in range(n + 1)]
    inner = [bm.verts.new((x, cy + r0 * math.cos(a), cz + r0 * math.sin(a))) for a in pts]
    outer = [bm.verts.new((x, cy + r1 * math.cos(a), cz + r1 * math.sin(a))) for a in pts]
    for k in range(n):
        bm.faces.new((inner[k], inner[k + 1], outer[k + 1], outer[k]))


def torus(bm, R, r_radial, r_axial, n_major=56, n_minor=12):
    """A ring about the x axis, centred on the origin: the steering wheel's rim."""
    rings = []
    for i in range(n_major):
        a = 2 * math.pi * i / n_major
        ring = []
        for j in range(n_minor):
            b = 2 * math.pi * j / n_minor
            rad = R + r_radial * math.cos(b)
            ring.append(bm.verts.new((r_axial * math.sin(b), rad * math.cos(a), rad * math.sin(a))))
        rings.append(ring)
    for i in range(n_major):
        for j in range(n_minor):
            a, b = rings[i], rings[(i + 1) % n_major]
            bm.faces.new((a[j], b[j], b[(j + 1) % n_minor], a[(j + 1) % n_minor]))


# ---------------------------------------------------------------- seats
def front_seats(bucket=False):
    """Comfort seats with separate headrests on posts, or sports buckets: deeper bolsters and a headrest
    moulded into the back."""
    def shells(bm):
        for y in (0.38, -0.38):
            car.box(bm, (-0.20, y, 0.44), (0.52, 0.50, 0.10))
            car.box(bm, (0.04, y, 0.47), (0.06, 0.48, 0.08))
            for s in (1, -1):
                if bucket:
                    car.box(bm, (-0.20, y + s * 0.21, 0.53), (0.48, 0.10, 0.12))
                    tilted(bm, (-0.44, y, 0.50), (0.02, s * 0.215, 0.32), (0.18, 0.10, 0.64))
                else:
                    car.box(bm, (-0.20, y + s * 0.205, 0.515), (0.48, 0.09, 0.08))
                    tilted(bm, (-0.44, y, 0.50), (0.0, s * 0.21, 0.32), (0.15, 0.08, 0.58))
            tilted(bm, (-0.44, y, 0.50), (-0.02, 0, 0.34), (0.10, 0.50, 0.72))
            if bucket:
                tilted(bm, (-0.44, y, 0.50), (-0.03, 0, 0.80), (0.10, 0.30, 0.26))

    def inserts(bm):
        for y in (0.38, -0.38):
            car.box(bm, (-0.19, y, 0.50), (0.44, 0.30, 0.04))
            tilted(bm, (-0.44, y, 0.50), (0.045, 0, 0.32), (0.03, 0.30, 0.56))

    def stitches(bm):
        for y in (0.38, -0.38):
            for x in (-0.33, -0.19, -0.05):
                car.box(bm, (x, y, 0.522), (0.006, 0.30, 0.004))
            for z in (0.16, 0.30, 0.44):
                tilted(bm, (-0.44, y, 0.50), (0.062, 0, z), (0.004, 0.30, 0.006))
            for s in (1, -1):
                tilted(bm, (-0.44, y, 0.50), (0.062, s * 0.152, 0.32), (0.004, 0.006, 0.56))

    def headrests(bm):
        for y in (0.38, -0.38):
            tilted(bm, (-0.44, y, 0.50), (-0.03, 0, 0.84), (0.10, 0.27, 0.17))

    def posts(bm):
        for y in (0.38, -0.38):
            for s in (1, -1) if not bucket else ():
                tilted(bm, (-0.44, y, 0.50), (-0.03, s * 0.07, 0.72), (0.012, 0.012, 0.10))
            car.box(bm, (-0.15, y + 0.27, 0.36), (0.50, 0.03, 0.08))
            car.box(bm, (-0.15, y - 0.27, 0.36), (0.50, 0.03, 0.08))

    part('seat_shells', 'leather', shells, bevel=0.03, subdiv=1)
    part('seat_inserts', 'insert', inserts, bevel=0.012, subdiv=1)
    part('seat_stitches', 'stitch', stitches)
    if not bucket:
        part('seat_headrests', 'leather', headrests, bevel=0.035, subdiv=1)
    part('seat_posts', 'satin', posts, bevel=0.004)


def rear_seats(style, headrests=True):
    if style == 'bench':
        rear_bench(headrests)
    elif style == 'buckets':
        rear_buckets()


def rear_buckets():
    """Two small rear seats for a 2+2 coupe, more reclined than a bench."""
    lean = math.radians(-16)

    def shells(bm):
        for y in (0.34, -0.34):
            car.box(bm, (-1.08, y, 0.42), (0.44, 0.42, 0.10))
            tilted(bm, (-1.28, y, 0.47), (0, 0, 0.28), (0.10, 0.42, 0.58), lean)
            for s in (1, -1):
                tilted(bm, (-1.28, y, 0.47), (0.02, s * 0.19, 0.26), (0.14, 0.07, 0.50), lean)

    def inserts(bm):
        for y in (0.34, -0.34):
            car.box(bm, (-1.06, y, 0.48), (0.38, 0.26, 0.03))
            tilted(bm, (-1.28, y, 0.47), (0.055, 0, 0.28), (0.03, 0.26, 0.46), lean)

    part('rear_seat_shells', 'leather', shells, bevel=0.03, subdiv=1)
    part('rear_seat_inserts', 'insert', inserts, bevel=0.01, subdiv=1)


def rear_bench(headrests):
    def shells(bm):
        for y, w in ((-0.27, 0.84), (0.45, 0.48)):
            car.box(bm, (-1.08, y, 0.45), (0.50, w, 0.12))
            tilted(bm, (-1.30, y, 0.50), (0, 0, 0.30), (0.12, w, 0.64), math.radians(-12))
        for y in (-0.50, 0.0, 0.50) if headrests else ():
            tilted(bm, (-1.30, y, 0.50), (-0.03, 0, 0.72), (0.09, 0.25, 0.15), math.radians(-12))

    def inserts(bm):
        for y in (-0.50, 0.0, 0.50):
            car.box(bm, (-1.06, y, 0.515), (0.42, 0.26, 0.03))
            tilted(bm, (-1.30, y, 0.50), (0.065, 0, 0.30), (0.03, 0.26, 0.50), math.radians(-12))

    part('rear_seat_shells', 'leather', shells, bevel=0.03, subdiv=1)
    part('rear_seat_inserts', 'insert', inserts, bevel=0.01, subdiv=1)


# ---------------------------------------------------------------- dashboard
def dashboard(cluster=True):
    def pad(bm):
        car.box(bm, (0.76, 0, 0.955), (0.40, 1.64, 0.13))
        car.box(bm, (0.62, 0, 0.70), (0.20, 1.50, 0.28))
        if cluster:
            car.box(bm, (0.64, 0.38, 1.135), (0.12, 0.37, 0.025))
        tilted(bm, (0.42, 0.38, 0.86), (0, 0, 0), (0.24, 0.10, 0.10), math.radians(-22))

    def vent_strip(bm):
        car.box(bm, (0.535, 0, 0.865), (0.02, 1.56, 0.05))
        car.box(bm, (0.40, 0, 0.635), (0.06, 0.22, 0.02))

    def metal(bm):
        for z in (0.893, 0.837):
            car.box(bm, (0.528, 0, z), (0.006, 1.56, 0.005))
        for y in (0.62, 0.22, -0.22, -0.62):
            car.box(bm, (0.522, y, 0.865), (0.012, 0.02, 0.016))
        for y in (-0.10, 0.10):
            cylinder(bm, (0.525, y, 0.78), 0.024, 0.02)
        for k in range(5):
            car.box(bm, (0.522, -0.06 + 0.03 * k, 0.78), (0.008, 0.018, 0.010))

    def slats(bm):
        for z in (0.852, 0.865, 0.878):
            car.box(bm, (0.524, 0, z), (0.004, 1.52, 0.003))
        # Closes the slit between the pad and the vent strip
        car.box(bm, (0.59, 0, 0.888), (0.08, 1.50, 0.07))

    def gaps(bm):
        # Glovebox outline on the passenger side
        for z in (0.80, 0.62):
            car.box(bm, (0.518, -0.40, z), (0.004, 0.40, 0.004))
        for y in (-0.20, -0.60):
            car.box(bm, (0.518, y, 0.71), (0.004, 0.004, 0.18))
        # Pedals
        for y, w in ((0.30, 0.10), (0.44, 0.05)):
            car.box(bm, (0.70, y, 0.38), (0.03, w, 0.10))

    part('dash_pad', 'soft', pad, bevel=0.02, subdiv=1)
    # The pad's rounded rear edge: a plain cylinder, since beveling its long edges would ridge it
    part('dash_roll', 'soft', lambda bm: cylinder(bm, (0.565, 0, 0.955), 0.062, 1.62, axis='Y', segments=32))
    part('dash_vent_strip', 'piano', vent_strip, bevel=0.004)
    part('dash_metal', 'satin', metal, bevel=0.002)
    part('dash_vent_slats', 'soft', slats)
    part('dash_gaps', 'piano', gaps)


def screens(cluster=True):
    """A centre screen, plus a driver's cluster behind the wheel when the cabin has one; without it the centre
    screen grows wider, as in cars that show everything there."""
    w = 0.34 if cluster else 0.42

    def frames(bm):
        car.box(bm, (0.595, 0, 1.10), (0.022, w, 0.20))
        if cluster:
            car.box(bm, (0.630, 0.38, 1.07), (0.016, 0.33, 0.11))

    def faces(bm):
        car.box(bm, (0.583, 0, 1.10), (0.004, w - 0.02, 0.18))
        if cluster:
            car.box(bm, (0.621, 0.38, 1.07), (0.004, 0.31, 0.095))

    def graphics(bm):
        if cluster:
            # Speed and power dials with a centre panel
            for cy in (0.47, 0.29):
                annulus(bm, 0.618, cy, 1.065, 0.032, 0.036, math.radians(-40), math.radians(220))
            car.box(bm, (0.618, 0.38, 1.065), (0.002, 0.05, 0.006))
        # Centre screen: a status bar and a menu column
        car.box(bm, (0.5785, 0, 1.183), (0.002, w - 0.04, 0.004))
        for k in range(4):
            car.box(bm, (0.5785, -w * 0.35, 1.15 - 0.035 * k), (0.002, 0.05, 0.022))

    def dim(bm):
        if cluster:
            for cy in (0.47, 0.29):
                annulus(bm, 0.6185, cy, 1.065, 0.036, 0.040, math.radians(-40), math.radians(220))
        car.box(bm, (0.5805, w * 0.12, 1.095), (0.002, w * 0.6, 0.14))

    part('screen_frames', 'piano', frames, bevel=0.004)
    part('screen_faces', 'display', faces)
    part('screen_graphics', 'ui', graphics)
    part('screen_map', 'ui_dim', dim)


def steering_wheel():
    """Rim, airbag hub and three spokes built in the wheel's own plane (normal along x), then leaned so the
    top of the rim sits further forward than the bottom."""
    centre, lean = (0.20, 0.38, 1.00), math.radians(22)

    def rim(bm):
        torus(bm, 0.180, 0.016, 0.020)

    def hub(bm):
        car.box(bm, (0.012, 0, 0), (0.05, 0.12, 0.095))
        for s in (1, -1):
            car.box(bm, (0.012, s * 0.115, 0.0), (0.024, 0.10, 0.04))
        car.box(bm, (0.015, 0, -0.10), (0.024, 0.05, 0.12))

    def trim(bm):
        for s in (1, -1):
            car.box(bm, (-0.002, s * 0.115, -0.012), (0.006, 0.09, 0.006))
            for k in range(2):
                car.box(bm, (-0.003, s * (0.095 + 0.03 * k), 0.008), (0.006, 0.018, 0.012))

    for name, key, build, bevel, subdiv in (
            ('steering_rim', 'leather', rim, 0.0, 0),
            ('steering_hub', 'soft', hub, 0.018, 2),
            ('steering_trim', 'satin', trim, 0.0015, 0)):
        obj = part(name, key, build, bevel, subdiv)
        obj.location = centre
        obj.rotation_euler = (0, lean, 0)


# ---------------------------------------------------------------- console, doors, floor, roof
def console(classic=False):
    def body(bm):
        car.box(bm, (0.12, 0, 0.50), (0.78, 0.26, 0.20))
        car.box(bm, (-0.24, 0, 0.64), (0.32, 0.24, 0.08))

    def tray(bm):
        car.box(bm, (0.30, 0, 0.605), (0.34, 0.22, 0.012))
        for y in (-0.055, 0.055):
            cylinder(bm, (0.12, y, 0.60), 0.038, 0.012, axis='Z')

    def selector(bm):
        for k in range(4):
            car.box(bm, (0.36 - 0.035 * k, 0.07, 0.617), (0.026, 0.035, 0.012))
        car.box(bm, (0.44, -0.04, 0.615), (0.05, 0.03, 0.012))

    part('console_body', 'soft', body, bevel=0.02, subdiv=1)
    part('console_tray', 'piano', tray, bevel=0.003)
    if not classic:
        part('console_selector', 'satin', selector, bevel=0.003)


def doors():
    def cards(bm):
        for y in (0.86, -0.86):
            car.box(bm, (-0.1, y, 0.68), (1.7, 0.05, 0.46))
            for x0, x1 in ((0.05, 0.75), (-1.05, -0.25)):
                car.box(bm, ((x0 + x1) / 2, y * 0.955, 0.70), (x1 - x0, 0.07, 0.035))

    def trim(bm):
        for y in (0.86, -0.86):
            car.box(bm, (-0.1, y * 0.968, 0.84), (1.6, 0.012, 0.012))
            car.box(bm, (0.48, y * 0.94, 0.715), (0.16, 0.03, 0.010))
            for x in (0.35, -0.70):
                cylinder(bm, (x, y * 0.965, 0.52), 0.07, 0.01, axis='Y', segments=28)

    part('door_cards', 'soft', cards, bevel=0.015, subdiv=1)
    part('door_trim', 'satin', trim, bevel=0.002)


def floor_and_roof(headliner, cargo, floor_up):
    def carpet(bm):
        car.box(bm, (-0.2, 0, 0.27 + floor_up), (2.6, 1.6, 0.04))
        if cargo:
            car.box(bm, ((cargo - 1.45) / 2, 0, 0.40), (-1.45 - cargo, 1.40, 0.03))

    part('cabin_carpet', 'carpet', carpet)
    if not headliner:
        return
    h = headliner

    def roof(bm):
        length = h['to'] - h['from']
        car.box(bm, ((h['to'] + h['from']) / 2, 0, h['z']), (length, 2 * h['halfWidth'], 0.02))

    def visors(bm):
        for y in (0.38, -0.38):
            car.box(bm, (h['to'] - 0.13, y, h['z'] - 0.025), (0.20, 0.34, 0.025))

    part('cabin_headliner', 'headliner', roof, bevel=0.008)
    part('cabin_visors', 'headliner', visors, bevel=0.008, subdiv=1)


def shift(objects, dx=0.0, dz=0.0):
    for obj in objects:
        obj.location.x += dx
        obj.location.z += dz


def new_objects(build):
    before = set(bpy.data.objects)
    build()
    return set(bpy.data.objects) - before


def cabin(layout=None, headliner=None, lateral_scale=1.0):
    """layout (all optional): seatDown lowers the seats for low cars, seatHeight
    scales the fronts' height above the floor, bucket makes the fronts sports
    buckets, rear is 'bench', 'buckets' or 'none', rearForward moves the rear seats, rearHeadrests False
    drops the bench's headrests under a sloping rear window, cluster False drops
    the driver's display for a wider centre screen, classic swaps the screens for dials and a
    radio, the wheel for metal spokes and the selector for a gear lever, floorUp raises the carpet over a low
    sill, cargo is where the load floor ends, or False for none (pickups)."""
    lay = layout or {}
    widen = 1 / lateral_scale  # keeps wheel and dials round in a narrowed cabin
    down = lay.get('seatDown', 0.0)
    fronts = new_objects(lambda: front_seats(lay.get('bucket', False)))
    height = lay.get('seatHeight', 1.0)
    for obj in fronts:
        obj.scale.z = height
    shift(fronts, dz=FLOOR_Z * (1 - height) - down)
    shift(new_objects(lambda: rear_seats(lay.get('rear', 'bench'), lay.get('rearHeadrests', True))), dx=lay.get('rearForward', 0.0), dz=-down)
    classic = lay.get('classic', False)
    dashboard(lay.get('cluster', True))
    console(classic)
    if classic:
        importlib.import_module('cabin_classic').build(widen)
    else:
        screens(lay.get('cluster', True))
        steering_wheel()
    for obj in [o for o in bpy.data.objects if o.name.startswith('steering_')]:
        obj.scale.y = widen
    doors()
    floor_and_roof(headliner, lay.get('cargo', -2.15), lay.get('floorUp', 0.0))
