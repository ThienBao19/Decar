# Decar procedural car generator: original cars, no external meshes or textures
# blender --background --python scripts/models/generator/car.py -- <design> <out.glb>
#   design: s1 sedan, x1 SUV, c1 coupe, w1 wagon, h1 hatchback, v1 van, p1 pickup
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

# ---------------------------------------------------------------- designs: our own proportions
# Profiles run along u (0 = rear bumper, 1 = nose) in metres. Detail heights are the sedan's;
# front_dz / rear_dz / cabin_dz lift the lamps, grilles, plates and the cabin for taller bodies.
DESIGNS = {
    's1': {
        'P': {'length': 4.82, 'width': 1.88, 'height': 1.40, 'wheelbase': 2.88, 'track': 1.60,
              'front_overhang': 0.96, 'rim_in': 20, 'tyre_w': 0.255, 'tyre_ratio': 0.35},
        'TOP': [(0.0, 0.62), (0.012, 0.84), (0.022, 0.952), (0.045, 0.944), (0.10, 0.965), (0.17, 1.04), (0.27, 1.24),
                (0.36, 1.37), (0.46, 1.40), (0.54, 1.39), (0.585, 1.355), (0.65, 1.19), (0.715, 1.00), (0.76, 0.935),
                (0.86, 0.855), (0.94, 0.79), (0.972, 0.74), (0.988, 0.705), (1.0, 0.60)],
        'BOTTOM': [(0.0, 0.30), (0.03, 0.215), (0.10, 0.16), (0.20, 0.135), (0.82, 0.135), (0.92, 0.16), (0.975, 0.215), (1.0, 0.30)],
        'BELT': [(0.0, 0.80), (0.10, 0.92), (0.30, 0.935), (0.55, 0.945), (0.72, 0.945), (0.85, 0.90), (1.0, 0.78)],
        'PLAN': [(0.0, 0.84), (0.012, 0.895), (0.045, 0.925), (0.14, 0.94), (0.84, 0.94), (0.94, 0.925), (0.982, 0.88), (1.0, 0.78)],
        'WS': (0.715, 0.585), 'RG': (0.17, 0.37),
        'FRONT_WIN': (0.522, 0.69), 'REAR_WIN': (0.285, 0.482), 'QUARTER_WIN': None, 'B_PILLAR': (0.482, 0.522),
        'haunch': 0.018, 'front_dz': 0.0, 'rear_dz': 0.0, 'cabin_dz': 0.0,
        'door_top': 0.935, 'sill': 0.30, 'b_split_x': 0.03, 'handle_z': 0.87, 'mirror_dz': 0.0, 'mirror_dy': 0.0,
        'skirt': (0.15, 0.235), 'arch_lip': ('paint', 0.011, 0.041), 'trunk_gap_x': -1.66,
        'roof_rails': False, 'exhaust': True, 'skid_key': 'grille', 'cabin': 'sedan', 'tailgate': False,
    },
    'c1': {
        'P': {'length': 4.70, 'width': 1.90, 'height': 1.33, 'wheelbase': 2.75, 'track': 1.62,
              'front_overhang': 0.98, 'rim_in': 20, 'tyre_w': 0.265, 'tyre_ratio': 0.35},
        # Fastback: one long roof line from the windshield to a duck-tail
        'TOP': [(0.0, 0.62), (0.012, 0.83), (0.022, 0.935), (0.045, 0.928), (0.10, 0.95), (0.18, 1.04), (0.28, 1.20),
                (0.38, 1.31), (0.46, 1.33), (0.52, 1.32), (0.56, 1.29), (0.63, 1.13), (0.70, 0.96), (0.76, 0.90),
                (0.86, 0.83), (0.94, 0.77), (0.972, 0.72), (0.988, 0.69), (1.0, 0.59)],
        'BOTTOM': [(0.0, 0.29), (0.03, 0.205), (0.10, 0.15), (0.20, 0.125), (0.82, 0.125), (0.92, 0.15), (0.975, 0.205), (1.0, 0.29)],
        'BELT': [(0.0, 0.80), (0.10, 0.92), (0.30, 0.95), (0.45, 0.93), (0.60, 0.92), (0.72, 0.92), (0.85, 0.88), (1.0, 0.76)],
        'PLAN': [(0.0, 0.84), (0.012, 0.90), (0.045, 0.935), (0.14, 0.95), (0.84, 0.95), (0.94, 0.935), (0.982, 0.89), (1.0, 0.79)],
        'WS': (0.70, 0.56), 'RG': (0.15, 0.36),
        'FRONT_WIN': (0.455, 0.675), 'REAR_WIN': (0.36, 0.445), 'QUARTER_WIN': None, 'B_PILLAR': (0.445, 0.455),
        'haunch': 0.03, 'front_dz': -0.02, 'rear_dz': 0.0, 'cabin_dz': -0.05,
        'door_top': 0.91, 'sill': 0.29, 'b_split_x': 0.0, 'handle_z': 0.85, 'mirror_dz': -0.03, 'mirror_dy': 0.01,
        'skirt': (0.14, 0.225), 'arch_lip': ('paint', 0.011, 0.041), 'trunk_gap_x': -1.62,
        'roof_rails': False, 'exhaust': True, 'skid_key': 'grille', 'cabin': 'coupe', 'tailgate': False,
        'doors': 2, 'handles_x': (-0.12,), 'front': 'coupe',
    },
    'x1': {
        'P': {'length': 4.75, 'width': 1.92, 'height': 1.70, 'wheelbase': 2.92, 'track': 1.64,
              'front_overhang': 0.92, 'rim_in': 21, 'tyre_w': 0.275, 'tyre_ratio': 0.45},
        # Roof falls gently to a spoiler over the tailgate; a more raked windshield
        'TOP': [(0.0, 0.80), (0.012, 1.00), (0.03, 1.28), (0.06, 1.50), (0.085, 1.58), (0.10, 1.59), (0.30, 1.66),
                (0.50, 1.70), (0.56, 1.695), (0.585, 1.68), (0.65, 1.50), (0.725, 1.26), (0.78, 1.225), (0.88, 1.205),
                (0.95, 1.18), (0.982, 1.12), (1.0, 0.96)],
        'BOTTOM': [(0.0, 0.45), (0.04, 0.32), (0.12, 0.22), (0.20, 0.20), (0.82, 0.20), (0.92, 0.24), (0.975, 0.34), (1.0, 0.44)],
        'BELT': [(0.0, 1.10), (0.08, 1.26), (0.20, 1.22), (0.30, 1.19), (0.55, 1.17), (0.72, 1.18), (0.85, 1.19), (1.0, 1.12)],
        'PLAN': [(0.0, 0.88), (0.015, 0.93), (0.05, 0.955), (0.14, 0.96), (0.84, 0.96), (0.94, 0.95), (0.982, 0.92), (1.0, 0.84)],
        'WS': (0.725, 0.585), 'RG': (0.035, 0.10),
        'FRONT_WIN': (0.53, 0.705), 'REAR_WIN': (0.305, 0.505), 'QUARTER_WIN': (0.17, 0.28), 'B_PILLAR': (0.505, 0.53),
        'haunch': 0.012, 'front_dz': 0.36, 'rear_dz': 0.25, 'cabin_dz': 0.25,
        'door_top': 1.15, 'sill': 0.36, 'b_split_x': 0.08, 'handle_z': 1.09, 'mirror_dz': 0.22, 'mirror_dy': 0.02,
        'skirt': (0.20, 0.40), 'arch_lip': ('trim', 0.03, 0.05), 'trunk_gap_x': None,
        'roof_rails': True, 'exhaust': False, 'skid_key': 'chrome', 'cabin': 'suv', 'tailgate': True,
    },
    'w1': {
        'P': {'length': 4.82, 'width': 1.88, 'height': 1.47, 'wheelbase': 2.88, 'track': 1.60,
              'front_overhang': 0.96, 'rim_in': 19, 'tyre_w': 0.245, 'tyre_ratio': 0.40},
        # Wagon: the S1 nose, a long flat roof and a near-vertical tailgate
        'TOP': [(0.0, 0.62), (0.012, 0.80), (0.03, 1.08), (0.06, 1.33), (0.085, 1.42), (0.10, 1.44), (0.30, 1.465),
                (0.46, 1.47), (0.54, 1.455), (0.585, 1.42), (0.65, 1.21), (0.715, 1.00), (0.76, 0.935),
                (0.86, 0.855), (0.94, 0.79), (0.972, 0.74), (0.988, 0.705), (1.0, 0.60)],
        'BOTTOM': [(0.0, 0.30), (0.03, 0.215), (0.10, 0.16), (0.20, 0.135), (0.82, 0.135), (0.92, 0.16), (0.975, 0.215), (1.0, 0.30)],
        'BELT': [(0.0, 0.86), (0.08, 0.93), (0.30, 0.935), (0.55, 0.945), (0.72, 0.945), (0.85, 0.90), (1.0, 0.78)],
        'PLAN': [(0.0, 0.86), (0.012, 0.90), (0.045, 0.925), (0.14, 0.94), (0.84, 0.94), (0.94, 0.925), (0.982, 0.88), (1.0, 0.78)],
        'WS': (0.715, 0.585), 'RG': (0.035, 0.10),
        'FRONT_WIN': (0.522, 0.69), 'REAR_WIN': (0.285, 0.482), 'QUARTER_WIN': (0.125, 0.265), 'B_PILLAR': (0.482, 0.522),
        'haunch': 0.012, 'front_dz': 0.0, 'rear_dz': 0.0, 'cabin_dz': -0.04,
        'door_top': 0.935, 'sill': 0.30, 'b_split_x': 0.03, 'handle_z': 0.87, 'mirror_dz': 0.0, 'mirror_dy': 0.0,
        'skirt': (0.15, 0.235), 'arch_lip': ('paint', 0.011, 0.041), 'trunk_gap_x': None,
        'roof_rails': True, 'exhaust': True, 'skid_key': 'grille', 'cabin': 'suv', 'tailgate': True,
        'tailgate_z': {'gap': (0.80, 1.36), 'garnish': 0.69, 'brake': 1.39, 'wiper': 1.12, 'badge': 0.745},
    },
    'h1': {
        'P': {'length': 4.30, 'width': 1.80, 'height': 1.48, 'wheelbase': 2.64, 'track': 1.55,
              'front_overhang': 0.88, 'rim_in': 18, 'tyre_w': 0.225, 'tyre_ratio': 0.45},
        # Hatchback: the S1 face on a short hood, a high roof to the rear axle, a steep hatch, a short tail
        'TOP': [(0.0, 0.64), (0.012, 0.84), (0.03, 0.97), (0.06, 1.02), (0.085, 1.07), (0.105, 1.20), (0.125, 1.33),
                (0.14, 1.40), (0.155, 1.435), (0.18, 1.452), (0.30, 1.475), (0.45, 1.48), (0.53, 1.47), (0.588, 1.43),
                (0.663, 1.21), (0.734, 1.00), (0.779, 0.925), (0.856, 0.855), (0.938, 0.79), (0.971, 0.74),
                (0.988, 0.705), (1.0, 0.60)],
        'BOTTOM': [(0.0, 0.30), (0.03, 0.215), (0.10, 0.16), (0.20, 0.14), (0.82, 0.14), (0.92, 0.16), (0.975, 0.215), (1.0, 0.30)],
        'BELT': [(0.0, 0.84), (0.08, 0.93), (0.30, 0.935), (0.55, 0.945), (0.70, 0.945), (0.85, 0.90), (1.0, 0.78)],
        'PLAN': [(0.0, 0.80), (0.012, 0.855), (0.045, 0.885), (0.14, 0.90), (0.84, 0.90), (0.94, 0.885), (0.982, 0.845), (1.0, 0.75)],
        'WS': (0.734, 0.588), 'RG': (0.085, 0.15),
        'FRONT_WIN': (0.483, 0.706), 'REAR_WIN': (0.175, 0.438), 'QUARTER_WIN': None, 'B_PILLAR': (0.438, 0.483),
        'haunch': 0.02, 'front_dz': 0.0, 'rear_dz': 0.0, 'cabin_dz': 0.0, 'dx': -0.15, 'mirror_dx': -0.03, 'hood_x': 1.006,
        'door_top': 0.935, 'sill': 0.30, 'b_split_x': 0.03, 'handle_z': 0.87, 'mirror_dz': 0.0, 'mirror_dy': -0.04,
        'skirt': (0.15, 0.235), 'arch_lip': ('paint', 0.011, 0.041), 'trunk_gap_x': None,
        'roof_rails': False, 'exhaust': True, 'skid_key': 'grille', 'cabin': 'sedan', 'tailgate': True,
        'tailgate_z': {'gap': (0.80, 1.06), 'gap_y': 0.68, 'garnish': 0.69, 'brake': 1.44, 'wiper': 1.22, 'badge': 0.745},
    },
    'v1': {
        'P': {'length': 5.15, 'width': 1.99, 'height': 1.78, 'wheelbase': 3.03, 'track': 1.72,
              'front_overhang': 0.95, 'rim_in': 18, 'tyre_w': 0.235, 'tyre_ratio': 0.60},
        # Minivan: a short sloping hood, a long raked windshield, a flat roof and an upright tailgate
        'TOP': [(0.0, 0.70), (0.012, 0.92), (0.03, 1.22), (0.055, 1.55), (0.075, 1.70), (0.095, 1.755), (0.13, 1.775),
                (0.30, 1.78), (0.50, 1.78), (0.553, 1.775), (0.621, 1.745), (0.68, 1.63), (0.748, 1.42), (0.8155, 1.20),
                (0.874, 1.17), (0.932, 1.14), (0.977, 1.10), (0.990, 1.06), (1.0, 0.98)],
        'BOTTOM': [(0.0, 0.42), (0.04, 0.30), (0.12, 0.20), (0.20, 0.17), (0.82, 0.17), (0.92, 0.22), (0.975, 0.32), (1.0, 0.42)],
        'BELT': [(0.0, 1.06), (0.08, 1.12), (0.30, 1.10), (0.55, 1.08), (0.72, 1.10), (0.82, 1.16), (1.0, 1.06)],
        'PLAN': [(0.0, 0.90), (0.015, 0.95), (0.05, 0.985), (0.14, 0.995), (0.84, 0.995), (0.94, 0.98), (0.982, 0.94), (1.0, 0.86)],
        'WS': (0.8155, 0.621), 'RG': (0.035, 0.085),
        'FRONT_WIN': (0.52, 0.70), 'REAR_WIN': (0.27, 0.49), 'QUARTER_WIN': (0.10, 0.255), 'B_PILLAR': (0.49, 0.52),
        'haunch': 0.008, 'front_dz': 0.28, 'rear_dz': 0.15, 'cabin_dz': 0.13,
        'dx': 0.2, 'mirror_dx': 0.575, 'hood_x': 1.62,
        'door_top': 1.10, 'sill': 0.40, 'b_split_x': -0.17, 'handle_z': 1.03, 'mirror_dz': 0.22, 'mirror_dy': 0.055,
        'skirt': (0.20, 0.36), 'arch_lip': ('trim', 0.03, 0.05), 'trunk_gap_x': None,
        'roof_rails': True, 'exhaust': False, 'skid_key': 'chrome', 'cabin': 'suv', 'tailgate': True,
        'tailgate_z': {'gap': (0.95, 1.70), 'gap_y': 0.80, 'garnish': 0.83, 'brake': 1.74, 'wiper': 1.45, 'badge': 0.91},
    },
    'p1': {
        'P': {'length': 5.80, 'width': 2.00, 'height': 1.89, 'wheelbase': 3.65, 'track': 1.72,
              'front_overhang': 0.95, 'rim_in': 20, 'tyre_w': 0.275, 'tyre_ratio': 0.60},
        # Crew-cab pickup: a long flat hood, an upright cab and an open bed cut into the rear deck
        'TOP': [(0.0, 1.20), (0.008, 1.29), (0.02, 1.31), (0.10, 1.31), (0.31, 1.31), (0.326, 1.33), (0.330, 1.45),
                (0.334, 1.62), (0.338, 1.76), (0.344, 1.85), (0.36, 1.885), (0.45, 1.89), (0.58, 1.885), (0.66, 1.84),
                (0.69, 1.80), (0.72, 1.56), (0.75, 1.33), (0.80, 1.31), (0.88, 1.29), (0.94, 1.27), (0.979, 1.23),
                (0.991, 1.17), (1.0, 1.06)],
        'BOTTOM': [(0.0, 0.55), (0.03, 0.45), (0.10, 0.36), (0.20, 0.33), (0.82, 0.33), (0.92, 0.38), (0.975, 0.46), (1.0, 0.55)],
        'BELT': [(0.0, 1.28), (0.30, 1.30), (0.36, 1.30), (0.55, 1.30), (0.70, 1.31), (0.85, 1.29), (1.0, 1.20)],
        'PLAN': [(0.0, 0.96), (0.01, 0.99), (0.04, 1.0), (0.96, 1.0), (0.985, 0.97), (1.0, 0.90)],
        'WS': (0.75, 0.69), 'RG': (0.3315, 0.3375),
        'FRONT_WIN': (0.5793, 0.685), 'REAR_WIN': (0.348, 0.5689), 'QUARTER_WIN': None, 'B_PILLAR': (0.5689, 0.5793),
        'haunch': 0.0, 'front_dz': 0.43, 'rear_dz': 0.40, 'cabin_dz': 0.30,
        'dx': 0.50, 'mirror_dx': 0.40, 'hood_x': 1.45, 'cabin_dx': 0.46, 'rear_door_x': -0.90,
        'door_top': 1.30, 'sill': 0.52, 'b_split_x': -0.10, 'handle_z': 1.22, 'mirror_dz': 0.39, 'mirror_dy': 0.07,
        'skirt': (0.36, 0.50), 'arch_lip': ('trim', 0.035, 0.06), 'trunk_gap_x': None,
        'roof_rails': False, 'exhaust': False, 'skid_key': 'chrome', 'cabin': 'suv', 'cargo': False, 'tailgate': True,
        'tailgate_z': {'gap': (0.62, 1.18), 'gap_y': 0.93, 'garnish': 1.10, 'brake': 1.84, 'wiper': None, 'badge': 0.90},
        'bed': (0.02, 0.325, 0.92),
        'extra_stations': (0.326, 0.328, 0.330, 0.332, 0.334, 0.336, 0.338, 0.341, 0.344),
    },
}

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
DESIGN_NAME = ARGS[0] if len(ARGS) > 1 else 's1'
OUT = ARGS[-1] if ARGS else 'car.glb'
D = DESIGNS[DESIGN_NAME]
P = D['P']
L, W, H = P['length'], P['width'], P['height']
HL, HW = L / 2, W / 2
RIM_R = P['rim_in'] * 0.0254 / 2
TYRE_R = RIM_R + P['tyre_w'] * P['tyre_ratio']
FRONT_X = HL - P['front_overhang']
REAR_X = FRONT_X - P['wheelbase']
AXLES = [FRONT_X, REAR_X]
SIDE_Y = P['track'] / 2 + 0.025
TOP, BOTTOM, BELT, PLAN = D['TOP'], D['BOTTOM'], D['BELT'], D['PLAN']
WS0, WS1 = D['WS']
RG0, RG1 = D['RG']
FRONT_WIN, REAR_WIN, QUARTER_WIN, B_PILLAR = D['FRONT_WIN'], D['REAR_WIN'], D['QUARTER_WIN'], D['B_PILLAR']
WINDOWS = [w for w in (FRONT_WIN, REAR_WIN, QUARTER_WIN) if w]
FZ, RZ, CZ = D['front_dz'], D['rear_dz'], D['cabin_dz']
# Moves the door, mirror, hood and cabin details along x, for bodies whose front axle is not the sedan's
DX = D.get('dx', 0.0)
# The mirrors and the hood's rear shut line follow the windshield base, which can move apart from the doors
MIRROR_DX = D.get('mirror_dx', DX)
HOOD_X = D.get('hood_x', DX + 1.04)
CABIN_DX = D.get('cabin_dx', DX)

# Cage points per half section, bottom centre to roof centre. Subdivision smooths the panels;
# creased edges along these indices keep the feature lines sharp.
ROCKER, SHOULDER, BELT_I, ROOF_EDGE = 4, 8, 10, 12
CREASES = {2: 0.7, ROCKER: 0.85, 5: 0.75, SHOULDER: 1.0, BELT_I: 0.9, ROOF_EDGE: 0.55}


def u_to_x(u):
    return -HL + u * L


def interp(points, u):
    """Cubic Hermite through (u, value) points."""
    if u <= points[0][0]:
        return points[0][1]
    if u >= points[-1][0]:
        return points[-1][1]
    for i in range(len(points) - 1):
        u0, v0 = points[i]
        u1, v1 = points[i + 1]
        if u0 <= u <= u1:
            t = (u - u0) / (u1 - u0)
            p0 = points[i - 1][1] if i > 0 else v0
            p3 = points[i + 2][1] if i + 2 < len(points) else v1
            m0, m1 = (v1 - p0) * 0.5, (p3 - v0) * 0.5
            t2, t3 = t * t, t * t * t
            return (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * v1 + (t3 - t2) * m1
    return points[-1][1]


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def haunch(u):
    """Extra half width over the rear wheels: a sporty hip."""
    rear = (REAR_X + HL) / L
    return D['haunch'] * math.exp(-((u - rear) / 0.09) ** 2)


def cage_section(u):
    ym = interp(PLAN, u) + haunch(u)
    zt, zb, zbelt = interp(TOP, u), interp(BOTTOM, u), interp(BELT, u)
    g = smoothstep(0.02, 0.16, zt - zbelt)
    zs = min(zbelt, zt - 0.03)
    zm = zb + 0.45 * (zs - zb)
    pts = [(0.0, zb), (0.62 * ym, zb), (0.93 * ym, zb + 0.012), (0.972 * ym, zb + 0.075), (0.982 * ym, zb + 0.125),
           (0.982 * ym, zb + 0.25), (ym, zm), (0.996 * ym, zs - 0.09), (0.986 * ym, zs - 0.03), (0.955 * ym, zs)]
    gh = [(0.92 * ym, zbelt + 0.01), (0.82 * ym, zbelt + 0.5 * (zt - zbelt)), (0.72 * ym, zt - 0.06),
          (0.42 * ym, zt - 0.012), (0.0, zt)]
    deck = [(0.88 * ym, zt - 0.02), (0.78 * ym, zt - 0.012), (0.62 * ym, zt - 0.006), (0.32 * ym, zt - 0.001), (0.0, zt)]
    for a, b in zip(gh, deck):
        pts.append((b[0] + (a[0] - b[0]) * g, b[1] + (a[1] - b[1]) * g))
    return pts, g


def stations():
    """Section positions: dense at the ends, and exactly on every glass and pillar boundary."""
    us = {round(0.5 - 0.5 * math.cos(math.pi * i / 56), 5) for i in range(57)}
    us |= {WS0, WS1, RG0, RG1, *B_PILLAR, *(b for w in WINDOWS for b in w), *D.get('extra_stations', ())}
    return sorted(us)


def face_material(u, row, g):
    """0 paint, 1 blackout, 2 glass, from the face's place along the car and its row on the section."""
    if g < 0.6 or row < BELT_I:
        return 0
    in_ws = WS1 <= u <= WS0
    in_rg = RG0 <= u <= RG1
    if row >= ROOF_EDGE:
        return 2 if (in_ws or in_rg) else 0
    if any(w[0] <= u <= w[1] for w in WINDOWS):
        return 2
    if B_PILLAR[0] <= u <= B_PILLAR[1] or in_ws:
        return 1
    # Gloss-black C pillar between the rear glass and the rear side window: a floating roof
    if RG0 <= u < REAR_WIN[0]:
        return 1
    return 0


# ---------------------------------------------------------------- materials
# Start from an empty scene before any datablock is created
bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, metal=0.0, rough=0.5, coat=0.0, emit=None, double=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = not double
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    inputs = {'Base Color': (*color, 1), 'Metallic': metal, 'Roughness': rough, 'Coat Weight': coat, 'Coat Roughness': 0.03}
    if emit:
        inputs['Emission Color'] = (*emit, 1)
        inputs['Emission Strength'] = 0.6
    for k, v in inputs.items():
        if k in bsdf.inputs:
            bsdf.inputs[k].default_value = v
    return m


MAT = {
    'paint': material('paint', (0.03, 0.09, 0.22), 0.5, 0.32, 1.0, double=True),
    'trim': material('blackout', (0.015, 0.015, 0.017), 0.0, 0.35, 0.6),
    'glass': material('glass', (0.02, 0.025, 0.03), 0.0, 0.04),
    'liner': material('wheel_liner', (0.02, 0.02, 0.02), 0.0, 0.9),
    'tyre': material('tyre', (0.03, 0.03, 0.03), 0.0, 0.88),
    'rim': material('rim', (0.13, 0.13, 0.14), 1.0, 0.3),
    'disc': material('brake_disc', (0.35, 0.35, 0.36), 1.0, 0.45),
    'caliper': material('caliper', (0.08, 0.08, 0.09), 0.3, 0.4, 0.5),
    'head': material('headlight', (0.9, 0.92, 0.95), 0.0, 0.08, emit=(0.9, 0.95, 1.0)),
    'head_housing': material('lamp_housing', (0.02, 0.02, 0.025), 0.6, 0.25),
    'lens': material('lamp_lens', (0.9, 0.9, 0.92), 0.0, 0.02),
    'cell': material('grille_cell', (0.02, 0.02, 0.022), 0.6, 0.28),
    # Interior red accent: not 'taillight', so the studio never treats it as a lamp
    'accent': material('accent_red', (0.45, 0.02, 0.03), 0.0, 0.5),
    'tail': material('taillight', (0.45, 0.01, 0.015), 0.0, 0.12, emit=(0.6, 0.0, 0.0)),
    'grille': material('grille', (0.012, 0.012, 0.014), 0.2, 0.45),
    'chrome': material('chrome', (0.8, 0.8, 0.82), 1.0, 0.08),
    'gap': material('panel_gap', (0.005, 0.005, 0.006), 0.0, 0.95),
    'plate': material('plate', (0.85, 0.85, 0.82), 0.0, 0.5),
    'interior': material('interior', (0.045, 0.045, 0.048), 0.0, 0.8, double=True),
    'seat': material('seat_leather', (0.035, 0.033, 0.032), 0.0, 0.6),
    'dash': material('dashboard', (0.03, 0.03, 0.032), 0.0, 0.7),
    'screen': material('screen', (0.01, 0.015, 0.03), 0.0, 0.1, emit=(0.05, 0.1, 0.2)),
}


def add_object(name, mesh):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def use_materials(mesh, keys):
    for k in keys:
        mesh.materials.append(MAT[k])


def smooth(mesh):
    for p in mesh.polygons:
        p.use_smooth = True


def evaluated_copy(obj):
    """Applies the object's modifiers into a new mesh and drops the modifiers."""
    dg = bpy.context.evaluated_depsgraph_get()
    final = bpy.data.meshes.new_from_object(obj.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    obj.modifiers.clear()
    old = obj.data
    obj.data = final
    bpy.data.meshes.remove(old)
    return final


# ---------------------------------------------------------------- body shell
def build_body():
    bm = bmesh.new()
    crease = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
    us = stations()
    rings, gs = [], []
    for u in us:
        half, g = cage_section(u)
        ring = half + [(-y, z) for (y, z) in reversed(half[1:-1])]
        rings.append([bm.verts.new((u_to_x(u), y, z)) for (y, z) in ring])
        gs.append(g)
    n = len(half)
    m = len(rings[0])

    def row_of(j):
        return j if j < n else 2 * n - 2 - j

    for i in range(len(us) - 1):
        u_mid = (us[i] + us[i + 1]) / 2
        g = (gs[i] + gs[i + 1]) / 2
        for j in range(m):
            k = (j + 1) % m
            f = bm.faces.new((rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]))
            f.material_index = face_material(u_mid, min(row_of(j), row_of(k)), g)
    for i in range(len(us) - 1):
        for j in range(m):
            value = CREASES.get(row_of(j))
            e = bm.edges.get((rings[i][j], rings[i + 1][j])) if value else None
            if e:
                e[crease] = value
    # Ends: one inset ring, then an n-gon cap that subdivision rounds into a fascia
    for sign, ring in ((-1, rings[0]), (1, rings[-1])):
        cx = ring[0].co.x
        cz = sum(v.co.z for v in ring) / m
        prev = ring
        for dx, scale in ((0.012, 0.97), (0.02, 0.90)):
            inner = [bm.verts.new((cx + sign * dx, v.co.y * scale, cz + (v.co.z - cz) * scale)) for v in ring]
            for j in range(m):
                k = (j + 1) % m
                bm.faces.new((prev[j], prev[k], inner[k], inner[j]) if sign > 0 else (prev[j], inner[j], inner[k], prev[k]))
            prev = inner
        bm.faces.new(prev if sign > 0 else list(reversed(prev)))
        for j in range(m):
            e = bm.edges.get((ring[j], ring[(j + 1) % m]))
            if e:
                e[crease] = 0.7
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # recalc_face_normals guesses from one face; a closed shell must have positive volume
    if bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new('body')
    bm.to_mesh(mesh)
    bm.free()
    use_materials(mesh, ['paint', 'trim', 'glass'])
    smooth(mesh)
    body = add_object('body', mesh)
    cutters = []
    for x in AXLES:
        for side in (1, -1):
            bm2 = bmesh.new()
            bmesh.ops.create_cone(bm2, cap_ends=True, segments=64, radius1=TYRE_R + 0.028, radius2=TYRE_R + 0.028, depth=0.62)
            cm = bpy.data.meshes.new('arch')
            bm2.to_mesh(cm)
            bm2.free()
            cm.materials.append(MAT['liner'])
            c = add_object('arch', cm)
            c.rotation_euler = (math.pi / 2, 0, 0)
            c.location = (x, side * (HW + 0.06), TYRE_R + 0.01)
            cutters.append(c)
    if D.get('bed'):
        u0, u1, floor = D['bed']
        x0, x1 = u_to_x(u0), u_to_x(u1)
        half = min(interp(PLAN, u) for u in (u0, u1)) - D.get('bed_wall', 0.07)
        bm2 = bmesh.new()
        box(bm2, ((x0 + x1) / 2, 0, floor + 1.0), (x1 - x0, 2 * half, 2.0))
        cm = bpy.data.meshes.new('bed')
        bm2.to_mesh(cm)
        bm2.free()
        cm.materials.append(MAT['liner'])
        cutters.append(add_object('bed', cm))
    sub = body.modifiers.new('sub', 'SUBSURF')
    sub.levels = sub.render_levels = 2
    for c in cutters:
        b = body.modifiers.new('arch', 'BOOLEAN')
        b.operation = 'DIFFERENCE'
        b.object = c
        # EXACT keeps the cutters' outside parts on this kind of loft; MANIFOLD cuts it cleanly
        b.solver = 'MANIFOLD'
        # Keep the cutter's material on the wheel-well walls instead of the body's first slot
        b.material_mode = 'TRANSFER'
    final = evaluated_copy(body)
    for c in cutters:
        bpy.data.objects.remove(c)
    smooth(final)
    return body


# ---------------------------------------------------------------- surface details by ray casting
def body_bvh(body):
    return BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())


def surface_patch(bvh, name, key, axis, rows_ab, offset=0.004):
    """Quad patch conforming to the body. axis: (origin builder, direction); rows_ab: rows of (a, b)."""
    origin_of, direction = axis
    bm = bmesh.new()
    verts = []
    for row in rows_ab:
        line = []
        for a, b in row:
            hit = bvh.ray_cast(origin_of(a, b), direction)
            line.append(bm.verts.new(hit[0] + hit[1] * offset) if hit[0] is not None else None)
        verts.append(line)
    for i in range(len(verts) - 1):
        for j in range(len(verts[i]) - 1):
            q = (verts[i][j], verts[i][j + 1], verts[i + 1][j + 1], verts[i + 1][j])
            if all(v is not None for v in q):
                bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    use_materials(mesh, [key])
    smooth(mesh)
    return add_object(name, mesh)


def grid(a0, a1, b0, b1, na, nb):
    return [[(a0 + (a1 - a0) * i / (na - 1), b0 + (b1 - b0) * j / (nb - 1)) for j in range(nb)] for i in range(na)]


FRONT = (lambda a, b: Vector((HL + 1.0, a, b)), Vector((-1, 0, 0)))
REAR = (lambda a, b: Vector((-HL - 1.0, a, b)), Vector((1, 0, 0)))
LEFT = (lambda a, b: Vector((a, HW + 1.0, b)), Vector((0, -1, 0)))
RIGHT = (lambda a, b: Vector((a, -HW - 1.0, b)), Vector((0, 1, 0)))
TOPD = (lambda a, b: Vector((a, b, H + 1.0)), Vector((0, 0, -1)))


def orient(obj, point, normal, lift):
    obj.location = point + normal * lift
    obj.rotation_euler = Vector((0, 0, 1)).rotation_difference(normal).to_euler()


def tube(name, key, points, radius):
    """A round tube through points, for LED light guides."""
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(points):
        t = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        a = t.orthogonal().normalized()
        b = t.cross(a)
        rings.append([bm.verts.new(p + (a * math.cos(2 * math.pi * k / 8) + b * math.sin(2 * math.pi * k / 8)) * radius) for k in range(8)])
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(8):
            bm.faces.new((r0[k], r0[(k + 1) % 8], r1[(k + 1) % 8], r1[k]))
    return mesh_from(bm, name, key)


def hit_point(bvh, axis, a, b, offset):
    origin_of, direction = axis
    hit = bvh.ray_cast(origin_of(a, b), direction)
    return (hit[0] + hit[1] * offset, hit[1]) if hit[0] is not None else (None, None)


def headlight(bvh, side):
    """Dark housing, two projector bowls with lenses, an L-shaped LED guide, and a clear cover."""
    y0, y1 = side * 0.44, side * 0.83
    surface_patch(bvh, 'lamp_housing', 'head_housing', FRONT, grid(y0, y1, 0.655 + FZ, 0.728 + FZ, 16, 7), 0.003)
    for y in (side * 0.60, side * 0.73):
        p, n = hit_point(bvh, FRONT, y, 0.688 + FZ, 0.006)
        if p is None:
            continue
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=10, radius=0.03)
        bmesh.ops.scale(bm, vec=(1, 1, 0.45), verts=bm.verts)
        orient(mesh_from(bm, 'projector', 'chrome'), p, n, 0.0)
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.019, radius2=0.017, depth=0.008)
        orient(mesh_from(bm, 'projector_lens', 'head'), p, n, 0.012)
    path = []
    for i in range(18):
        p, _ = hit_point(bvh, FRONT, y0 + (y1 - y0) * i / 17, 0.719 + FZ, 0.008)
        if p is not None:
            path.append(p)
    for i in range(1, 7):
        p, _ = hit_point(bvh, FRONT, y1 - side * 0.01, 0.719 + FZ - 0.055 * i / 6, 0.008)
        if p is not None:
            path.append(p)
    if len(path) > 2:
        tube('drl', 'head', path, 0.0055)
    surface_patch(bvh, 'lamp_lens', 'lens', FRONT, grid(y0 - side * 0.01, y1, 0.65 + FZ, 0.733 + FZ, 16, 7), 0.012)


def taillight(bvh, side):
    """Dark housing with a C-shaped LED guide, under a clear cover."""
    y0, y1 = side * 0.30, side * 0.91
    surface_patch(bvh, 'tail_housing', 'head_housing', REAR, grid(y0, y1, 0.80 + RZ, 0.875 + RZ, 16, 6), 0.003)
    surface_patch(bvh, 'tail_glow', 'tail', REAR, grid(side * 0.62, side * 0.88, 0.815 + RZ, 0.835 + RZ, 10, 2), 0.005)
    path = []
    for i in range(8):
        p, _ = hit_point(bvh, REAR, y1 - side * 0.015, 0.81 + RZ + 0.06 * i / 7, 0.008)
        if p is not None:
            path.append(p)
    if len(path) > 2:
        tube('tail_c', 'tail', path, 0.006)
    surface_patch(bvh, 'tail_lens', 'lens', REAR, grid(y0, y1 + side * 0.01, 0.795 + RZ, 0.88 + RZ, 16, 6), 0.018)


def front_coupe(bvh):
    """Coupe face: a clean nose with a badge, a full-width LED bar, quad-LED corner lamps under clear
    covers, a big lower intake with horizontal slats, and vertical air curtains at the corners."""
    bar = [p for p, _ in (hit_point(bvh, FRONT, -0.80 + 1.60 * i / 47, 0.712 + FZ, 0.008) for i in range(48)) if p is not None]
    tube('drl_bar', 'head', bar, 0.005)
    for side in (1, -1):
        y0, y1 = side * 0.60, side * 0.82
        surface_patch(bvh, 'lamp_housing', 'head_housing', FRONT, grid(y0, y1, 0.655 + FZ, 0.700 + FZ, 12, 5), 0.003)
        for y in (0.64, 0.69, 0.74, 0.79):
            p, n = hit_point(bvh, FRONT, side * y, 0.678 + FZ, 0.008)
            if p is not None:
                bm = bmesh.new()
                box(bm, (0, 0, 0), (0.032, 0.022, 0.012))
                orient(mesh_from(bm, 'led_unit', 'head', bevel=0.003), p, n, 0.0)
        surface_patch(bvh, 'lamp_lens', 'lens', FRONT, grid(y0, y1, 0.65 + FZ, 0.705 + FZ, 12, 5), 0.014)
        surface_patch(bvh, 'air_curtain', 'grille', FRONT, grid(side * 0.70, side * 0.76, 0.30 + FZ, 0.48 + FZ, 4, 8), 0.003)
    surface_patch(bvh, 'intake_back', 'grille', FRONT, grid(-0.62, 0.62, 0.26 + FZ, 0.48 + FZ, 30, 8), 0.002)
    z = 0.29
    while z < 0.47:
        surface_patch(bvh, 'intake_slat', 'cell', FRONT, grid(-0.60, 0.60, z + FZ, z + 0.008 + FZ, 30, 2), 0.007)
        z += 0.036
    surface_patch(bvh, 'intake_frame', 'chrome', FRONT, grid(-0.62, 0.62, 0.483 + FZ, 0.491 + FZ, 30, 2), 0.006)
    p, n = hit_point(bvh, FRONT, 0.0, 0.62 + FZ, 0.0)
    if p is not None:
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=0.04, radius2=0.037, depth=0.008)
        orient(mesh_from(bm, 'badge', 'chrome'), p, n, 0.008)


def honeycomb(bvh, axis, y0, y1, z0, z1, cell):
    """Hexagonal cells over a dark backing, each standing out along the surface normal."""
    surface_patch(bvh, 'grille_back', 'grille', axis, grid(y0, y1, z0, z1, 24, 8), 0.001)
    bm = bmesh.new()
    row = 0
    z = z0 + cell * 0.6
    while z < z1 - cell * 0.4:
        y = y0 + cell * (0.6 if row % 2 else 1.1)
        while y < y1 - cell * 0.5:
            p, n = hit_point(bvh, axis, y, z, 0.004)
            if p is not None:
                r = bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=cell * 0.46, radius2=cell * 0.40, depth=0.012)
                rot = Vector((0, 0, 1)).rotation_difference(n).to_matrix()
                bmesh.ops.rotate(bm, verts=r['verts'], cent=(0, 0, 0), matrix=rot)
                bmesh.ops.translate(bm, vec=p, verts=r['verts'])
            y += cell
        z += cell * 0.87
        row += 1
    mesh_from(bm, 'grille_cells', 'cell')


def gap_path(bvh, origin, pts, width=0.006):
    """A thin shut line along a path of (x, z) points on the body side."""
    rows = []
    for i, (x, z) in enumerate(pts):
        (xa, za), (xb, zb) = pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)]
        tx, tz = xb - xa, zb - za
        n = math.hypot(tx, tz) or 1
        nx, nz = -tz / n * width / 2, tx / n * width / 2
        rows.append([(x - nx, z - nz), (x + nx, z + nz)])
    surface_patch(bvh, 'gap', 'gap', origin, rows, 0.0015)


def door_lines():
    """Front door (raked leading edge), B pillar split, rear door wrapping the rear arch, sill line."""
    top, sill = D['door_top'], D['sill']
    if D.get('doors', 4) == 2:
        # One long door: raked leading edge, a near-vertical trailing edge ahead of the rear arch
        steps = [i / 15 for i in range(16)]
        return [[(DX + 0.985 + 0.05 * (1 - t), sill + (top - sill) * t) for t in steps],
                [(-0.26 + 0.04 * t, sill + (top - sill) * t) for t in steps],
                [(-0.26 + (1.03 + 0.26) * t, sill) for t in [i / 23 for i in range(24)]]]
    lines = [[(DX + 0.985 + 0.05 * (1 - t), sill + (top - sill) * t) for t in [i / 15 for i in range(16)]],
             [(DX + D['b_split_x'] + 0.03 * (1 - t), sill + (top - sill) * t) for t in [i / 15 for i in range(16)]]]
    if D.get('rear_door_x') is not None:
        # Rear door ending at a straight edge, as on a pickup cab
        x = D['rear_door_x']
        lines.append([(x, sill + (top - sill) * t) for t in [i / 15 for i in range(16)]])
        lines.append([(x + (DX + 1.03 - x) * t, sill) for t in [i / 23 for i in range(24)]])
        return lines
    cx, cz, r = REAR_X, TYRE_R + 0.01, TYRE_R + 0.10
    x_edge = REAR_X + r * math.cos(math.radians(35))
    rear = [(x_edge, top - (top - (cz + r * math.sin(math.radians(35)))) * t) for t in [i / 10 for i in range(11)]]
    rear += [(cx + r * math.cos(math.radians(a)), cz + r * math.sin(math.radians(a))) for a in range(35, -6, -5)]
    lines.append(rear)
    lines.append([(rear[-1][0] + (DX + 1.03 - rear[-1][0]) * t, sill) for t in [i / 23 for i in range(24)]])
    return lines


def details(body):
    bvh = body_bvh(body)
    for side in (1, -1):
        if D.get('front') != 'coupe':
            headlight(bvh, side)
        taillight(bvh, side)
        origin = LEFT if side > 0 else RIGHT
        for path in door_lines():
            gap_path(bvh, origin, path)
        for x in (h + DX for h in D.get('handles_x', (0.60, -0.42))):
            surface_patch(bvh, 'handle', 'chrome', origin, grid(x - 0.08, x + 0.08, D['handle_z'], D['handle_z'] + 0.02, 6, 3), 0.008)
        if D.get('front') != 'coupe':
            surface_patch(bvh, 'intake', 'grille', FRONT, grid(side * 0.50, side * 0.78, 0.30 + FZ, 0.42 + FZ, 8, 5), 0.003)
    bar = [p for p, _ in (hit_point(bvh, REAR, -0.88 + 1.76 * i / 47, 0.852 + RZ, 0.008) for i in range(48)) if p is not None]
    tube('tail_led', 'tail', bar, 0.006)
    if D.get('front') == 'coupe':
        front_coupe(bvh)
    else:
        honeycomb(bvh, FRONT, -0.44, 0.44, 0.575 + FZ, 0.69 + FZ, 0.032)
        honeycomb(bvh, FRONT, -0.48, 0.48, 0.30 + FZ, 0.465 + FZ, 0.036)
        for z in (0.568 + FZ, 0.697 + FZ):
            surface_patch(bvh, 'grille_frame', 'chrome', FRONT, grid(-0.45, 0.45, z - 0.004, z + 0.004, 30, 2), 0.006)
    surface_patch(bvh, 'plate_f', 'plate', FRONT, grid(-0.24, 0.24, 0.33 + FZ, 0.43 + FZ, 6, 3), 0.016)
    surface_patch(bvh, 'plate_r', 'plate', REAR, grid(-0.26, 0.26, 0.56 + RZ, 0.665 + RZ, 6, 3), 0.008)
    surface_patch(bvh, 'gap', 'gap', FRONT, grid(-0.82, 0.82, 0.735 + FZ, 0.741 + FZ, 40, 2), 0.0015)
    surface_patch(bvh, 'splitter', D['skid_key'], FRONT, grid(-0.80, 0.80, 0.18 + FZ, 0.24 + FZ, 30, 3), 0.004)
    surface_patch(bvh, 'gap', 'gap', REAR, grid(-0.86, 0.86, 0.80 + RZ, 0.806 + RZ, 40, 2), 0.0015)
    surface_patch(bvh, 'diffuser', D['skid_key'], REAR, grid(-0.72, 0.72, 0.31 + RZ, 0.41 + RZ, 28, 4), 0.004)
    for y in ((-0.52, 0.52) if D['exhaust'] else ()):
        p, n = hit_point(bvh, REAR, y, 0.36 + RZ, 0.0)
        if p is not None:
            bm = bmesh.new()
            box(bm, (0, 0, 0), (0.17, 0.07, 0.06))
            tip = mesh_from(bm, 'exhaust', 'chrome', bevel=0.012)
            tip.location = p + n * 0.02
            bm = bmesh.new()
            box(bm, (0, 0, 0), (0.18, 0.055, 0.045))
            inner = mesh_from(bm, 'exhaust_inner', 'gap')
            inner.location = p + n * 0.032
    for y in (-0.80, 0.80):
        surface_patch(bvh, 'reflector', 'tail', REAR, grid(y - 0.06, y + 0.06, 0.44 + RZ, 0.46 + RZ, 4, 2), 0.004)
    surface_patch(bvh, 'gap', 'gap', TOPD, grid(HOOD_X, HOOD_X + 0.006, -0.86, 0.86, 2, 30), 0.0015)
    if D['trunk_gap_x'] is not None:
        x = D['trunk_gap_x']
        surface_patch(bvh, 'gap', 'gap', TOPD, grid(x, x + 0.006, -0.84, 0.84, 2, 30), 0.0015)
    for side in (1, -1):
        surface_patch(bvh, 'gap', 'gap', TOPD, grid(HOOD_X, 2.2, side * 0.82, side * 0.826, 20, 2), 0.0015)


def follow_strip(bvh, name, key, origin, u0, u1, z_of, width, offset, n=48):
    """A strip that follows a line on the body side whose height varies along the car."""
    rows = []
    for i in range(n):
        u = u0 + (u1 - u0) * i / (n - 1)
        z = z_of(u)
        rows.append([(u_to_x(u), z - width / 2), (u_to_x(u), z + width / 2)])
    return surface_patch(bvh, name, key, origin, rows, offset)


def window_surround(bvh):
    """Chrome along the belt and black along the roof edge, framing the side glass like a production car."""
    belt = lambda u: interp(BELT, u) + 0.018
    roof_edge = lambda u: interp(TOP, u) - 0.072
    for origin in (LEFT, RIGHT):
        follow_strip(bvh, 'belt_chrome', 'chrome', origin, WINDOWS[-1][0] - 0.01, FRONT_WIN[1] + 0.01, belt, 0.014, 0.004)
        follow_strip(bvh, 'roof_trim', 'trim', origin, WINDOWS[-1][0] - 0.01, FRONT_WIN[1] + 0.02, roof_edge, 0.03, 0.003)


def side_skirts(bvh):
    x0, x1 = REAR_X + TYRE_R + 0.06, FRONT_X - TYRE_R - 0.06
    for origin in (LEFT, RIGHT):
        surface_patch(bvh, 'side_skirt', 'trim', origin, grid(x0, x1, D['skirt'][0], D['skirt'][1], 30, 4), 0.003)


def arch_lips(bvh):
    key, radius, gap = D['arch_lip']
    r = TYRE_R + gap
    for x in AXLES:
        for origin in (LEFT, RIGHT):
            path = []
            for i in range(41):
                a = math.radians(-8 + 196 * i / 40)
                p, _ = hit_point(bvh, origin, x + r * math.cos(a), TYRE_R + 0.01 + r * math.sin(a), 0.004)
                if p is not None:
                    path.append(p)
            if len(path) > 2:
                tube('arch_lip', key, path, radius)


def tailgate(bvh):
    """Tailgate shut lines, a chrome garnish above the plate, a third brake light, a rear wiper and a badge."""
    if not D['tailgate']:
        return
    tz = {'gap': (1.06, 1.50), 'gap_y': 0.74, 'garnish': 0.93, 'brake': 1.555, 'wiper': 1.30, 'badge': 1.0,
          **D.get('tailgate_z', {})}
    for y in (-tz['gap_y'], tz['gap_y']):
        surface_patch(bvh, 'gap', 'gap', REAR, grid(y - 0.003, y + 0.003, *tz['gap'], 2, 16), 0.0015)
    surface_patch(bvh, 'tailgate_garnish', 'chrome', REAR, grid(-0.34, 0.34, tz['garnish'], tz['garnish'] + 0.02, 16, 2), 0.006)
    surface_patch(bvh, 'brake_light_high', 'tail', REAR, grid(-0.25, 0.25, tz['brake'], tz['brake'] + 0.017, 12, 2), 0.006)
    if tz['wiper'] is not None:
        surface_patch(bvh, 'rear_wiper', 'trim', REAR, grid(-0.02, 0.30, tz['wiper'], tz['wiper'] + 0.012, 10, 2), 0.012)
    p, n = hit_point(bvh, REAR, 0.0, tz['badge'], 0.0)
    if p is not None:
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=0.045, radius2=0.042, depth=0.008)
        orient(mesh_from(bm, 'badge', 'chrome'), p, n, 0.008)


def roof_rails():
    """Two black rails along the roof edges, raised on feet."""
    if not D['roof_rails']:
        return
    for side in (1, -1):
        us = [0.14 + (0.58 - 0.14) * i / 30 for i in range(31)]
        pts = [Vector((u_to_x(u), side * (0.72 * interp(PLAN, u) - 0.03), interp(TOP, u) + 0.045)) for u in us]
        tube('roof_rail', 'trim', pts, 0.014)
        bm = bmesh.new()
        for u in (0.16, 0.56):
            box(bm, (u_to_x(u), side * (0.72 * interp(PLAN, u) - 0.03), interp(TOP, u) + 0.02), (0.08, 0.03, 0.05))
        mesh_from(bm, 'rail_feet', 'trim', bevel=0.008)


def mirror(side):
    bm = bmesh.new()
    box(bm, (0, 0, 0), (0.10, 0.20, 0.105))
    housing = mesh_from(bm, 'mirror', 'paint', bevel=0.03)
    housing.location = (MIRROR_DX + 0.80, side * (1.035 + D['mirror_dy']), 1.03 + D['mirror_dz'])
    housing.rotation_euler = (0, 0, side * math.radians(-8))
    bm = bmesh.new()
    box(bm, (0, 0, 0), (0.07, 0.10, 0.035))
    arm = mesh_from(bm, 'mirror_arm', 'trim', bevel=0.01)
    arm.location = (MIRROR_DX + 0.82, side * (0.95 + D['mirror_dy']), 1.00 + D['mirror_dz'])
    bm = bmesh.new()
    box(bm, (0, 0, 0), (0.004, 0.17, 0.08))
    face = mesh_from(bm, 'mirror_glass', 'chrome', bevel=0.002)
    face.location = (MIRROR_DX + 0.748, side * (1.04 + D['mirror_dy']), 1.03 + D['mirror_dz'])
    face.rotation_euler = (0, 0, side * math.radians(-8))


# ---------------------------------------------------------------- wheels
def revolve(name, profile, segments, key):
    """Profile in (radius, y) revolved about the Y axis."""
    bm = bmesh.new()
    rings = []
    for s in range(segments):
        a = 2 * math.pi * s / segments
        rings.append([bm.verts.new((r * math.cos(a), y, r * math.sin(a))) for (r, y) in profile])
    for s in range(segments):
        t = (s + 1) % segments
        for j in range(len(profile) - 1):
            bm.faces.new((rings[s][j], rings[s][j + 1], rings[t][j + 1], rings[t][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    use_materials(mesh, [key])
    smooth(mesh)
    return mesh


def box(bm, center, size, rot=0.0):
    r = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=r['verts'])
    if rot:
        bmesh.ops.rotate(bm, verts=r['verts'], cent=(0, 0, 0), matrix=Matrix.Rotation(rot, 3, 'Y'))
    bmesh.ops.translate(bm, vec=center, verts=r['verts'])
    return r


def mesh_from(bm, name, key, bevel=0.0):
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=3, affect='EDGES', profile=0.5)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    use_materials(mesh, [key])
    smooth(mesh)
    return add_object(name, mesh)


def wheel(x, side):
    tw = P['tyre_w']
    out = side
    tyre_profile = [(RIM_R - 0.005, -tw * 0.46), (RIM_R + 0.02, -tw * 0.5), (TYRE_R - 0.03, -tw * 0.52),
                    (TYRE_R - 0.008, -tw * 0.45), (TYRE_R, -tw * 0.3), (TYRE_R, tw * 0.3), (TYRE_R - 0.008, tw * 0.45),
                    (TYRE_R - 0.03, tw * 0.52), (RIM_R + 0.02, tw * 0.5), (RIM_R - 0.005, tw * 0.46)]
    tyre = add_object('tyre', revolve('tyre', tyre_profile, 72, 'tyre'))
    barrel = [(RIM_R - 0.01, -tw * 0.47), (RIM_R - 0.012, tw * 0.44), (RIM_R - 0.03, tw * 0.47), (RIM_R - 0.035, tw * 0.40)]
    rim = add_object('rim', revolve('rim', [(r, y * out) for (r, y) in barrel], 72, 'rim'))
    bm = bmesh.new()
    face_y = out * tw * 0.40
    for k in range(10):
        a = 2 * math.pi * k / 10
        mid = (0.06 + RIM_R - 0.035) / 2
        r = box(bm, (0, 0, 0), (RIM_R - 0.035 - 0.06, 0.035, 0.03))
        bmesh.ops.translate(bm, vec=(mid, 0, 0), verts=r['verts'])
        bmesh.ops.rotate(bm, verts=r['verts'], cent=(0, 0, 0), matrix=Matrix.Rotation(-a, 3, 'Y'))
        bmesh.ops.translate(bm, vec=(0, face_y - out * 0.012, 0), verts=r['verts'])
    hub = bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=0.075, radius2=0.06, depth=0.05)
    bmesh.ops.rotate(bm, verts=hub['verts'], cent=(0, 0, 0), matrix=Matrix.Rotation(-out * math.pi / 2, 3, 'X'))
    bmesh.ops.translate(bm, vec=(0, face_y - out * 0.01, 0), verts=hub['verts'])
    spokes = mesh_from(bm, 'spokes', 'rim')
    disc = add_object('disc', revolve('disc', [(0.07, -0.014), (0.17, -0.014), (0.17, 0.014), (0.07, 0.014)], 48, 'disc'))
    bm = bmesh.new()
    box(bm, (0, 0, 0), (0.12, 0.07, 0.06))
    caliper = mesh_from(bm, 'caliper', 'caliper')
    ang = math.radians(35 if x == FRONT_X else 145)
    for o in (tyre, rim, spokes, disc):
        o.location = (x, side * SIDE_Y, TYRE_R)
    caliper.location = (x + math.cos(ang) * 0.135, side * (SIDE_Y - 0.03), TYRE_R + math.sin(ang) * 0.135)
    caliper.rotation_euler = (0, -ang, 0)


# ---------------------------------------------------------------- interior
def interior(body):
    before = set(bpy.data.objects)
    # Inner trim: the opaque shell offset inward and flipped, so the cabin is not see-through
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
        v.co -= v.normal * 0.03
    for f in bm.faces:
        f.material_index = 0
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    trim = bpy.data.meshes.new('cabin_trim')
    bm.to_mesh(trim)
    bm.free()
    trim.materials.clear()
    use_materials(trim, ['interior'])
    add_object('cabin_trim', trim)
    {'suv': cabin_suv, 'coupe': cabin_coupe}.get(D['cabin'], cabin_sedan)()
    for obj in set(bpy.data.objects) - before:
        if obj.name != 'cabin_trim':
            obj.location.z += CZ
            obj.location.x += CABIN_DX


def cabin_sedan():
    seats_sedan()
    cockpit_sedan()


def seats_sedan():
    bm = bmesh.new()
    seat_x = -0.42
    for y in (0.38, -0.38):
        box(bm, (seat_x + 0.20, y, 0.42), (0.50, 0.50, 0.12))
        box(bm, (seat_x - 0.02, y, 0.78), (0.12, 0.48, 0.66), rot=math.radians(-14))
        box(bm, (seat_x - 0.08, y, 1.16), (0.10, 0.26, 0.20), rot=math.radians(-14))
        for bolster in (0.22, -0.22):
            box(bm, (seat_x + 0.02, y + bolster, 0.74), (0.16, 0.07, 0.52), rot=math.radians(-14))
            box(bm, (seat_x + 0.20, y + bolster, 0.47), (0.46, 0.07, 0.08))
    box(bm, (-1.10, 0, 0.42), (0.46, 1.42, 0.12))
    box(bm, (-1.30, 0, 0.75), (0.12, 1.42, 0.56), rot=math.radians(-20))
    mesh_from(bm, 'seats', 'seat', bevel=0.025)


def cockpit_sedan():
    bm = bmesh.new()
    box(bm, (0.72, 0, 0.88), (0.46, 1.56, 0.20))
    box(bm, (0.55, 0, 0.66), (0.20, 1.44, 0.30))
    box(bm, (0.20, 0, 0.45), (0.80, 0.20, 0.14))
    box(bm, (-0.2, 0, 0.27), (2.6, 1.6, 0.04))
    mesh_from(bm, 'dash', 'dash', bevel=0.015)
    bm = bmesh.new()
    box(bm, (0.64, 0.0, 1.0), (0.02, 0.30, 0.14))
    box(bm, (0.60, 0.38, 0.98), (0.02, 0.26, 0.10))
    mesh_from(bm, 'screens', 'screen')
    bm = bmesh.new()
    box(bm, (0.60, 0.38, 1.04), (0.14, 0.32, 0.03), rot=math.radians(10))
    for y in (-0.12, 0.12):
        box(bm, (0.74, y, 0.95), (0.03, 0.16, 0.05))
    box(bm, (0.55, 0, 0.72), (0.30, 0.24, 0.22))
    for y in (0.86, -0.86):
        box(bm, (-0.1, y, 0.68), (1.7, 0.05, 0.42))
        box(bm, (-0.1, y * 0.97, 0.80), (1.2, 0.07, 0.05))
    mesh_from(bm, 'dash_detail', 'dash', bevel=0.008)
    bm = bmesh.new()
    for y in (-0.12, 0.12):
        for k in range(4):
            box(bm, (0.756, y, 0.932 + 0.011 * k), (0.006, 0.14, 0.004))
    for y, x in ((0.835, 0.15), (0.835, -0.85), (-0.835, 0.15), (-0.835, -0.85)):
        box(bm, (x, y, 0.88), (0.10, 0.02, 0.025))
    mesh_from(bm, 'trim_chrome', 'chrome', bevel=0.002)
    bm = bmesh.new()
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.022, radius2=0.018, depth=0.06)
    bmesh.ops.translate(bm, vec=(0.42, 0, 0.86), verts=r['verts'])
    for y, x in ((0.835, 0.30), (0.835, -0.70), (-0.835, 0.30), (-0.835, -0.70)):
        r = bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.07, radius2=0.07, depth=0.01)
        bmesh.ops.rotate(bm, verts=r['verts'], cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
        bmesh.ops.translate(bm, vec=(x, y, 0.56), verts=r['verts'])
    mesh_from(bm, 'speakers_selector', 'trim')
    tube = [(0.185 + 0.016 * math.cos(2 * math.pi * k / 12), 0.016 * math.sin(2 * math.pi * k / 12)) for k in range(13)]
    sw = add_object('steering', revolve('steering', tube, 48, 'dash'))
    sw.location = (0.20, 0.38, 0.98)
    sw.rotation_euler = (0, math.radians(-24), math.radians(90))


def cabin_coupe():
    seats_coupe()
    cockpit_sedan()


def seats_coupe():
    """Bucket seats: tall bolsters, a more reclined back, an integrated headrest and a red centre stripe;
    two small rear buckets (2+2)."""
    bm = bmesh.new()
    seat_x, lean = -0.42, math.radians(-16)
    for y in (0.38, -0.38):
        box(bm, (seat_x + 0.20, y, 0.40), (0.50, 0.46, 0.10))
        box(bm, (seat_x - 0.03, y, 0.80), (0.10, 0.44, 0.70), rot=lean)
        box(bm, (seat_x - 0.10, y, 1.20), (0.08, 0.28, 0.22), rot=lean)
        for b in (0.22, -0.22):
            box(bm, (seat_x + 0.20, y + b, 0.47), (0.46, 0.08, 0.13))
            box(bm, (seat_x, y + b, 0.82), (0.16, 0.09, 0.62), rot=lean)
    for y in (0.34, -0.34):
        box(bm, (-1.08, y, 0.42), (0.42, 0.44, 0.10))
        box(bm, (-1.28, y, 0.74), (0.10, 0.42, 0.56), rot=math.radians(-20))
        for b in (0.20, -0.20):
            box(bm, (-1.26, y + b, 0.74), (0.12, 0.07, 0.48), rot=math.radians(-20))
    mesh_from(bm, 'seats', 'seat', bevel=0.022)
    bm = bmesh.new()
    for y in (0.38, -0.38):
        box(bm, (seat_x + 0.025, y, 0.82), (0.012, 0.06, 0.56), rot=lean)
    mesh_from(bm, 'seat_stripes', 'accent', bevel=0.003)


def cabin_suv():
    """Upright seats on a higher hip point, a 60/40 rear bench, a horizontal slab dash with a metal strip,
    a floating centre screen, a bridge console with a gear dial, and a cargo bay with a cover."""
    bm = bmesh.new()
    seat_x = -0.40
    for y in (0.38, -0.38):
        box(bm, (seat_x + 0.20, y, 0.46), (0.50, 0.52, 0.13))
        box(bm, (seat_x - 0.03, y, 0.84), (0.12, 0.50, 0.74), rot=math.radians(-8))
        box(bm, (seat_x - 0.06, y, 1.26), (0.10, 0.30, 0.16), rot=math.radians(-8))
        for bolster in (0.23, -0.23):
            box(bm, (seat_x, y + bolster, 0.80), (0.16, 0.07, 0.56), rot=math.radians(-8))
            box(bm, (seat_x + 0.20, y + bolster, 0.51), (0.46, 0.07, 0.08))
    for y, width in ((-0.27, 0.86), (0.45, 0.50)):
        box(bm, (-1.08, y, 0.45), (0.48, width - 0.02, 0.13))
        box(bm, (-1.30, y, 0.80), (0.12, width - 0.02, 0.64), rot=math.radians(-12))
    for y in (-0.50, 0.0, 0.50):
        box(bm, (-1.36, y, 1.17), (0.09, 0.26, 0.15), rot=math.radians(-12))
    mesh_from(bm, 'seats', 'seat', bevel=0.025)
    bm = bmesh.new()
    box(bm, (0.74, 0, 0.94), (0.40, 1.62, 0.16))
    box(bm, (0.56, 0, 0.70), (0.22, 1.50, 0.32))
    box(bm, (0.15, 0, 0.58), (0.70, 0.24, 0.10))
    box(bm, (0.45, 0, 0.68), (0.10, 0.22, 0.24))
    box(bm, (0.62, 0, 1.00), (0.04, 0.06, 0.08))
    box(bm, (-0.2, 0, 0.27), (2.6, 1.6, 0.04))
    for y in (0.86, -0.86):
        box(bm, (-0.1, y, 0.70), (1.7, 0.05, 0.44))
        box(bm, (-0.1, y * 0.97, 0.84), (1.2, 0.07, 0.05))
    mesh_from(bm, 'dash', 'dash', bevel=0.015)
    bm = bmesh.new()
    box(bm, (0.538, 0, 0.88), (0.006, 1.58, 0.025))
    for y, x in ((0.835, 0.15), (0.835, -0.85), (-0.835, 0.15), (-0.835, -0.85)):
        box(bm, (x, y, 0.92), (0.10, 0.02, 0.025))
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.035, radius2=0.032, depth=0.03)
    bmesh.ops.translate(bm, vec=(0.22, 0, 0.645), verts=r['verts'])
    mesh_from(bm, 'trim_chrome', 'chrome', bevel=0.002)
    bm = bmesh.new()
    box(bm, (0.60, 0.0, 1.08), (0.02, 0.36, 0.22), rot=math.radians(-10))
    box(bm, (0.58, 0.38, 1.03), (0.02, 0.30, 0.11), rot=math.radians(-10))
    mesh_from(bm, 'screens', 'screen')
    bm = bmesh.new()
    for y in (0.05, -0.05):
        r = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.035, radius2=0.035, depth=0.02)
        bmesh.ops.translate(bm, vec=(0.02, y * 1.6, 0.635), verts=r['verts'])
    for y, x in ((0.835, 0.30), (0.835, -0.70), (-0.835, 0.30), (-0.835, -0.70)):
        r = bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.07, radius2=0.07, depth=0.01)
        bmesh.ops.rotate(bm, verts=r['verts'], cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
        bmesh.ops.translate(bm, vec=(x, y, 0.60), verts=r['verts'])
    mesh_from(bm, 'cupholders_speakers', 'gap')
    # Cargo bay: a carpeted floor and a cover behind the rear seats (a pickup has its bed instead)
    if D.get('cargo', True):
        bm = bmesh.new()
        box(bm, (-1.80, 0, 0.40), (0.70, 1.40, 0.03))
        mesh_from(bm, 'cargo_floor', 'interior')
        bm = bmesh.new()
        box(bm, (-1.82, 0, 0.88), (0.66, 1.36, 0.012))
        mesh_from(bm, 'cargo_cover', 'trim')
    # Steering wheel with a hub and three spokes
    tube = [(0.185 + 0.016 * math.cos(2 * math.pi * k / 12), 0.016 * math.sin(2 * math.pi * k / 12)) for k in range(13)]
    sw = add_object('steering', revolve('steering', tube, 48, 'dash'))
    sw.location = (0.20, 0.38, 1.00)
    sw.rotation_euler = (0, math.radians(-20), math.radians(90))
    # Hub and spokes built straight in the wheel's plane (normal along x): two across, one down
    bm = bmesh.new()
    box(bm, (0, 0, 0), (0.05, 0.09, 0.09))
    for centre, size in (((0, 0.10, 0), (0.02, 0.12, 0.03)), ((0, -0.10, 0), (0.02, 0.12, 0.03)), ((0, 0, -0.10), (0.02, 0.03, 0.12))):
        box(bm, centre, size)
    hub = mesh_from(bm, 'steering_hub', 'dash', bevel=0.008)
    hub.location = (0.20, 0.38, 1.00)


# ---------------------------------------------------------------- main
def main():
    out = OUT
    body = build_body()
    details(body)
    window_surround(body_bvh(body))
    arch_lips(body_bvh(body))
    side_skirts(body_bvh(body))
    roof_rails()
    tailgate(body_bvh(body))
    for side in (1, -1):
        mirror(side)
    for x in AXLES:
        for side in (1, -1):
            wheel(x, side)
    interior(body)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True, export_yup=True)
    tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
    print(f'[OK] {out} objects={len(bpy.data.objects)} materials={len(bpy.data.materials)} tris~{tris}')


main()